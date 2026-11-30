const test = require('node:test');
const assert = require('node:assert/strict');

const { createSpeechQueue } = require('../src/utils/speech-queue');
const { createIdleTimeout } = require('../src/utils/idle-timeout');
const { streamGeminiAnswer, describeGeminiError } = require('../src/utils/gemini-models');
const { WhisperSttEngine } = require('../src/utils/whisper-stt');
const { capturesSystemAudio } = require('../src/utils/capture-utils');

const tick = () => new Promise(resolve => setImmediate(resolve));

/** An answer function that finishes only when told to. */
function slowAnswers() {
    const asked = [];
    const finish = [];
    const answer = text => {
        asked.push(text);
        return new Promise((resolve, reject) => finish.push({ resolve, reject }));
    };
    return { asked, finish, answer };
}

test('phrases said during an answer go to the model together afterwards', async () => {
    const { asked, finish, answer } = slowAnswers();
    const queue = createSpeechQueue(answer);
    const results = ['one', 'two', 'three', 'four'].map(text => queue.push(text));
    await tick();
    assert.deepEqual(asked, ['one']);

    finish[0].resolve();
    await tick();
    assert.deepEqual(asked, ['one', 'two\nthree\nfour']);
    finish[1].resolve();
    await Promise.all(results);

    // The queue is free again
    const later = queue.push('five');
    await tick();
    assert.equal(asked.at(-1), 'five');
    finish[2].reject(new Error('model failed'));
    await assert.rejects(later, /model failed/);
    queue.push('six');
    await tick();
    assert.equal(asked.at(-1), 'six');
});

test('a long wait keeps the newest phrases, and closing the session drops what waits', async () => {
    const { asked, finish, answer } = slowAnswers();
    const queue = createSpeechQueue(answer, { maxWaiting: 2 });
    queue.push('first');
    const waiting = ['a', 'b', 'c'].map(text => queue.push(text));
    await tick();
    finish[0].resolve();
    await tick();
    assert.equal(asked.at(-1), 'b\nc');

    const dropped = queue.push('never asked');
    queue.clear();
    await dropped;
    // A new session does not wait for the answer of the old one
    queue.push('new session');
    await tick();
    assert.equal(asked.at(-1), 'new session');
    finish[1].resolve();
    await Promise.all(waiting);
    await tick();
    assert.equal(asked.length, 3);
});

test('speech keeps being recognised while an answer is generated', async () => {
    const engine = new WhisperSttEngine();
    let count = 0;
    const delivered = [];
    engine.isActive = true;
    engine._transcribeAudioDetailed = async () => ({ text: `question ${++count}`, raw: {}, meta: {} });
    engine.onTranscription = text => {
        delivered.push(text);
        return new Promise(() => {});
    };
    for (let i = 0; i < 5; i++) {
        engine._enqueueSegment(Buffer.alloc(32000), 'interviewer');
        await tick();
        await tick();
    }
    assert.equal(delivered.length, 5);
    assert.equal(engine.pendingSegments, 0);
});

test('a silent request times out, and one that keeps answering does not', async () => {
    const silent = createIdleTimeout('no answer', 20);
    await assert.rejects(silent.guard(new Promise(() => {})), { message: 'no answer', timedOut: true });
    assert.equal(silent.signal.aborted, true);

    const alive = createIdleTimeout('no answer', 60);
    for (let i = 0; i < 4; i++) {
        await alive.guard(new Promise(resolve => setTimeout(resolve, 25)));
        alive.feed();
    }
    alive.stop();
    assert.equal(alive.signal.aborted, false);
});

test('a Gemini model that stays silent is left for a backup model', async () => {
    const asked = [];
    const signals = [];
    const answer = await streamGeminiAnswer({
        selected: 'slow',
        backups: ['spare'],
        timeoutMs: 20,
        onText: () => {},
        generate: async (model, signal) => {
            asked.push(model);
            signals.push(signal);
            if (model === 'slow') return new Promise(() => {});
            return (async function* () {
                yield { text: 'hello' };
            })();
        },
    });
    assert.deepEqual(asked, ['slow', 'spare']);
    assert.deepEqual(answer, { text: 'hello', model: 'spare' });
    assert.equal(signals[0].aborted, true, 'the silent request is cancelled');

    const stalls = streamGeminiAnswer({
        selected: 'slow',
        backups: [],
        timeoutMs: 20,
        onText: () => {},
        generate: async () =>
            (async function* () {
                yield { text: 'half' };
                await new Promise(() => {});
            })(),
    });
    const error = await stalls.catch(failure => failure);
    assert.match(describeGeminiError(error, 'slow'), /did not answer in time/);
});

test('system audio is captured only when the audio input includes it', () => {
    assert.equal(capturesSystemAudio('speaker_only'), true);
    assert.equal(capturesSystemAudio('both'), true);
    assert.equal(capturesSystemAudio('mic_only'), false);
});
