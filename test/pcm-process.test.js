const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

const { createPcmReader, startPcmProcess } = require('../src/utils/pcm-process');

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

// 4 samples per second and 0.5 s chunks give 2 samples in a chunk
const SMALL = { sampleRate: 4, chunkSeconds: 0.5 };

test('createPcmReader emits whole chunks however the bytes are split', () => {
    const chunks = [];
    const reader = createPcmReader({ ...SMALL, onChunk: chunk => chunks.push(samplesOf(chunk)) });
    const bytes = pcm(1, 2, 3, 4, 5);

    reader.push(bytes.subarray(0, 3));
    assert.deepEqual(chunks, []);
    reader.push(bytes.subarray(3, 7));
    reader.push(bytes.subarray(7));

    assert.deepEqual(chunks, [
        [1, 2],
        [3, 4],
    ]);
});

test('startPcmProcess reads the recorder output and stops it without reporting an exit', () => {
    const child = fakeChild();
    const calls = [];
    const chunks = [];
    const exits = [];
    const recorder = startPcmProcess({
        ...SMALL,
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
