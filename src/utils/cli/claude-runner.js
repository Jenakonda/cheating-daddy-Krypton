// A conversation with Claude Code.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { resolveSpawnSpec } = require('./binaries');
const { buildCliEnv, CliExecutionError, terminateChildProcess, waitForChildExit } = require('./processes');
const { classifyCliError, parseClaudeStreamLine } = require('./output');

const VALID_CLAUDE_EFFORTS = new Set(['low', 'medium', 'high', 'xhigh', 'max']);

function normalizeClaudeEffort(effort) {
    if (typeof effort !== 'string') {
        return 'auto';
    }
    const normalized = effort.trim().toLowerCase();
    return VALID_CLAUDE_EFFORTS.has(normalized) ? normalized : 'auto';
}

class ClaudeCliRunner {
    constructor({
        binaryPath,
        model = 'sonnet',
        effort = 'auto',
        systemPrompt = 'You are a helpful assistant.',
        cwd,
        useSubscriptionAuth = true,
        turnTimeoutMs = 60000,
        onLog = null,
    }) {
        this.binaryPath = binaryPath;
        this.model = model;
        this.effort = normalizeClaudeEffort(effort);
        this.systemPrompt = systemPrompt;
        this.cwd = cwd;
        this.useSubscriptionAuth = useSubscriptionAuth;
        this.turnTimeoutMs = turnTimeoutMs;
        this.onLog = onLog;

        this.proc = null;
        this.sessionId = null;
        // Counts process starts, so that the session knows when a new process needs the conversation again
        this.starts = 0;
        this.systemPromptPath = null;
        this.lineBuffer = '';
        this.stderrBuffer = '';
        this.activeTurn = null;
        this.isClosing = false;
    }

    ensureStarted() {
        if (this.proc && this.proc.exitCode === null && !this.proc.killed) {
            return;
        }

        fs.mkdirSync(this.cwd, { recursive: true });
        this.isClosing = false;
        this.lineBuffer = '';
        this.stderrBuffer = '';

        const args = [
            '-p',
            '--input-format',
            'stream-json',
            '--output-format',
            'stream-json',
            '--verbose',
            '--include-partial-messages',
            '--tools',
            '',
            '--strict-mcp-config',
            '--disable-slash-commands',
            '--no-session-persistence',
        ];

        if (this.model && this.model !== 'default') {
            args.push('--model', this.model);
        }

        if (this.effort && this.effort !== 'auto') {
            args.push('--effort', this.effort);
        }

        const promptText = this.systemPrompt || 'You are a helpful assistant.';
        if (promptText.length > 8000) {
            this.systemPromptPath = path.join(this.cwd, 'system-prompt.md');
            fs.writeFileSync(this.systemPromptPath, promptText, 'utf8');
            args.push('--system-prompt-file', this.systemPromptPath);
        } else {
            this.systemPromptPath = null;
            args.push('--system-prompt', promptText);
        }

        const spec = resolveSpawnSpec(this.binaryPath, args);
        const env = buildCliEnv('claude', {
            useSubscriptionAuth: this.useSubscriptionAuth,
            extraEnv: {
                CLAUDE_CODE_SAFE_MODE: '1',
                ENABLE_CLAUDEAI_MCP_SERVERS: 'false',
                ...spec.envPatch,
            },
        });

        this.onLog?.('cli.claude.spawn', {
            binaryPath: this.binaryPath,
            model: this.model,
            effort: this.effort,
            viaCmdShell: spec.viaCmdShell,
            isolatedMcp: true,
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
                const detail = this.stderrBuffer.trim() || `Claude CLI exited unexpectedly with code ${code}`;
                this._rejectTurn(turn, classifyCliError(detail, code));
            }
        });
    }

    _resetWatchdog(turn) {
        if (turn.timer) {
            clearTimeout(turn.timer);
        }
        turn.timer = setTimeout(() => {
            if (!turn.settled) {
                const timeoutErr = classifyCliError(`Claude CLI timed out after ${this.turnTimeoutMs}ms`);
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
        turn.resolve(result);
    }

    _rejectTurn(turn, classified) {
        if (turn.settled) return;
        turn.settled = true;
        if (turn.timer) clearTimeout(turn.timer);
        if (this.activeTurn === turn) this.activeTurn = null;
        turn.reject(new CliExecutionError(classified));
    }

    _handleStdoutLine(line) {
        const parsed = parseClaudeStreamLine(line);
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
            turn.hadStreamDelta = true;
            turn.accumulatedText += parsed.text;
            turn.onDelta?.(turn.accumulatedText);
            return;
        }

        if (parsed.type === 'assistant' && parsed.text && !turn.hadStreamDelta) {
            turn.accumulatedText = parsed.text;
            turn.onDelta?.(turn.accumulatedText);
            return;
        }

        if (parsed.type === 'error') {
            this._rejectTurn(turn, classifyCliError(parsed.errorMessage || this.stderrBuffer));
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

    sendTurn({ text, imageBase64 = null, mediaType = 'image/jpeg', onDelta = null }) {
        if (this.activeTurn && !this.activeTurn.settled) {
            return Promise.reject(new Error('Claude CLI turn is already in progress'));
        }

        this.ensureStarted();

        const content = [];
        if (imageBase64) {
            content.push({
                type: 'image',
                source: {
                    type: 'base64',
                    media_type: mediaType,
                    data: imageBase64,
                },
            });
        }
        content.push({
            type: 'text',
            text: text || '',
        });

        const payload = JSON.stringify({
            type: 'user',
            message: {
                role: 'user',
                content,
            },
        });

        return new Promise((resolve, reject) => {
            const turn = {
                accumulatedText: '',
                hadStreamDelta: false,
                settled: false,
                timer: null,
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
        if (this.systemPromptPath) {
            try {
                fs.rmSync(this.systemPromptPath, { force: true });
            } catch {
                // Ignore temp system prompt cleanup errors
            }
            this.systemPromptPath = null;
        }
        return killedProc;
    }

    async closeAsync() {
        const proc = this.close();
        await waitForChildExit(proc);
    }
}

module.exports = { VALID_CLAUDE_EFFORTS, normalizeClaudeEffort, ClaudeCliRunner };
