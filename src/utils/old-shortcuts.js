// Installers up to 0.15.0 named the program "Cheating Daddy.exe". After an update to the new name the shortcuts
// made then start nothing, so the installer's start of the app removes them. Squirrel makes the new ones.
const fs = require('fs');
const path = require('path');

const OLD_EXE = 'cheating daddy.exe';
// The installer starts the app with one of these to let it add or remove its shortcuts
const SETUP_EVENTS = ['--squirrel-install', '--squirrel-updated', '--squirrel-uninstall'];

const isSetupEvent = (argv, platform = process.platform) => platform === 'win32' && SETUP_EVENTS.includes(argv[1]);

/** True when a shortcut starts the program of the old name from this installation, directly or through Update.exe. */
function startsOldProgram({ target = '', args = '' }, installRoot) {
    const relative = path.win32.relative(installRoot, target);
    if (!relative || relative.startsWith('..') || path.win32.isAbsolute(relative)) {
        return false;
    }
    const program = path.win32.basename(target).toLowerCase();
    return program === OLD_EXE || (program === 'update.exe' && args.toLowerCase().includes(OLD_EXE));
}

/** The shortcuts in a folder and, with a depth, in its subfolders. */
function listShortcuts(folder, depth) {
    let entries;
    try {
        entries = fs.readdirSync(folder, { withFileTypes: true });
    } catch {
        return [];
    }
    return entries.flatMap(entry => {
        const full = path.join(folder, entry.name);
        if (entry.isDirectory()) {
            return depth > 0 ? listShortcuts(full, depth - 1) : [];
        }
        return entry.name.toLowerCase().endsWith('.lnk') ? [full] : [];
    });
}

/**
 * Deletes the old shortcuts and returns their paths. `execPath` is the program inside <install root>\app-<version>.
 * Never throws: a shortcut that cannot be read or deleted must not stop an installation.
 */
function removeOldShortcuts({ execPath, desktop, startMenu, readShortcutLink }) {
    const installRoot = path.win32.dirname(path.win32.dirname(execPath));
    // The Start menu keeps the shortcut in a folder named after the author
    const candidates = [...listShortcuts(desktop, 0), ...listShortcuts(startMenu, 1)];

    return candidates.filter(file => {
        try {
            if (!startsOldProgram(readShortcutLink(file), installRoot)) {
                return false;
            }
            fs.unlinkSync(file);
            return true;
        } catch {
            return false;
        }
    });
}

module.exports = { isSetupEvent, startsOldProgram, removeOldShortcuts };
