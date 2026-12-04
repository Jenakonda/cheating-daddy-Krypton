const test = require('node:test');
const assert = require('node:assert/strict');

const { eventToAccelerator, findDuplicateKeybinds, getDefaultKeybinds, keyEventMatchesAccelerator } = require('../src/utils/keybinds');

test('getDefaultKeybinds uses Ctrl shortcuts', () => {
    const defaults = getDefaultKeybinds();
    assert.equal(defaults.nextStep, 'Ctrl+Enter');
    assert.equal(defaults.toggleMute, 'Ctrl+Shift+M');
});

test('the Windows / Super key is recorded under the name Electron knows on Windows and Linux', () => {
    const event = { code: 'KeyK', key: 'k', metaKey: true };
    assert.deepEqual(eventToAccelerator(event), { status: 'ok', accelerator: 'Super+K' });
    assert.equal(keyEventMatchesAccelerator(event, 'Super+K'), true);
});

test('eventToAccelerator supports Enter, NumpadEnter, function keys, nav keys, and Ukrainian layout', () => {
    assert.deepEqual(eventToAccelerator({ code: 'Enter', key: 'Enter', ctrlKey: true }), {
        status: 'ok',
        accelerator: 'Ctrl+Enter',
    });
    assert.deepEqual(eventToAccelerator({ code: 'NumpadEnter', key: 'Enter', altKey: true }), {
        status: 'ok',
        accelerator: 'Alt+Enter',
    });
    assert.deepEqual(eventToAccelerator({ code: 'KeyM', key: 'ь', ctrlKey: true, shiftKey: true }), {
        status: 'ok',
        accelerator: 'Ctrl+Shift+M',
    });
    assert.deepEqual(eventToAccelerator({ code: 'BracketLeft', key: 'х', ctrlKey: true }), {
        status: 'ok',
        accelerator: 'Ctrl+[',
    });
    assert.deepEqual(eventToAccelerator({ code: 'Semicolon', key: 'ж', ctrlKey: true }), {
        status: 'ok',
        accelerator: 'Ctrl+;',
    });
    assert.deepEqual(eventToAccelerator({ code: 'Equal', key: '+', ctrlKey: true }), {
        status: 'ok',
        accelerator: 'Ctrl+=',
    });
    assert.deepEqual(eventToAccelerator({ code: 'F9', key: 'F9', ctrlKey: true }), {
        status: 'ok',
        accelerator: 'Ctrl+F9',
    });
    assert.deepEqual(eventToAccelerator({ code: 'PageUp', key: 'PageUp' }), {
        status: 'ok',
        accelerator: 'PageUp',
    });
    assert.deepEqual(eventToAccelerator({ code: 'PageDown', key: 'PageDown' }), {
        status: 'ok',
        accelerator: 'PageDown',
    });
    assert.deepEqual(eventToAccelerator({ code: 'Tab', key: 'Tab', altKey: true }), {
        status: 'ok',
        accelerator: 'Alt+Tab',
    });
    assert.deepEqual(eventToAccelerator({ code: 'Backspace', key: 'Backspace', ctrlKey: true }), {
        status: 'ok',
        accelerator: 'Ctrl+Backspace',
    });
    assert.deepEqual(eventToAccelerator({ code: 'Delete', key: 'Delete', shiftKey: true }), {
        status: 'ok',
        accelerator: 'Shift+Delete',
    });
    assert.deepEqual(eventToAccelerator({ code: 'Home', key: 'Home' }), {
        status: 'ok',
        accelerator: 'Home',
    });
    assert.deepEqual(eventToAccelerator({ code: 'End', key: 'End' }), {
        status: 'ok',
        accelerator: 'End',
    });
    assert.deepEqual(eventToAccelerator({ code: 'Space', key: ' ', ctrlKey: true }), {
        status: 'ok',
        accelerator: 'Ctrl+Space',
    });
});

test('eventToAccelerator cancels on Escape and ignores standalone modifier or dead keys', () => {
    assert.deepEqual(eventToAccelerator({ code: 'Escape', key: 'Escape' }), { status: 'cancel' });
    assert.deepEqual(eventToAccelerator({ code: 'ControlLeft', key: 'Control', ctrlKey: true }), { status: 'ignore' });
    assert.deepEqual(eventToAccelerator({ code: 'ShiftLeft', key: 'Shift', shiftKey: true }), { status: 'ignore' });
    assert.deepEqual(eventToAccelerator({ code: 'AltRight', key: 'AltGraph', altKey: true }), { status: 'ignore' });
    assert.deepEqual(eventToAccelerator({ code: 'CapsLock', key: 'CapsLock' }), { status: 'ignore' });
    assert.deepEqual(eventToAccelerator({ code: '', key: 'Dead' }), { status: 'ignore' });
});

test('keyEventMatchesAccelerator matches across English and Ukrainian layouts', () => {
    assert.equal(keyEventMatchesAccelerator({ code: 'Enter', key: 'Enter', ctrlKey: true }, 'Ctrl+Enter'), true);
    assert.equal(keyEventMatchesAccelerator({ code: 'NumpadEnter', key: 'Enter', ctrlKey: true }, 'Ctrl+Return'), true);
    assert.equal(keyEventMatchesAccelerator({ code: 'KeyM', key: 'ь', ctrlKey: true, shiftKey: true }, 'ctrl+shift+m'), true);
    assert.equal(keyEventMatchesAccelerator({ code: 'Equal', key: '+', ctrlKey: true }, 'Ctrl+Plus'), true);
    assert.equal(keyEventMatchesAccelerator({ code: 'Enter', key: 'Enter', ctrlKey: true, shiftKey: true }, 'Ctrl+Enter'), false);
    assert.equal(keyEventMatchesAccelerator({ code: 'KeyM', key: 'm', ctrlKey: true }, ''), false);
});

test('findDuplicateKeybinds detects case-insensitive collisions', () => {
    const dups = findDuplicateKeybinds({
        nextStep: 'Ctrl+Enter',
        toggleMute: 'ctrl+enter',
        scrollUp: 'Ctrl+Shift+Up',
        scrollDown: '',
    });
    assert.deepEqual(dups, {
        nextStep: ['toggleMute'],
        toggleMute: ['nextStep'],
    });
    assert.deepEqual(findDuplicateKeybinds(getDefaultKeybinds()), {});
});
