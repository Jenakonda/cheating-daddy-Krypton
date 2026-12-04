const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// The harness needs `ws` only to talk to a running app
const originalLoad = Module._load;
Module._load = function (request, ...rest) {
    return request === 'ws' ? class {} : originalLoad.call(this, request, ...rest);
};
const { isolatedEnvironment, profileConfigDir } = require('../test-ui/harness');
Module._load = originalLoad;

test('the app under test gets neither the developer folders nor the installed CLIs', t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-harness-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const cliFolder = path.join(root, 'cli');
    const toolFolder = path.join(root, 'tools');
    fs.mkdirSync(cliFolder);
    fs.mkdirSync(toolFolder);
    fs.writeFileSync(path.join(cliFolder, 'agy.exe'), '');
    fs.writeFileSync(path.join(toolFolder, 'git.exe'), '');
    const profile = path.join(root, 'profile');

    const env = isolatedEnvironment(profile, {
        Path: [cliFolder, toolFolder].join(path.delimiter),
        LOCALAPPDATA: 'C:\\real',
        ELECTRON_RUN_AS_NODE: '1',
    });

    assert.equal(env.Path, toolFolder);
    assert.equal(env.PATH, undefined);
    for (const name of ['USERPROFILE', 'HOME', 'APPDATA', 'LOCALAPPDATA']) {
        assert.ok(env[name].startsWith(profile), name);
    }
    assert.equal(env.ELECTRON_RUN_AS_NODE, undefined);
});

test('the fake profile keeps settings where the app looks for them on each system', () => {
    assert.equal(profileConfigDir('home', 'win32'), path.join('home', 'AppData', 'Roaming', 'cheating-daddy-config'));
    assert.equal(profileConfigDir('home', 'linux'), path.join('home', '.config', 'cheating-daddy-config'));
});
