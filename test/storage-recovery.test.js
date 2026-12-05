const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-storage-'));
os.homedir = () => home;
const storage = require('../src/storage');

const configDir = () => storage.getConfigDir();
const file = name => path.join(configDir(), name);
const damagedCopies = name => fs.readdirSync(configDir()).filter(entry => entry.startsWith(`${name}.damaged-`));

/** A profile with something of the user's in every place. */
function usedProfile() {
    fs.rmSync(configDir(), { recursive: true, force: true });
    storage.initializeStorage();
    storage.setApiKey('sample-key');
    storage.updateConfig('onboarded', true);
    storage.updatePreference('customPrompt', 'my notes');
    storage.saveSession('1000', { conversationHistory: [{ transcription: 'q', ai_response: 'a' }] });
    fs.mkdirSync(storage.getDefaultContextDir(), { recursive: true });
    fs.writeFileSync(path.join(storage.getDefaultContextDir(), 'lecture.txt'), 'user file');
    fs.mkdirSync(file('models'), { recursive: true });
    fs.writeFileSync(path.join(file('models'), 'model.bin'), 'weights');
}

function assertUserDataKept() {
    assert.equal(fs.readFileSync(path.join(storage.getDefaultContextDir(), 'lecture.txt'), 'utf8'), 'user file');
    assert.equal(storage.getAllSessions().length, 1);
    assert.ok(fs.existsSync(path.join(file('models'), 'model.bin')));
}

test.after(() => fs.rmSync(home, { recursive: true, force: true }));

test('a fresh profile gets the defaults and starts with the introduction', () => {
    fs.rmSync(configDir(), { recursive: true, force: true });
    storage.initializeStorage();
    assert.equal(storage.getConfig().onboarded, false);
    for (const name of ['config.json', 'preferences.json', 'credentials.json', 'history']) {
        assert.ok(fs.existsSync(file(name)), name);
    }
});

for (const [label, content] of [
    ['cut off', '{ "configVersion": 1, "onb'],
    ['empty', ''],
    ['not an object', 'null'],
]) {
    test(`a config.json that is ${label} is set aside and nothing else is lost`, () => {
        usedProfile();
        fs.writeFileSync(file('config.json'), content);
        storage.initializeStorage();

        assertUserDataKept();
        assert.equal(storage.getApiKey(), 'sample-key');
        assert.equal(storage.getPreferences().customPrompt, 'my notes');
        assert.equal(storage.getConfig().onboarded, true, 'a returning user is not introduced again');
        assert.equal(damagedCopies('config.json').length, 1);
        assert.equal(fs.readFileSync(file(damagedCopies('config.json')[0]), 'utf8'), content);
    });
}

test('damaged preferences and keys are kept aside instead of being overwritten', () => {
    usedProfile();
    fs.writeFileSync(file('preferences.json'), '{ broken');
    fs.writeFileSync(file('credentials.json'), '{ broken too');
    storage.initializeStorage();

    assertUserDataKept();
    assert.equal(damagedCopies('preferences.json').length, 1);
    assert.equal(damagedCopies('credentials.json').length, 1);
    assert.equal(storage.getPreferences().customPrompt, '');
    assert.equal(storage.getApiKey(), '');
});

test('a config.json from another version or a missing one removes nothing', () => {
    usedProfile();
    fs.writeFileSync(file('config.json'), JSON.stringify({ layout: 'compact' }));
    storage.initializeStorage();
    assertUserDataKept();
    assert.equal(storage.getConfig().layout, 'compact');
    assert.equal(storage.getConfig().configVersion, 1);

    fs.rmSync(file('config.json'));
    storage.initializeStorage();
    assertUserDataKept();
    assert.equal(storage.getConfig().onboarded, true);
});

test('files are replaced whole, and "Delete all data" still removes everything', () => {
    usedProfile();
    assert.ok(!fs.readdirSync(configDir()).some(name => name.endsWith('.tmp')));

    storage.clearAllData();
    assert.equal(storage.getApiKey(), '');
    assert.equal(storage.getAllSessions().length, 0);
    assert.ok(!fs.existsSync(storage.getDefaultContextDir()));
});

/** Runs the action while the file cannot be opened, as when an antivirus holds it. */
function whileLocked(name, action) {
    const read = fs.readFileSync;
    fs.readFileSync = (target, ...rest) => {
        if (target === file(name)) throw Object.assign(new Error('resource busy'), { code: 'EBUSY' });
        return read(target, ...rest);
    };
    try {
        action();
    } finally {
        fs.readFileSync = read;
    }
}

test('a settings file that cannot be read is not replaced with defaults', () => {
    usedProfile();
    whileLocked('credentials.json', () => assert.equal(storage.setGroqApiKey('other-key'), false));
    whileLocked('preferences.json', () => assert.equal(storage.updatePreference('audioMode', 'both'), false));
    whileLocked('config.json', () => assert.equal(storage.updateConfig('layout', 'compact'), false));
    whileLocked(path.join('history', '1000.json'), () => assert.equal(storage.saveSession('1000', { profile: 'sales' }), false));

    assert.equal(storage.getApiKey(), 'sample-key');
    assert.equal(storage.getPreferences().customPrompt, 'my notes');
    assert.equal(storage.getConfig().onboarded, true);
    assert.equal(storage.getSession('1000').conversationHistory.length, 1);

    // Starting the app while a file is held neither renames nor overwrites it
    whileLocked('config.json', () => storage.initializeStorage());
    assert.equal(damagedCopies('config.json').length, 0);
    assert.equal(storage.getConfig().onboarded, true);
});

test('a session id cannot lead out of the history folder', () => {
    usedProfile();
    for (const id of ['../preferences', '..\\credentials', '', undefined, '10a']) {
        assert.equal(storage.getSession(id), null);
        assert.equal(storage.deleteSession(id), false);
        assert.equal(storage.saveSession(id, { profile: 'sales' }), false);
    }
    assert.equal(storage.getPreferences().customPrompt, 'my notes');
    assert.equal(storage.getApiKey(), 'sample-key');
    assert.equal(storage.deleteSession('1000'), true);
});

test('only known settings and shortcuts are saved', () => {
    usedProfile();
    for (const [key, value] of [
        ['unknown', 'x'],
        ['__proto__', {}],
        ['configVersion', 9],
        ['layout', 5],
        ['groqModel', 'x'.repeat(201)],
    ]) {
        assert.equal(storage.updateConfig(key, value), false, key);
    }
    storage.setConfig({ layout: 'compact', unknown: 'x' });
    assert.equal(storage.getConfig().layout, 'compact');
    assert.ok(!('unknown' in storage.getConfig()));

    storage.setKeybinds({ nextStep: 'Ctrl+K', toggleMute: '', moveUp: 7, unknown: 'Ctrl+J' });
    assert.deepEqual(storage.getKeybinds(), { nextStep: 'Ctrl+K', toggleMute: '' });
    storage.setKeybinds(null);
    assert.equal(storage.getKeybinds(), null);
});
