// Where the CLI programs are and how to start them.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { getPlatformTraits } = require('../platform');

const CLI_INSTALL_HINTS = {
    claude: {
        label: 'Claude Code CLI',
        subscription: 'Claude Pro / Max',
        installWin: 'irm https://claude.ai/install.ps1 | iex',
        installUnix: 'curl -fsSL https://claude.ai/install.sh | bash',
        installNpm: 'npm install -g @anthropic-ai/claude-code',
        loginCommand: 'claude',
        loginHint: 'Run `claude` in terminal and sign in with your Claude Pro account.',
    },
    gemini: {
        label: 'Google Antigravity CLI (agy)',
        subscription: 'Google AI Pro / Ultra',
        installWin: 'irm https://antigravity.google/cli/install.ps1 | iex',
        installUnix: 'curl -fsSL https://antigravity.google/cli/install.sh | bash',
        installCmd: 'curl -fsSL https://antigravity.google/cli/install.cmd -o install.cmd && install.cmd && del install.cmd',
        installNpm: 'irm https://antigravity.google/cli/install.ps1 | iex',
        loginCommand: 'agy',
        loginHint: 'Run `agy` in terminal and sign in with your Google AI Pro account.',
    },
};

const DANGEROUS_PATH_PATTERN = /[\0\r\n;|&`$<>]/;

function isSafeCustomPath(inputPath) {
    if (typeof inputPath !== 'string') {
        return false;
    }

    const trimmed = inputPath.trim();
    if (!trimmed || trimmed.length > 512) {
        return false;
    }

    return !DANGEROUS_PATH_PATTERN.test(trimmed);
}

function isAgyBinary(binaryPath) {
    if (typeof binaryPath !== 'string' || !binaryPath.trim()) {
        return false;
    }
    // win32 rules split on both slashes, so a Windows path is understood on Linux too
    const base = path.win32
        .basename(binaryPath.trim())
        .toLowerCase()
        .replace(/\.(exe|cmd|bat|js|mjs|cjs)$/i, '');
    return base === 'agy' || base.startsWith('agy-') || base.includes('mock-agy');
}

/**
 * The folders where Node versions installed with nvm keep their programs, newest version first.
 * nvm puts them on the PATH of a terminal only, not of an app started from the desktop menu.
 */
function getNvmBinDirs(home = os.homedir(), nvmDir = process.env.NVM_DIR) {
    const versions = path.join(nvmDir || path.join(home, '.nvm'), 'versions', 'node');
    try {
        return fs
            .readdirSync(versions)
            .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
            .map(version => path.join(versions, version, 'bin'));
    } catch {
        return [];
    }
}

/** A CLI installed with npm starts through `#!/usr/bin/env node`, so the Node beside it has to be on the PATH. */
function getNodeBesideEnv(binaryPath, platform = process.platform) {
    if (platform === 'win32') return {};
    const folder = path.dirname(binaryPath);
    if (!fs.existsSync(path.join(folder, 'node'))) return {};
    return { PATH: [folder, process.env.PATH].filter(Boolean).join(path.delimiter) };
}

function getCandidateBinaryPaths(commandName) {
    const home = os.homedir();
    const isWin = process.platform === 'win32';

    if (isWin) {
        const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
        const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');

        if (commandName === 'claude') {
            return [
                path.join(home, '.local', 'bin', 'claude.exe'),
                path.join(home, '.claude', 'local', 'claude.exe'),
                path.join(localAppData, 'Programs', 'claude', 'claude.exe'),
                path.join(localAppData, 'AnthropicClaude', 'claude.exe'),
                path.join(appData, 'npm', 'claude.cmd'),
            ];
        }

        if (commandName === 'agy') {
            return [
                path.join(localAppData, 'agy', 'bin', 'agy.exe'),
                path.join(localAppData, 'agy', 'bin', 'agy.cmd'),
                path.join(home, '.local', 'bin', 'agy.exe'),
                path.join(appData, 'Antigravity', 'bin', 'agy.exe'),
                path.join(home, '.gemini', 'antigravity', 'bin', 'agy.exe'),
            ];
        }

        return [
            path.join(appData, 'npm', 'gemini.cmd'),
            path.join(home, '.local', 'bin', 'gemini.exe'),
            path.join(localAppData, 'Programs', 'gemini', 'gemini.exe'),
            path.join(appData, 'npm', 'gemini.exe'),
        ];
    }

    const fromNvm = getNvmBinDirs(home).map(folder => path.join(folder, commandName));

    if (commandName === 'claude') {
        return [
            path.join(home, '.local', 'bin', 'claude'),
            path.join(home, '.claude', 'local', 'claude'),
            '/usr/local/bin/claude',
            path.join(home, '.npm-global', 'bin', 'claude'),
            ...fromNvm,
        ];
    }

    if (commandName === 'agy') {
        return [path.join(home, '.local', 'bin', 'agy'), '/usr/local/bin/agy', path.join(home, '.antigravity', 'bin', 'agy'), ...fromNvm];
    }

    return ['/usr/local/bin/gemini', path.join(home, '.local', 'bin', 'gemini'), path.join(home, '.npm-global', 'bin', 'gemini'), ...fromNvm];
}

function selectPreferredWhereMatch(lines) {
    const existing = lines
        .map(line => line.trim())
        .filter(Boolean)
        .filter(candidate => {
            try {
                return fs.existsSync(candidate) && fs.statSync(candidate).isFile();
            } catch {
                return false;
            }
        });

    if (existing.length === 0) {
        return null;
    }

    if (process.platform === 'win32') {
        const preferredOrder = ['.exe', '.cmd', '.bat', '.js', '.mjs', '.cjs'];
        for (const ext of preferredOrder) {
            const match = existing.find(item => item.toLowerCase().endsWith(ext));
            if (match) {
                return match;
            }
        }
    }

    return existing[0];
}

function findExecutableForCommand(commandName) {
    const locator = getPlatformTraits().commandLocator;
    try {
        const output = execFileSync(locator, [commandName], {
            encoding: 'utf8',
            timeout: 2000,
            windowsHide: true,
            stdio: ['ignore', 'pipe', 'ignore'],
        });
        const match = selectPreferredWhereMatch(output.split(/\r?\n/));
        if (match) {
            return { found: true, path: match, source: 'path' };
        }
    } catch {
        // Binary not on PATH; continue checking known directories
    }

    for (const candidate of getCandidateBinaryPaths(commandName)) {
        try {
            if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
                return { found: true, path: candidate, source: 'fallback' };
            }
        } catch {
            // Ignore unreadable paths
        }
    }

    return { found: false, path: null, source: null };
}

function resolveCliBinary(provider, customPath = '') {
    if (provider !== 'claude' && provider !== 'gemini') {
        return { found: false, path: null, source: null, error: `Unsupported CLI provider: ${provider}` };
    }

    const trimmedCustom = typeof customPath === 'string' ? customPath.trim() : '';
    if (trimmedCustom) {
        if (!isSafeCustomPath(trimmedCustom)) {
            return { found: false, path: null, source: 'custom', error: 'Invalid custom executable path' };
        }

        const resolved = path.resolve(trimmedCustom);
        try {
            if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
                return { found: true, path: resolved, source: 'custom', error: null };
            }
        } catch {
            // Fall through to not found error
        }

        return { found: false, path: null, source: 'custom', error: `Executable not found at ${resolved}` };
    }

    // For Google AI Pro, prefer Antigravity CLI ('agy') first, then fall back to legacy 'gemini'
    const commandsToSearch = provider === 'gemini' ? ['agy', 'gemini'] : ['claude'];
    for (const commandName of commandsToSearch) {
        const match = findExecutableForCommand(commandName);
        if (match.found) {
            return { found: true, path: match.path, source: match.source, error: null };
        }
    }

    return {
        found: false,
        path: null,
        source: null,
        error: `${CLI_INSTALL_HINTS[provider].label} not found`,
    };
}

function resolveNodeExecutable() {
    if (!process.versions.electron) {
        return { command: process.execPath, env: {} };
    }

    const locator = getPlatformTraits().commandLocator;
    try {
        const output = execFileSync(locator, ['node'], {
            encoding: 'utf8',
            timeout: 2000,
            windowsHide: true,
            stdio: ['ignore', 'pipe', 'ignore'],
        });
        const match = selectPreferredWhereMatch(output.split(/\r?\n/));
        if (match) {
            return { command: match, env: {} };
        }
    } catch {
        // Fall back to Electron binary acting as Node
    }

    return {
        command: process.execPath,
        env: { ELECTRON_RUN_AS_NODE: '1' },
    };
}

function parseNpmCmdShim(cmdFilePath) {
    try {
        const content = fs.readFileSync(cmdFilePath, 'utf8');
        const match = content.match(/(?:%dp0%|%~dp0)[\\/]*([^"\r\n]+\.(?:[cm]?js|exe))/i);
        if (!match) {
            return null;
        }

        // The shim writes Windows separators
        const targetPath = path.resolve(path.dirname(cmdFilePath), ...match[1].split(/[\\/]+/));
        if (fs.existsSync(targetPath) && fs.statSync(targetPath).isFile()) {
            return targetPath;
        }
    } catch {
        // Ignore parse failures
    }

    return null;
}

function quoteCmdArg(value) {
    const str = String(value).replace(/\r?\n+/g, ' ');
    if (!/[\s"&|<>^()]/.test(str)) {
        return str;
    }
    return `"${str.replace(/"/g, '""')}"`;
}

function resolveSpawnSpec(binaryPath, args = []) {
    const lower = binaryPath.toLowerCase();

    if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.cjs')) {
        const node = resolveNodeExecutable();
        return {
            command: node.command,
            args: [binaryPath, ...args],
            envPatch: node.env,
            windowsVerbatimArguments: false,
            viaCmdShell: false,
        };
    }

    if (process.platform === 'win32' && (lower.endsWith('.cmd') || lower.endsWith('.bat'))) {
        const shimTarget = parseNpmCmdShim(binaryPath);
        if (shimTarget) {
            if (shimTarget.toLowerCase().endsWith('.exe')) {
                return {
                    command: shimTarget,
                    args,
                    envPatch: {},
                    windowsVerbatimArguments: false,
                    viaCmdShell: false,
                };
            }

            const node = resolveNodeExecutable();
            return {
                command: node.command,
                args: [shimTarget, ...args],
                envPatch: node.env,
                windowsVerbatimArguments: false,
                viaCmdShell: false,
            };
        }

        const commandLine = [quoteCmdArg(binaryPath), ...args.map(quoteCmdArg)].join(' ');
        return {
            command: process.env.ComSpec || 'cmd.exe',
            args: ['/d', '/s', '/c', `"${commandLine}"`],
            envPatch: {},
            windowsVerbatimArguments: true,
            viaCmdShell: true,
        };
    }

    return {
        command: binaryPath,
        args,
        envPatch: getNodeBesideEnv(binaryPath),
        windowsVerbatimArguments: false,
        viaCmdShell: false,
    };
}

module.exports = {
    CLI_INSTALL_HINTS,
    isSafeCustomPath,
    isAgyBinary,
    getNvmBinDirs,
    getNodeBesideEnv,
    resolveCliBinary,
    parseNpmCmdShim,
    quoteCmdArg,
    resolveSpawnSpec,
};
