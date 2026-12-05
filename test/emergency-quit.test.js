// The Ctrl+Shift+E handler of window.js, with Electron and the sessions replaced by stand-ins.
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-quit-'));
os.homedir = () => home;

const shortcuts = new Map();
const calls = [];

const originalLoad = Module._load;
Module._load = function (request, ...rest) {
    if (request === 'electron') {
        return {
            app: { quit: () => calls.push('quit') },
            globalShortcut: {
                register: (accelerator, callback) => Boolean(shortcuts.set(accelerator, callback)),
                unregisterAll: () => shortcuts.clear(),
            },
            screen: { getPrimaryDisplay: () => ({ workAreaSize: { width: 1920, height: 1080 } }) },
        };
    }
    if (request === './localai') return { closeLocalSession: () => calls.push('close local') };
    if (request === './cliai') return { closeCliSession: () => calls.push('close cli') };
    return originalLoad.call(this, request, ...rest);
};

const storage = require('../src/storage');
const { updateGlobalShortcuts } = require('../src/utils/window');
const { getDefaultKeybinds } = require('../src/utils/keybinds');

test.after(() => fs.rmSync(home, { recursive: true, force: true }));

test('the quit shortcut closes everything and deletes nothing', async () => {
    storage.initializeStorage();
    storage.setApiKey('test-key');
    const notes = path.join(storage.getDefaultContextDir(), 'notes.txt');
    fs.mkdirSync(path.dirname(notes), { recursive: true });
    fs.writeFileSync(notes, 'keep me');

    const window = {
        isDestroyed: () => false,
        hide: () => calls.push('hide'),
        webContents: { send: channel => calls.push(`send ${channel}`) },
    };
    const session = { current: { close: () => calls.push('close live') } };
    updateGlobalShortcuts(getDefaultKeybinds(), window, () => calls.push('send'), session);

    shortcuts.get('Ctrl+Shift+E')();
    await new Promise(resolve => setTimeout(resolve, 400));

    // Nothing is sent to the window, so it cannot be told to delete anything
    assert.deepEqual(calls, ['hide', 'close live', 'close local', 'close cli', 'quit']);
    assert.equal(session.current, null);
    assert.equal(storage.getApiKey(), 'test-key');
    assert.equal(fs.readFileSync(notes, 'utf8'), 'keep me');
});
