const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { isSetupEvent, startsOldProgram, removeOldShortcuts } = require('../src/utils/old-shortcuts');

const ROOT = 'C:\\Users\\you\\AppData\\Local\\cheating_daddy';
const NEW_EXE = `${ROOT}\\app-0.16.0\\Cheating Daddy Krypton.exe`;

test('shortcuts are touched only when the Windows installer starts the app', () => {
    for (const event of ['--squirrel-install', '--squirrel-updated', '--squirrel-uninstall']) {
        assert.equal(isSetupEvent(['app.exe', event], 'win32'), true, event);
    }
    assert.equal(isSetupEvent(['app.exe'], 'win32'), false);
    assert.equal(isSetupEvent(['app.exe', '--squirrel-obsolete'], 'win32'), false);
    assert.equal(isSetupEvent(['app', '--squirrel-updated'], 'linux'), false);
});

test('only shortcuts to the old program of this installation count as old', () => {
    assert.equal(startsOldProgram({ target: `${ROOT}\\Cheating Daddy.exe` }, ROOT), true);
    assert.equal(startsOldProgram({ target: `${ROOT}\\app-0.15.0\\CHEATING DADDY.EXE` }, ROOT), true);
    assert.equal(startsOldProgram({ target: `${ROOT}\\Update.exe`, args: '--processStart "Cheating Daddy.exe"' }, ROOT), true);

    assert.equal(startsOldProgram({ target: `${ROOT}\\Cheating Daddy Krypton.exe` }, ROOT), false);
    assert.equal(startsOldProgram({ target: `${ROOT}\\Update.exe`, args: '--processStart "Cheating Daddy Krypton.exe"' }, ROOT), false);
    // A portable copy or another program of the same name is the user's own
    assert.equal(startsOldProgram({ target: 'D:\\Portable\\Cheating Daddy.exe' }, ROOT), false);
    assert.equal(startsOldProgram({ target: `${ROOT}_other\\Cheating Daddy.exe` }, ROOT), false);
    assert.equal(startsOldProgram({}, ROOT), false);
});

test('old shortcuts are deleted from the desktop and the Start menu, and everything else stays', () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-shortcuts-'));
    try {
        const desktop = path.join(home, 'Desktop');
        const startMenu = path.join(home, 'Programs');
        fs.mkdirSync(path.join(startMenu, 'sohzm'), { recursive: true });
        fs.mkdirSync(path.join(desktop, 'folder'), { recursive: true });

        const targets = new Map();
        const add = (file, target) => {
            fs.writeFileSync(file, 'shortcut');
            targets.set(file, target);
            return file;
        };
        const old = `${ROOT}\\Cheating Daddy.exe`;
        const onDesktop = add(path.join(desktop, 'Cheating Daddy.lnk'), old);
        const inMenu = add(path.join(startMenu, 'sohzm', 'Cheating Daddy.lnk'), old);
        const renamed = add(path.join(desktop, 'My helper.LNK'), old);
        const kept = [
            add(path.join(desktop, 'Cheating Daddy Krypton.lnk'), `${ROOT}\\Cheating Daddy Krypton.exe`),
            add(path.join(desktop, 'Notepad.lnk'), 'C:\\Windows\\notepad.exe'),
            add(path.join(desktop, 'folder', 'Cheating Daddy.lnk'), old),
            add(path.join(desktop, 'notes.txt'), old),
            add(path.join(desktop, 'broken.lnk'), null),
        ];
        const readShortcutLink = file => {
            const target = targets.get(file);
            if (!target) throw new Error('not a shortcut');
            return { target, args: '' };
        };

        const removed = removeOldShortcuts({ execPath: NEW_EXE, desktop, startMenu, readShortcutLink });

        assert.deepEqual(removed.sort(), [onDesktop, inMenu, renamed].sort());
        for (const file of removed) assert.equal(fs.existsSync(file), false, file);
        for (const file of kept) assert.equal(fs.existsSync(file), true, file);

        const missing = path.join(home, 'nowhere');
        assert.deepEqual(removeOldShortcuts({ execPath: NEW_EXE, desktop: missing, startMenu: missing, readShortcutLink }), []);
    } finally {
        fs.rmSync(home, { recursive: true, force: true });
    }
});
