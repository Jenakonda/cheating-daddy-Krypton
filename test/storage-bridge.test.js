// The window's side of the storage: a write that fails must be announced, not silently lost.
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const calls = [];
let answer = { success: true };
const originalLoad = Module._load;
Module._load = function (request, ...rest) {
    if (request === 'electron') {
        return {
            ipcRenderer: {
                invoke: async (...args) => {
                    calls.push(args);
                    return answer;
                },
            },
        };
    }
    return originalLoad.call(this, request, ...rest);
};

global.window = new EventTarget();
const { storage } = require('../src/renderer/storage');
const failures = [];
window.addEventListener('storage-write-failed', event => failures.push(event.detail.kind));

test.after(() => {
    Module._load = originalLoad;
    delete global.window;
});

const WRITES = [
    ['setConfig', [{}], 'settings'],
    ['updateConfig', ['layout', 'compact'], 'settings'],
    ['setCredentials', [{}], 'settings'],
    ['setApiKey', ['k'], 'settings'],
    ['setGroqApiKey', ['k'], 'settings'],
    ['setBackupKeys', ['gemini', []], 'settings'],
    ['setPreferences', [{}], 'settings'],
    ['updatePreference', ['audioMode', 'both'], 'settings'],
    ['setKeybinds', [null], 'settings'],
    ['saveSession', ['1', {}], 'history'],
];

test('every write that fails is announced, and its result still reaches the caller', async () => {
    for (const [name, args, kind] of WRITES) {
        failures.length = 0;
        answer = { success: false };
        assert.deepEqual(await storage[name](...args), { success: false }, name);
        assert.deepEqual(failures, [kind], name);
        assert.deepEqual(calls.at(-1).slice(1), args, name);
    }
});

test('a write that works and a read that fails announce nothing', async () => {
    failures.length = 0;
    answer = { success: true };
    for (const [name, args] of WRITES) await storage[name](...args);
    answer = { success: false };
    await storage.getPreferences();
    await storage.getConfig();
    assert.deepEqual(failures, []);
});
