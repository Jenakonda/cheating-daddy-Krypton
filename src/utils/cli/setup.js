// Opening a terminal that installs a CLI or signs in to it.
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const { windowsPowerShellEnvironment } = require('../platform');
const { CLI_INSTALL_HINTS, isSafeCustomPath, resolveCliBinary } = require('./binaries');

function escapePowerShellSingleQuoted(value) {
    return String(value || '').replace(/'/g, "''");
}

function escapePosixSingleQuoted(value) {
    return String(value || '').replace(/'/g, "'\\''");
}

function buildCliSetupScript({ provider, action = 'install', resolvedPath = '', platform = process.platform } = {}) {
    if (provider !== 'claude' && provider !== 'gemini') {
        throw new Error('Invalid CLI provider');
    }
    if (action !== 'install' && action !== 'login') {
        throw new Error('Invalid CLI setup action');
    }

    const hint = CLI_INSTALL_HINTS[provider];
    const safeResolved = typeof resolvedPath === 'string' && resolvedPath.trim() && isSafeCustomPath(resolvedPath.trim()) ? resolvedPath.trim() : '';

    if (platform === 'win32') {
        const windowTitle = escapePowerShellSingleQuoted(`Cheating Daddy Krypton — ${hint.label}`);
        const envCleanup = [
            'Remove-Item Env:ANTHROPIC_API_KEY -ErrorAction SilentlyContinue',
            'Remove-Item Env:ANTHROPIC_AUTH_TOKEN -ErrorAction SilentlyContinue',
            'Remove-Item Env:GEMINI_API_KEY -ErrorAction SilentlyContinue',
            'Remove-Item Env:GOOGLE_API_KEY -ErrorAction SilentlyContinue',
        ];
        const pathRefresh = [
            "$machinePath = [System.Environment]::GetEnvironmentVariable('Path', 'Machine')",
            "$userPath = [System.Environment]::GetEnvironmentVariable('Path', 'User')",
            '$extraDirs = @(',
            "    (Join-Path $env:LOCALAPPDATA 'agy\\bin'),",
            "    (Join-Path $env:USERPROFILE '.local\\bin'),",
            "    (Join-Path $env:USERPROFILE '.claude\\local'),",
            "    (Join-Path $env:APPDATA 'npm')",
            ') | Where-Object { $_ -and (Test-Path $_) }',
            "$env:Path = (($extraDirs + @($machinePath, $userPath, $env:Path)) | Where-Object { $_ }) -join ';'",
        ];
        const loginInvocation = action === 'login' && safeResolved ? `& '${escapePowerShellSingleQuoted(safeResolved)}'` : `& ${hint.loginCommand}`;

        const lines = ["$ErrorActionPreference = 'Continue'", `try { $Host.UI.RawUI.WindowTitle = '${windowTitle}' } catch {}`, ...envCleanup];

        if (action === 'install') {
            lines.push(
                `Write-Host '=== Installing ${escapePowerShellSingleQuoted(hint.label)} ===' -ForegroundColor Cyan`,
                `try { ${hint.installWin} } catch { Write-Host "Install error: $_" -ForegroundColor Red; exit 1 }`,
                ...pathRefresh,
                "Write-Host ''",
                "Write-Host 'Sign in via your browser, then close this window and return to Cheating Daddy Krypton.' -ForegroundColor Green",
                loginInvocation
            );
        } else {
            lines.push(
                ...pathRefresh,
                `Write-Host '=== Sign in to ${escapePowerShellSingleQuoted(hint.label)} ===' -ForegroundColor Cyan`,
                "Write-Host 'Sign in via your browser, then close this window and return to Cheating Daddy Krypton.' -ForegroundColor Green",
                loginInvocation
            );
        }

        return lines.join('\n');
    }

    const posixLogin = action === 'login' && safeResolved ? `'${escapePosixSingleQuoted(safeResolved)}'` : hint.loginCommand;
    const lines = ['unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN GEMINI_API_KEY GOOGLE_API_KEY'];

    if (action === 'install') {
        lines.push(
            `echo "=== Installing ${hint.label} ==="`,
            `${hint.installUnix}`,
            'export PATH="$HOME/.local/bin:/usr/local/bin:$PATH"',
            'echo "Sign in via your browser, then close this window and return to Cheating Daddy Krypton."',
            posixLogin
        );
    } else {
        // The Node a CLI from nvm needs is beside it, and this shell does not load nvm
        const folder = safeResolved ? `'${escapePosixSingleQuoted(path.posix.dirname(safeResolved))}':` : '';
        lines.push(
            `export PATH=${folder}"$HOME/.local/bin:/usr/local/bin:$PATH"`,
            `echo "=== Sign in to ${hint.label} ==="`,
            'echo "Sign in via your browser, then close this window and return to Cheating Daddy Krypton."',
            posixLogin
        );
    }

    return lines.join('\n');
}

// Terminals and what each of them takes before the command to run. The first one installed is used.
const LINUX_TERMINALS = [
    // Opens the terminal the desktop is set to use
    ['xdg-terminal-exec', []],
    ['ptyxis', ['--new-window', '--']],
    ['gnome-terminal', ['--']],
    ['kgx', ['--']],
    ['konsole', ['-e']],
    ['xfce4-terminal', ['-x']],
    ['x-terminal-emulator', ['-e']],
    ['xterm', ['-e']],
];

function isCommandInstalled(command) {
    try {
        execFileSync('which', [command], { timeout: 1500, stdio: 'ignore' });
        return true;
    } catch {
        return false;
    }
}

function buildCliSetupLaunchSpec({
    provider,
    action = 'install',
    customPath = '',
    platform = process.platform,
    resolvedPath = null,
    isInstalled = isCommandInstalled,
} = {}) {
    if (provider !== 'claude' && provider !== 'gemini') {
        throw new Error('Invalid CLI provider');
    }
    if (action !== 'install' && action !== 'login') {
        throw new Error('Invalid CLI setup action');
    }

    const trimmedCustom = typeof customPath === 'string' ? customPath.trim() : '';
    if (trimmedCustom && !isSafeCustomPath(trimmedCustom)) {
        throw new Error('Invalid custom executable path');
    }

    let effectiveResolvedPath = '';
    if (typeof resolvedPath === 'string') {
        if (resolvedPath.trim() && !isSafeCustomPath(resolvedPath.trim())) {
            throw new Error('Invalid resolved executable path');
        }
        effectiveResolvedPath = resolvedPath.trim();
    } else if (action === 'login') {
        const resolved = resolveCliBinary(provider, trimmedCustom);
        effectiveResolvedPath = resolved.found && resolved.path ? resolved.path : '';
    }

    const script = buildCliSetupScript({
        provider,
        action,
        resolvedPath: effectiveResolvedPath,
        platform,
    });
    const label = CLI_INSTALL_HINTS[provider].label;

    if (platform === 'win32') {
        const encoded = Buffer.from(script, 'utf16le').toString('base64');
        const powershellExe = process.env.SystemRoot
            ? path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
            : 'powershell.exe';
        return {
            platform: 'win32',
            command: powershellExe,
            args: [
                '-NoProfile',
                '-NonInteractive',
                '-WindowStyle',
                'Hidden',
                '-Command',
                `Start-Process -FilePath '${escapePowerShellSingleQuoted(powershellExe)}' -ArgumentList '-NoExit','-NoProfile','-ExecutionPolicy','Bypass','-EncodedCommand','${encoded}'`,
            ],
            // The install scripts need Get-FileHash, see windowsPowerShellEnvironment
            spawnOptions: { windowsHide: true, stdio: 'ignore', env: windowsPowerShellEnvironment(process.env) },
            script,
            encodedScript: encoded,
            label,
        };
    }

    const bashCommand = `${script}; echo; read -n 1 -s -r -p 'Press any key to close...'`;
    const terminal = LINUX_TERMINALS.find(([name]) => isInstalled(name));
    if (!terminal) {
        const hint = CLI_INSTALL_HINTS[provider];
        const byHand = action === 'install' ? hint.installUnix : effectiveResolvedPath || hint.loginCommand;
        throw new Error(`No terminal program was found. Open one yourself and run: ${byHand}`);
    }
    const [command, before] = terminal;

    return {
        platform: 'linux',
        command,
        args: [...before, 'bash', '-lc', bashCommand],
        script,
        label,
        spawnOptions: { detached: true, stdio: 'ignore' },
    };
}

function launchCliSetup({ provider, action = 'install', customPath = '', platform = process.platform, spawnFn = spawn, isInstalled } = {}) {
    try {
        const spec = buildCliSetupLaunchSpec({ provider, action, customPath, platform, isInstalled });
        const child = spawnFn(spec.command, spec.args, spec.spawnOptions);
        if (child && typeof child.on === 'function') {
            child.on('error', err => {
                console.error(`Failed to launch CLI setup for ${provider}:`, err);
            });
        }
        child?.unref?.();

        return {
            success: true,
            provider,
            action,
            label: spec.label,
            message: `Opened setup terminal for ${spec.label}.`,
        };
    } catch (error) {
        return {
            success: false,
            error: error?.message || 'Failed to launch CLI setup',
        };
    }
}

module.exports = { buildCliSetupScript, buildCliSetupLaunchSpec, launchCliSetup };
