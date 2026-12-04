const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

const { stereoToMono, createPcmReader, startPcmProcess } = require('../src/utils/pcm-process');

function pcm(...samples) {
    const buffer = Buffer.alloc(samples.length * 2);
    samples.forEach((sample, i) => buffer.writeInt16LE(sample, i * 2));
    return buffer;
}

const samplesOf = buffer => Array.from({ length: buffer.length / 2 }, (_, i) => buffer.readInt16LE(i * 2));

function fakeChild() {
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.signals = [];
    child.kill = signal => child.signals.push(signal);
    return child;
}

// 4 samples per second and 0.5 s chunks give 2 samples per channel in a chunk
const SMALL = { sampleRate: 4, chunkSeconds: 0.5 };

test('stereoToMono keeps the left channel and ignores an unfinished frame', () => {
    assert.deepEqual(samplesOf(stereoToMono(pcm(1, -1, 2, -2))), [1, 2]);
    assert.deepEqual(samplesOf(stereoToMono(Buffer.concat([pcm(7, 8), Buffer.from([1, 2])]))), [7]);
});

test('createPcmReader emits whole mono chunks however the bytes are split', () => {
    const chunks = [];
    const reader = createPcmReader({ ...SMALL, channels: 2, onChunk: chunk => chunks.push(samplesOf(chunk)) });
    const bytes = pcm(1, 10, 2, 20, 3, 30, 4, 40, 5, 50);

    reader.push(bytes.subarray(0, 3));
    assert.deepEqual(chunks, []);
    reader.push(bytes.subarray(3, 13));
    reader.push(bytes.subarray(13));

    assert.deepEqual(chunks, [
        [1, 2],
        [3, 4],
    ]);
});

test('createPcmReader passes mono sound through and rejects other channel counts', () => {
    const chunks = [];
    createPcmReader({ ...SMALL, channels: 1, onChunk: chunk => chunks.push(samplesOf(chunk)) }).push(pcm(5, 6, 7));
    assert.deepEqual(chunks, [[5, 6]]);
    assert.throws(() => createPcmReader({ channels: 6, onChunk: () => {} }), /Unsupported channel count/);
});

test('startPcmProcess reads the recorder output and stops it without reporting an exit', () => {
    const child = fakeChild();
    const calls = [];
    const chunks = [];
    const exits = [];
    const recorder = startPcmProcess({
        ...SMALL,
        channels: 1,
        command: 'recorder',
        args: ['--raw'],
        onChunk: chunk => chunks.push(samplesOf(chunk)),
        onExit: result => exits.push(result),
        spawnFn: (command, args) => {
            calls.push([command, args]);
            return child;
        },
    });

    child.stdout.emit('data', pcm(1, 2));
    recorder.stop();
    recorder.stop();
    child.stdout.emit('data', pcm(3, 4));
    child.emit('close', null);

    assert.deepEqual(calls, [['recorder', ['--raw']]]);
    assert.deepEqual(chunks, [[1, 2]]);
    assert.deepEqual(child.signals, ['SIGTERM']);
    assert.deepEqual(exits, []);
});

test('startPcmProcess reports a recorder that fails or ends by itself, once', () => {
    const exits = [];
    const failed = fakeChild();
    startPcmProcess({ command: 'missing', onChunk: () => {}, onExit: result => exits.push(result), spawnFn: () => failed });
    const error = new Error('spawn missing ENOENT');
    failed.emit('error', error);
    failed.emit('close', -2);

    const ended = fakeChild();
    startPcmProcess({ command: 'recorder', onChunk: () => {}, onExit: result => exits.push(result), spawnFn: () => ended });
    ended.emit('close', 1);

    assert.deepEqual(exits, [
        { code: null, error },
        { code: 1, error: null },
    ]);
});
