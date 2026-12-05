const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-groq-'));
os.homedir = () => home;

const storage = require('../src/storage');
const { createKeyRing } = require('../src/utils/api-keys');
const { createGroqChat, stripThinkingTags, getGroqReasoningOptions } = require('../src/utils/groq');

storage.initializeStorage();
test.after(() => fs.rmSync(home, { recursive: true, force: true }));

function setUp() {
    const sent = [];
    const answers = [];
    const screenAnswers = [];
    let streams = 0;
    const chat = createGroqChat({
        keyRing: createKeyRing(),
        send: (...args) => sent.push(args),
        nextStreamId: prefix => `${prefix}-${++streams}`,
        onAnswer: (...args) => answers.push(args),
        onScreenAnswer: (...args) => screenAnswers.push(args),
    });
    return { chat, sent, answers, screenAnswers };
}

const reply = text => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`);

function fakeFetch(t, answer) {
    const requests = [];
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        requests.push(JSON.parse(options.body));
        return answer(requests.length);
    });
    return requests;
}

test('thinking is cut out of an answer, also while it is still arriving', () => {
    assert.equal(stripThinkingTags('<thi'), '');
    assert.equal(stripThinkingTags('<think>working'), '');
    assert.equal(stripThinkingTags('<think>done</think>\n42'), '42');
    assert.equal(stripThinkingTags('plain <b>text</b>'), 'plain <b>text</b>');
});

test('each model family gets its own reasoning options', () => {
    assert.deepEqual(getGroqReasoningOptions('qwen/qwen3-32b', true), { reasoning_format: 'hidden', reasoning_effort: 'none' });
    assert.deepEqual(getGroqReasoningOptions('qwen/qwen3-32b', false), { reasoning_format: 'hidden' });
    assert.deepEqual(getGroqReasoningOptions('openai/gpt-oss-120b', true), { include_reasoning: false });
    assert.deepEqual(getGroqReasoningOptions('llama-4', true), {});
});

test('a screen analysis is streamed to the window and handed over', async t => {
    storage.setGroqApiKey('groq-key');
    const requests = fakeFetch(t, () => reply('a diagram'));
    const { chat, sent, screenAnswers, answers } = setUp();
    chat.useSetup('You are brief.', null);

    const result = await chat.askAboutImage(Buffer.from('picture').toString('base64'), 'what is this');
    const { model } = result;
    assert.deepEqual(result, { success: true, text: 'a diagram', model });
    assert.equal(model, storage.getConfig().groqImageModel);
    assert.deepEqual(screenAnswers, [['what is this', 'a diagram', model]]);
    assert.deepEqual(answers, []);
    assert.deepEqual(sent, [['new-response', 'a diagram', 'groq-image-1']]);
    assert.equal(requests[0].messages[0].content, 'You are brief.');
});

test('a refused or empty screen analysis is an error, not an answer', async t => {
    storage.setGroqApiKey('groq-key');
    fakeFetch(t, count => (count === 1 ? new Response('no', { status: 500 }) : reply('<think>only thoughts</think>')));
    const { chat, screenAnswers } = setUp();

    assert.deepEqual(await chat.askAboutImage('aGk=', 'one'), { success: false, error: 'Groq error: 500' });
    const empty = await chat.askAboutImage('aGk=', 'two');
    assert.equal(empty.success, false);
    assert.match(empty.error, /completion-token limit/);
    assert.deepEqual(screenAnswers, []);
});

test('the history lasts for the conversation, with the screen answer in it', async t => {
    storage.setGroqApiKey('groq-key');
    const requests = fakeFetch(t, count => reply(`answer ${count}`));
    const { chat, answers } = setUp();
    const settle = async count => {
        for (let i = 0; i < 100 && answers.length < count; i++) await new Promise(resolve => setTimeout(resolve, 5));
    };
    const asked = index => requests[index].messages.slice(1).map(message => message.content);

    chat.ask('first', 'seen on screen');
    await settle(1);
    assert.deepEqual(asked(0), ['Analyze the screenshot I sent.', 'seen on screen', 'first']);

    chat.ask('second');
    await settle(2);
    assert.deepEqual(asked(1).slice(-3), ['first', 'answer 1', 'second']);

    chat.startSession();
    chat.ask('third');
    await settle(3);
    assert.deepEqual(asked(2), ['third']);
});

test('without a key nothing is asked', async t => {
    storage.setGroqApiKey('');
    const requests = fakeFetch(t, () => reply('never'));
    const { chat, answers } = setUp();
    assert.equal(chat.hasKey(), false);
    chat.ask('hello');
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.deepEqual([requests.length, answers.length], [0, 0]);
});
