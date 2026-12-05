// Whether each CLI is installed and signed in.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { isAgyBinary, resolveCliBinary } = require('./binaries');
const { buildCliEnv, runShortCliCommand } = require('./processes');

function hasNonEmptyFile(filePath, minBytes = 2) {
    try {
        if (!fs.existsSync(filePath)) {
            return false;
        }
        const stat = fs.statSync(filePath);
        return stat.isFile() && stat.size >= minBytes;
    } catch {
        return false;
    }
}

async function detectClaudeAuth(binaryPath, env) {
    const res = await runShortCliCommand(binaryPath, ['auth', 'status'], env, 4000);
    const combined = `${res.stdout}\n${res.stderr}`.trim();

    if (combined) {
        try {
            const parsed = JSON.parse(combined);
            if (typeof parsed.loggedIn === 'boolean') {
                return {
                    authStatus: parsed.loggedIn ? 'authenticated' : 'unauthenticated',
                    authDetail: parsed.loggedIn
                        ? parsed.subscriptionType
                            ? `Signed in (${parsed.subscriptionType})`
                            : 'Signed in to Claude'
                        : 'Run `claude` to sign in',
                };
            }
        } catch {
            // Not JSON output; evaluate text heuristically
        }

        if (/not logged in|logged out|login required|unauthenticated/i.test(combined)) {
            return {
                authStatus: 'unauthenticated',
                authDetail: 'Run `claude` in terminal to sign in',
            };
        }

        if (res.ok && /logged\s*in|authenticated|claude\s*(pro|max)|oauth|email/i.test(combined)) {
            return {
                authStatus: 'authenticated',
                authDetail: 'Signed in to Claude',
            };
        }
    }

    const home = os.homedir();
    const hasCreds = hasNonEmptyFile(path.join(home, '.claude', '.credentials.json'), 10);
    if (hasCreds) {
        return {
            authStatus: 'authenticated',
            authDetail: 'Claude credentials found',
        };
    }

    const hasClaudeJson = hasNonEmptyFile(path.join(home, '.claude.json'), 10);
    if (hasClaudeJson) {
        return {
            authStatus: 'unknown',
            authDetail: 'Installed (login verified on first session)',
        };
    }

    return {
        authStatus: 'unauthenticated',
        authDetail: 'Run `claude` in terminal to sign in',
    };
}

function hasNonEmptyDir(dirPath) {
    try {
        if (!fs.existsSync(dirPath)) return false;
        const stat = fs.statSync(dirPath);
        return stat.isDirectory() && fs.readdirSync(dirPath).length > 0;
    } catch {
        return false;
    }
}

function detectGeminiAuth(binaryPath = '') {
    const home = os.homedir();
    const geminiDir = path.join(home, '.gemini');

    if (isAgyBinary(binaryPath)) {
        const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
        if (
            hasNonEmptyDir(path.join(geminiDir, 'antigravity')) ||
            hasNonEmptyDir(path.join(geminiDir, 'antigravity-cli')) ||
            hasNonEmptyDir(path.join(appData, 'Antigravity'))
        ) {
            return {
                authStatus: 'authenticated',
                authDetail: 'Antigravity CLI (Google AI Pro) ready',
            };
        }

        return {
            authStatus: 'unauthenticated',
            authDetail: 'Run `agy` in terminal to sign in with Google',
        };
    }

    if (hasNonEmptyFile(path.join(geminiDir, 'oauth_creds.json'), 10) || hasNonEmptyFile(path.join(geminiDir, 'google_accounts.json'), 10)) {
        return {
            authStatus: 'authenticated',
            authDetail: 'Google OAuth credentials found',
        };
    }

    if (hasNonEmptyFile(path.join(geminiDir, 'settings.json'), 2)) {
        return {
            authStatus: 'unknown',
            authDetail: 'Installed (verify Google login if prompted)',
        };
    }

    return {
        authStatus: 'unauthenticated',
        authDetail: 'Run `agy` in terminal to sign in with Google',
    };
}

async function checkCliStatus(provider, customPath = '') {
    const resolved = resolveCliBinary(provider, customPath);
    const hostApiKeyDetected =
        provider === 'claude'
            ? Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)
            : Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);

    if (!resolved.found) {
        return {
            provider,
            engine: provider,
            installed: false,
            resolvedPath: null,
            source: resolved.source,
            version: null,
            authStatus: 'missing',
            authDetail: resolved.error || `${provider} CLI not found`,
            hostApiKeyDetected,
        };
    }

    const env = buildCliEnv(provider, { useSubscriptionAuth: true });
    const versionResult = await runShortCliCommand(resolved.path, ['--version'], env, 5000);
    const versionLine = (versionResult.stdout || versionResult.stderr || '').split(/\r?\n/).find(line => line.trim()) || null;

    const auth = provider === 'claude' ? await detectClaudeAuth(resolved.path, env) : detectGeminiAuth(resolved.path);
    const engine = provider === 'gemini' && isAgyBinary(resolved.path) ? 'agy' : provider;

    return {
        provider,
        engine,
        installed: true,
        resolvedPath: resolved.path,
        source: resolved.source,
        version: versionLine ? versionLine.trim() : null,
        authStatus: auth.authStatus,
        authDetail: auth.authDetail,
        hostApiKeyDetected,
    };
}

async function checkAllCliStatuses({ claudePath = '', geminiPath = '' } = {}) {
    const [claude, gemini] = await Promise.all([checkCliStatus('claude', claudePath), checkCliStatus('gemini', geminiPath)]);
    return { claude, gemini };
}

module.exports = { checkCliStatus, checkAllCliStatuses };
