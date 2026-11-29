const test = require('node:test');
const assert = require('node:assert/strict');

const { MAX_SCREEN_ANSWER_CHARS, createScreenMemory, withScreenContext } = require('../src/utils/screen-followup');

test('a screen answer is handed over once, trimmed and limited in length', () => {
    const memory = createScreenMemory();
    assert.equal(memory.take(), '');

    memory.remember('  the answer  ');
    assert.equal(memory.take(), 'the answer');
    assert.equal(memory.take(), '');

    memory.remember('x'.repeat(MAX_SCREEN_ANSWER_CHARS + 100));
    assert.equal(memory.take().length, MAX_SCREEN_ANSWER_CHARS);
});

test('a newer answer, a new session or an empty result leaves nothing to hand over', () => {
    const memory = createScreenMemory();
    memory.remember('old');
    memory.forget();
    assert.equal(memory.take(), '');

    memory.remember('old');
    memory.remember(undefined);
    assert.equal(memory.take(), '');
});

test('the message for Gemini Live carries the screen answer only when there is one', () => {
    assert.equal(withScreenContext('Shorter', ''), 'Shorter');
    const message = withScreenContext('Shorter', 'It is 42.');
    assert.ok(message.includes('It is 42.'));
    assert.ok(message.endsWith('My message: Shorter'));
});
