const test = require('node:test');
const assert = require('node:assert/strict');

const { getPlatformTraits } = require('../src/utils/platform');

test('Windows keeps the overlay on top and captures system sound itself', () => {
    assert.deepEqual(getPlatformTraits('win32'), {
        alwaysOnTopAlways: true,
        hideFromTaskbar: true,
        hideByMinimizing: false,
        systemAudioFromRecorder: false,
        commandLocator: 'where.exe',
    });
});

test('Linux raises the overlay only during a session and records system sound with a program', () => {
    assert.deepEqual(getPlatformTraits('linux'), {
        alwaysOnTopAlways: false,
        hideFromTaskbar: false,
        hideByMinimizing: true,
        systemAudioFromRecorder: true,
        commandLocator: 'which',
    });
});
