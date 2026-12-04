// Reads system audio from a recorder program that writes raw 16-bit little-endian PCM to its standard output.
// No Electron imports, so it can be tested in Node.
const { spawn } = require('child_process');

const BYTES_PER_SAMPLE = 2;

/** Keeps the left channel of interleaved 16-bit stereo. */
function stereoToMono(stereoBuffer) {
    const samples = Math.floor(stereoBuffer.length / (2 * BYTES_PER_SAMPLE));
    const monoBuffer = Buffer.alloc(samples * BYTES_PER_SAMPLE);

    for (let i = 0; i < samples; i++) {
        monoBuffer.writeInt16LE(stereoBuffer.readInt16LE(i * 2 * BYTES_PER_SAMPLE), i * BYTES_PER_SAMPLE);
    }

    return monoBuffer;
}

/** Turns a byte stream into mono chunks of equal duration. Bytes of an unfinished chunk wait for the next push. */
function createPcmReader({ sampleRate = 24000, channels = 2, chunkSeconds = 0.1, onChunk }) {
    if (channels !== 1 && channels !== 2) {
        throw new Error(`Unsupported channel count: ${channels}`);
    }

    const chunkBytes = Math.round(sampleRate * chunkSeconds) * channels * BYTES_PER_SAMPLE;
    let pending = Buffer.alloc(0);

    return {
        push(data) {
            pending = Buffer.concat([pending, data]);
            while (pending.length >= chunkBytes) {
                const chunk = pending.subarray(0, chunkBytes);
                pending = pending.subarray(chunkBytes);
                onChunk(channels === 2 ? stereoToMono(chunk) : Buffer.from(chunk));
            }
        },
    };
}

/**
 * Starts the recorder and passes its sound on in mono chunks.
 * `onExit` is called once when the recorder fails or ends by itself, not after `stop()`.
 */
function startPcmProcess({ command, args = [], sampleRate, channels, chunkSeconds, onChunk, onExit, spawnFn = spawn }) {
    const reader = createPcmReader({ sampleRate, channels, chunkSeconds, onChunk });
    const child = spawnFn(command, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let finished = false;

    const finish = result => {
        if (finished) return;
        finished = true;
        onExit?.(result);
    };

    child.stdout.on('data', data => {
        if (!finished) reader.push(data);
    });
    child.stderr.on('data', data => {
        console.error(`[${command}] ${data}`);
    });
    child.on('error', error => finish({ code: null, error }));
    child.on('close', code => finish({ code, error: null }));

    return {
        stop() {
            if (finished) return;
            finished = true;
            child.kill('SIGTERM');
        },
    };
}

module.exports = { stereoToMono, createPcmReader, startPcmProcess };
