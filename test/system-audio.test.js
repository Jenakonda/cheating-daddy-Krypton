const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

const { SAMPLE_RATE, chunkLevel, createSystemAudioRecorder } = require('../src/utils/system-audio');

// 0.1 s of 16-bit mono sound
const CHUNK_BYTES = (SAMPLE_RATE / 10) * 2;

function setup() {
    const heard = [];
    const failures = [];
    const started = [];
    const recorder = createSystemAudioRecorder({
        onChunk: (pcm, level) => heard.push({ bytes: pcm.length, level }),
        onFailure: message => failures.push(message),
        spawnFn: (command, args) => {
            const child = new EventEmitter();
            child.stdout = new EventEmitter();
            child.stderr = new EventEmitter();
            child.killed = false;
            child.kill = () => (child.killed = true);
            started.push({ command, args, child });
            return child;
        },
    });
    return { recorder, heard, failures, started };
}

test('the default output is recorded with parec as 24 kHz mono and handed over in 0.1 s chunks', () => {
    const { recorder, heard, started } = setup();
    recorder.start();

    assert.equal(started[0].command, 'parec');
    for (const argument of ['--device=@DEFAULT_MONITOR@', '--format=s16le', '--rate=24000', '--channels=1']) {
        assert.ok(started[0].args.includes(argument), argument);
    }

    started[0].child.stdout.emit('data', Buffer.alloc(CHUNK_BYTES + 100));
    assert.deepEqual(heard, [{ bytes: CHUNK_BYTES, level: 0 }]);
});

test('chunkLevel is 0 for silence and grows with the loudness', () => {
    const tone = amplitude => {
        const chunk = Buffer.alloc(200);
        for (let i = 0; i < 100; i++) chunk.writeInt16LE(i % 2 ? amplitude : -amplitude, i * 2);
        return chunk;
    };

    assert.equal(chunkLevel(Buffer.alloc(200)), 0);
    assert.ok(chunkLevel(tone(500)) > 0);
    assert.ok(chunkLevel(tone(2000)) > chunkLevel(tone(500)));
    assert.equal(chunkLevel(tone(32000)), 1);
});

test('stopping ends the recorder quietly, and starting again leaves only one running', () => {
    const { recorder, failures, started } = setup();
    recorder.start();
    recorder.start();
    assert.deepEqual(
        started.map(entry => entry.child.killed),
        [true, false]
    );

    recorder.stop();
    recorder.stop();
    started.forEach(entry => entry.child.emit('close', null));

    assert.equal(started[1].child.killed, true);
    assert.deepEqual(failures, []);
});

test('a missing or failing recorder is explained', () => {
    const { recorder, failures, started } = setup();

    recorder.start();
    started[0].child.emit('error', Object.assign(new Error('spawn parec ENOENT'), { code: 'ENOENT' }));
    recorder.start();
    started[1].child.emit('error', Object.assign(new Error('permission denied'), { code: 'EACCES' }));
    recorder.start();
    started[2].child.emit('close', 1);

    assert.match(failures[0], /Install the pulseaudio-utils package/);
    assert.match(failures[1], /permission denied/);
    assert.match(failures[2], /exited with code 1/);
});
