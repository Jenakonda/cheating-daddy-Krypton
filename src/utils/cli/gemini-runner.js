// A conversation with Gemini CLI.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { resolveSpawnSpec } = require('./binaries');
const { buildCliEnv, CliExecutionError, terminateChildProcess, waitForChildExit } = require('./processes');
const { classifyCliError, parseGeminiStreamLine } = require('./output');

class GeminiCliRunner {
    constructor({
        binaryPath,
        model = 'gemini-2.5-flash',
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

        this.sessionId = null;
        this.systemPromptPath = null;
        this.activeProc = null;
    }

    ensurePrepared() {
        fs.mkdirSync(this.cwd, { recursive: true });
        this.systemPromptPath = path.join(this.cwd, 'system.md');
        fs.writeFileSync(this.systemPromptPath, this.systemPrompt || 'You are a helpful assistant.', 'utf8');

        // Restrict workspace mutation/shell tools in the isolated Gemini session directory
        const geminiConfigDir = path.join(this.cwd, '.gemini');
        fs.mkdirSync(geminiConfigDir, { recursive: true });
        const settingsPath = path.join(geminiConfigDir, 'settings.json');
        if (!fs.existsSync(settingsPath)) {
            fs.writeFileSync(
                settingsPath,
                JSON.stringify(
                    {
                        tools: {
                            exclude: ['run_shell_command', 'write_file', 'replace', 'edit_file'],
                        },
                    },
                    null,
                    2
                ),
                'utf8'
            );
        }
    }

    async sendTurn({ text, imageBase64 = null, onDelta = null }) {
        if (this.activeProc) {
            throw new Error('Gemini CLI turn is already in progress');
        }

        this.ensurePrepared();

        let tempImagePath = null;
        const args = ['--output-format', 'stream-json'];
        if (this.model && this.model !== 'auto') {
            args.push('--model', this.model);
        }
        if (this.sessionId) {
            args.push('--resume', this.sessionId);
        }

        if (imageBase64) {
            const filename = `screen_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.jpg`;
            tempImagePath = path.join(this.cwd, filename);
            fs.writeFileSync(tempImagePath, Buffer.from(imageBase64, 'base64'));
            args.push('-p', `@${filename}`);
        }

        try {
            return await this._runProcess(args, text || '', onDelta);
        } finally {
            if (tempImagePath) {
                fs.rmSync(tempImagePath, { force: true });
            }
        }
    }

    _runProcess(args, stdinText, onDelta) {
        return new Promise((resolve, reject) => {
            const spec = resolveSpawnSpec(this.binaryPath, args);
            const env = buildCliEnv('gemini', {
                useSubscriptionAuth: this.useSubscriptionAuth,
                extraEnv: {
                    GEMINI_SYSTEM_MD: this.systemPromptPath,
                    ...spec.envPatch,
                },
            });

            this.onLog?.('cli.gemini.spawn', {
                binaryPath: this.binaryPath,
                model: this.model,
                resume: Boolean(this.sessionId),
                viaCmdShell: spec.viaCmdShell,
            });

            const proc = spawn(spec.command, spec.args, {
                cwd: this.cwd,
                env,
                stdio: ['pipe', 'pipe', 'pipe'],
                windowsHide: true,
                windowsVerbatimArguments: spec.windowsVerbatimArguments,
            });
            this.activeProc = proc;

            let lineBuffer = '';
            let stderrBuffer = '';
            let accumulatedText = '';
            let settled = false;
            let turnError = null;
            let timer = null;

            const resetWatchdog = () => {
                if (timer) clearTimeout(timer);
                timer = setTimeout(() => {
                    if (!settled) {
                        settled = true;
                        this.activeProc = null;
                        try {
                            proc.kill();
                        } catch {
                            // Ignore kill error
                        }
                        reject(new CliExecutionError(classifyCliError(`Gemini CLI timed out after ${this.turnTimeoutMs}ms`)));
                    }
                }, this.turnTimeoutMs);
            };

            const finishSuccess = () => {
                if (settled) return;
                settled = true;
                if (timer) clearTimeout(timer);
                this.activeProc = null;
                resolve({
                    text: accumulatedText,
                    sessionId: this.sessionId,
                });
            };

            const finishError = classified => {
                if (settled) return;
                settled = true;
                if (timer) clearTimeout(timer);
                this.activeProc = null;
                reject(new CliExecutionError(classified));
            };

            const processLine = line => {
                const parsed = parseGeminiStreamLine(line);
                if (!parsed) return;

                resetWatchdog();

                if (parsed.type === 'init' && parsed.sessionId) {
                    this.sessionId = parsed.sessionId;
                    return;
                }

                if (parsed.type === 'message' && parsed.role === 'assistant' && parsed.text) {
                    if (parsed.delta) {
                        accumulatedText += parsed.text;
                    } else {
                        accumulatedText = parsed.text;
                    }
                    onDelta?.(accumulatedText);
                    return;
                }

                if (parsed.type === 'error') {
                    turnError = parsed.errorMessage || 'Gemini CLI error';
                    return;
                }

                if (parsed.type === 'result') {
                    if (parsed.isError) {
                        turnError = parsed.errorMessage || 'Gemini CLI returned an error';
                    } else if (!accumulatedText && parsed.text) {
                        accumulatedText = parsed.text;
                        onDelta?.(accumulatedText);
                    }
                }
            };

            resetWatchdog();

            proc.stdout.on('data', chunk => {
                lineBuffer += chunk.toString('utf8');
                const lines = lineBuffer.split(/\r?\n/);
                lineBuffer = lines.pop() || '';
                for (const line of lines) {
                    processLine(line);
                }
            });

            proc.stderr.on('data', chunk => {
                stderrBuffer = (stderrBuffer + chunk.toString('utf8')).slice(-8192);
            });

            proc.on('error', error => {
                finishError(classifyCliError(error.message));
            });

            proc.on('close', code => {
                if (lineBuffer.trim()) {
                    processLine(lineBuffer);
                    lineBuffer = '';
                }

                if (settled) return;

                if (turnError) {
                    finishError(classifyCliError(`${turnError}${stderrBuffer ? ` (${stderrBuffer.trim()})` : ''}`, code));
                    return;
                }

                if (code !== 0 && !accumulatedText) {
                    const detail = stderrBuffer.trim() || `Gemini CLI exited with code ${code}`;
                    finishError(classifyCliError(detail, code));
                    return;
                }

                finishSuccess();
            });

            try {
                proc.stdin.end(stdinText, 'utf8');
            } catch (error) {
                finishError(classifyCliError(error.message));
            }
        });
    }

    close() {
        const proc = this.activeProc;
        this.activeProc = null;
        const killedProc = terminateChildProcess(proc);
        this.sessionId = null;
        if (this.systemPromptPath) {
            fs.rmSync(this.systemPromptPath, { force: true });
            this.systemPromptPath = null;
        }
        return killedProc;
    }

    async closeAsync() {
        const proc = this.close();
        await waitForChildExit(proc);
    }
}

module.exports = { GeminiCliRunner };
