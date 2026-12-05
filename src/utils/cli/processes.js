// Running a CLI: its environment, a short command, and stopping a process.
const { execFile } = require('child_process');
const { resolveSpawnSpec } = require('./binaries');

function buildCliEnv(provider, { useSubscriptionAuth = true, extraEnv = {} } = {}) {
    const env = { ...process.env };

    delete env.CLAUDECODE;
    delete env.CLAUDE_CODE_ENTRYPOINT;

    if (useSubscriptionAuth) {
        if (provider === 'claude') {
            delete env.ANTHROPIC_API_KEY;
            delete env.ANTHROPIC_AUTH_TOKEN;
            delete env.CLAUDE_CODE_USE_BEDROCK;
            delete env.CLAUDE_CODE_USE_VERTEX;
        } else if (provider === 'gemini') {
            delete env.GEMINI_API_KEY;
            delete env.GOOGLE_API_KEY;
            delete env.GOOGLE_GENAI_USE_VERTEXAI;
        }
    }

    return {
        ...env,
        ...extraEnv,
    };
}

function runShortCliCommand(binaryPath, args, env, timeoutMs = 4500) {
    return new Promise(resolve => {
        const spec = resolveSpawnSpec(binaryPath, args);
        execFile(
            spec.command,
            spec.args,
            {
                env: { ...env, ...spec.envPatch },
                timeout: timeoutMs,
                windowsHide: true,
                windowsVerbatimArguments: spec.windowsVerbatimArguments,
                maxBuffer: 1024 * 1024,
            },
            (error, stdout, stderr) => {
                resolve({
                    ok: !error,
                    code: error && typeof error.code === 'number' ? error.code : error ? 1 : 0,
                    stdout: (stdout || '').toString().trim(),
                    stderr: (stderr || '').toString().trim(),
                    errorMessage: error ? error.message : null,
                });
            }
        );
    });
}

class CliExecutionError extends Error {
    constructor(classified) {
        super(classified.message);
        this.name = 'CliExecutionError';
        this.code = classified.code;
        this.fallbackRecommended = classified.fallbackRecommended;
    }
}

function terminateChildProcess(proc) {
    if (!proc || proc.exitCode !== null) {
        return null;
    }

    try {
        proc.stdin?.end();
        proc.stdin?.destroy();
    } catch {
        // Ignore stdin cleanup errors
    }

    try {
        proc.stdout?.destroy();
        proc.stderr?.destroy();
    } catch {
        // Ignore stdio destroy errors
    }

    try {
        proc.kill();
    } catch {
        // Ignore kill failure
    }

    try {
        proc.unref();
    } catch {
        // Ignore unref failure
    }

    return proc;
}

function waitForChildExit(proc, timeoutMs = 1500) {
    if (!proc || proc.exitCode !== null) {
        return Promise.resolve();
    }

    return new Promise(resolve => {
        let done = false;
        const finish = () => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            resolve();
        };
        proc.once('close', finish);
        // Keep this timer referenced: the child is unref'd in terminateChildProcess, so an unref'd
        // timer would let the event loop end (and the awaiting caller hang) on newer Node versions.
        const timer = setTimeout(finish, timeoutMs);
    });
}

module.exports = { buildCliEnv, runShortCliCommand, CliExecutionError, terminateChildProcess, waitForChildExit };
