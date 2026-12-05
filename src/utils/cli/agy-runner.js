// A conversation with Antigravity CLI, and the choice between it and Gemini CLI.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execFile, spawn } = require('child_process');
const { isAgyBinary, resolveCliBinary, resolveSpawnSpec } = require('./binaries');
const { buildCliEnv, CliExecutionError, terminateChildProcess, waitForChildExit } = require('./processes');
const { classifyCliError, normalizeAgyModel, parseAgyStreamLine } = require('./output');
const { GeminiCliRunner } = require('./gemini-runner');

class AgyCliRunner {
    constructor({
        binaryPath,
        model = 'gemini-4-hydrogen-low',
        systemPrompt = 'You are a helpful assistant.',
        cwd,
        useSubscriptionAuth = true,
        turnTimeoutMs = 60000,
        onLog = null,
    }) {
        this.binaryPath = binaryPath;
        this.model = model;
        this.systemPrompt = systemPrompt;
        this.cwd = cwd;
        this.useSubscriptionAuth = useSubscriptionAuth;
        this.turnTimeoutMs = turnTimeoutMs;
        this.onLog = onLog;

        this.proc = null;
        this.sessionId = null;
        // Counts process starts, so that the session knows when a new process needs the conversation again
        this.starts = 0;
        this.lineBuffer = '';
        this.stderrBuffer = '';
        this.activeTurn = null;
        this.sentSystemPreamble = false;
        this.isClosing = false;
    }

    ensureStarted() {
        if (this.proc && this.proc.exitCode === null && !this.proc.killed) {
            return;
        }

        fs.mkdirSync(this.cwd, { recursive: true });
        fs.writeFileSync(
            path.join(this.cwd, 'AGENTS.md'),
            `${this.systemPrompt || 'You are a helpful assistant.'}\n\nIMPORTANT: Never run shell commands or modify files. Treat text messages as live spoken/STT questions; never ask to open or upload files and never mention tools unless given an explicit screenshot path. Only use read_file when explicitly asked to inspect a screenshot image path.\n`,
            'utf8'
        );

        this.isClosing = false;
        this.sentSystemPreamble = false;
        this.lineBuffer = '';
        this.stderrBuffer = '';

        const normalizedModel = normalizeAgyModel(this.model);
        const args = ['--input-format', 'stream-json', '--output-format', 'stream-json', '--disable-slash-commands'];
        if (normalizedModel && normalizedModel !== 'auto') {
            args.push('--model', normalizedModel);
        }

        const spec = resolveSpawnSpec(this.binaryPath, args);
        const env = buildCliEnv('gemini', {
            useSubscriptionAuth: this.useSubscriptionAuth,
            extraEnv: spec.envPatch,
        });

        this.onLog?.('cli.agy.spawn', {
            binaryPath: this.binaryPath,
            model: normalizedModel,
            viaCmdShell: spec.viaCmdShell,
        });

        this.proc = spawn(spec.command, spec.args, {
            cwd: this.cwd,
            env,
            stdio: ['pipe', 'pipe', 'pipe'],
            windowsHide: true,
            windowsVerbatimArguments: spec.windowsVerbatimArguments,
        });
        this.starts += 1;

        this.proc.stdout.on('data', chunk => {
            this.lineBuffer += chunk.toString('utf8');
            const lines = this.lineBuffer.split(/\r?\n/);
            this.lineBuffer = lines.pop() || '';
            for (const line of lines) {
                this._handleStdoutLine(line);
            }
        });

        this.proc.stderr.on('data', chunk => {
            const text = chunk.toString('utf8');
            this.stderrBuffer = (this.stderrBuffer + text).slice(-8192);
        });

        this.proc.on('error', error => {
            const turn = this.activeTurn;
            this.proc = null;
            if (turn && !turn.settled) {
                this._rejectTurn(turn, classifyCliError(error.message));
            }
        });

        this.proc.on('close', code => {
            if (this.lineBuffer.trim()) {
                this._handleStdoutLine(this.lineBuffer);
                this.lineBuffer = '';
            }

            const turn = this.activeTurn;
            this.proc = null;

            if (turn && !turn.settled) {
                const detail = this.stderrBuffer.trim() || `Antigravity CLI exited unexpectedly with code ${code}`;
                this._rejectTurn(turn, classifyCliError(detail, code));
            }
        });
    }

    _cleanupTurnTempImage(turn) {
        if (turn?.tempImagePath) {
            try {
                fs.rmSync(turn.tempImagePath, { force: true });
            } catch {
                // Ignore temp file cleanup error
            }
            turn.tempImagePath = null;
        }
    }

    _resetWatchdog(turn) {
        if (turn.timer) {
            clearTimeout(turn.timer);
        }
        turn.timer = setTimeout(() => {
            if (!turn.settled) {
                const timeoutErr = classifyCliError(`Antigravity CLI timed out after ${this.turnTimeoutMs}ms`);
                this._rejectTurn(turn, timeoutErr);
                this._terminateProcess();
            }
        }, this.turnTimeoutMs);
    }

    _resolveTurn(turn, result) {
        if (turn.settled) return;
        turn.settled = true;
        if (turn.timer) clearTimeout(turn.timer);
        if (this.activeTurn === turn) this.activeTurn = null;
        this._cleanupTurnTempImage(turn);
        turn.resolve(result);
    }

    _rejectTurn(turn, classified) {
        if (turn.settled) return;
        turn.settled = true;
        if (turn.timer) clearTimeout(turn.timer);
        if (this.activeTurn === turn) this.activeTurn = null;
        this._cleanupTurnTempImage(turn);
        turn.reject(new CliExecutionError(classified));
    }

    _handleStdoutLine(line) {
        const parsed = parseAgyStreamLine(line);
        if (!parsed) {
            return;
        }

        if (parsed.sessionId) {
            this.sessionId = parsed.sessionId;
        }

        const turn = this.activeTurn;
        if (!turn || turn.settled) {
            return;
        }

        this._resetWatchdog(turn);

        if (parsed.type === 'delta' && parsed.text) {
            turn.accumulatedText += parsed.text;
            turn.onDelta?.(turn.accumulatedText);
            return;
        }

        if (parsed.type === 'result') {
            if (parsed.isError) {
                this._rejectTurn(turn, classifyCliError(parsed.errorMessage || this.stderrBuffer));
                return;
            }

            if (!turn.accumulatedText && parsed.text) {
                turn.accumulatedText = parsed.text;
                turn.onDelta?.(turn.accumulatedText);
            }

            this._resolveTurn(turn, {
                text: turn.accumulatedText,
                sessionId: this.sessionId,
            });
        }
    }

    sendTurn({ text, imageBase64 = null, onDelta = null }) {
        if (this.activeTurn && !this.activeTurn.settled) {
            return Promise.reject(new Error('Antigravity CLI turn is already in progress'));
        }

        this.ensureStarted();

        let tempImagePath = null;
        let contentText = text || '';

        if (imageBase64) {
            const filename = `screen_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.jpg`;
            tempImagePath = path.join(this.cwd, filename);
            fs.writeFileSync(tempImagePath, Buffer.from(imageBase64, 'base64'));
            contentText = `Use read_file to inspect the screenshot at ${tempImagePath}. Do NOT run shell commands or edit files. Answer directly:\n\n${contentText}`;
        }

        if (!this.sentSystemPreamble) {
            contentText = `[Session instructions]\n${this.systemPrompt || 'You are a helpful assistant.'}\n(Never run shell commands or modify files. Treat text messages as live spoken/STT questions; never ask to open or upload files and never mention tools unless given an explicit screenshot path. Only use read_file if given a screenshot path.)\n\n[User message]\n${contentText}`;
            this.sentSystemPreamble = true;
        }

        const payload = JSON.stringify({
            event: 'user',
            message: {
                content: contentText,
            },
        });

        return new Promise((resolve, reject) => {
            const turn = {
                accumulatedText: '',
                settled: false,
                timer: null,
                tempImagePath,
                onDelta,
                resolve,
                reject,
            };

            this.activeTurn = turn;
            this._resetWatchdog(turn);

            try {
                this.proc.stdin.write(`${payload}\n`, 'utf8', writeError => {
                    if (writeError && !turn.settled) {
                        this._rejectTurn(turn, classifyCliError(writeError.message));
                    }
                });
            } catch (error) {
                this._rejectTurn(turn, classifyCliError(error.message));
            }
        });
    }

    _terminateProcess() {
        const proc = this.proc;
        this.proc = null;
        return terminateChildProcess(proc);
    }

    close() {
        this.isClosing = true;
        if (this.activeTurn && !this.activeTurn.settled) {
            this._rejectTurn(this.activeTurn, classifyCliError('Session closed'));
        }
        const killedProc = this._terminateProcess();
        this.sessionId = null;
        return killedProc;
    }

    async closeAsync() {
        const proc = this.close();
        await waitForChildExit(proc);
    }
}

function parseAgyModelsOutput(output) {
    if (typeof output !== 'string' || !output.trim()) {
        return [];
    }

    const seen = new Set();
    const models = [];

    for (const rawLine of output.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('Fetching ') || !line.includes('\t')) {
            continue;
        }

        const [rawId, ...rest] = line.split('\t');
        const id = (rawId || '').trim();
        const label = rest.join(' ').trim() || id;
        if (!id || !/^[a-z0-9][a-z0-9._-]*$/i.test(id) || seen.has(id)) {
            continue;
        }

        seen.add(id);
        models.push({ id, label });
    }

    return models;
}

async function listAgyModels({ customPath = '', useSubscriptionAuth = true } = {}) {
    const resolved = resolveCliBinary('gemini', customPath);
    if (!resolved.found || !isAgyBinary(resolved.path)) {
        return { supported: false, models: [] };
    }

    const spec = resolveSpawnSpec(resolved.path, ['models']);
    const env = buildCliEnv('gemini', {
        useSubscriptionAuth,
        extraEnv: spec.envPatch,
    });

    return new Promise(resolve => {
        execFile(
            spec.command,
            spec.args,
            {
                env,
                timeout: 12000,
                maxBuffer: 2 * 1024 * 1024,
                windowsHide: true,
                windowsVerbatimArguments: spec.windowsVerbatimArguments,
            },
            (error, stdout, stderr) => {
                const primaryModels = parseAgyModelsOutput(stdout || '');
                const models = primaryModels.length > 0 ? primaryModels : parseAgyModelsOutput(`${stdout || ''}\n${stderr || ''}`);
                if (error && models.length === 0) {
                    resolve({ supported: true, models: [], error: error.message });
                    return;
                }
                resolve({ supported: true, models });
            }
        );
    });
}

function createGoogleCliRunner(options) {
    if (isAgyBinary(options?.binaryPath)) {
        return new AgyCliRunner(options);
    }
    return new GeminiCliRunner(options);
}

module.exports = { AgyCliRunner, parseAgyModelsOutput, listAgyModels, createGoogleCliRunner };
