const test = require('node:test');
const assert = require('node:assert/strict');

const { getPlatformTraits } = require('../src/utils/platform');

test('Windows keeps the overlay on top and treats missing system sound as an error', () => {
    assert.deepEqual(getPlatformTraits('win32'), {
        alwaysOnTopAlways: true,
        hideFromTaskbar: true,
        continueWithoutSystemAudio: false,
        commandLocator: 'where.exe',
    });
});

test('Linux raises the overlay only during a session and can run without system sound', () => {
    assert.deepEqual(getPlatformTraits('linux'), {
        alwaysOnTopAlways: false,
        hideFromTaskbar: false,
        continueWithoutSystemAudio: true,
        commandLocator: 'which',
    });
});
