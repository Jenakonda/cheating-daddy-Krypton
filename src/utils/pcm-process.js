// Reads system audio from a recorder program that writes raw 16-bit little-endian PCM to its standard output.
// No Electron imports, so it can be tested in Node.
const { spawn } = require('child_process');

const BYTES_PER_SAMPLE = 2;

/** Turns a mono byte stream into chunks of equal duration. Bytes of an unfinished chunk wait for the next push. */
function createPcmReader({ sampleRate = 24000, chunkSeconds = 0.1, onChunk }) {
    const chunkBytes = Math.round(sampleRate * chunkSeconds) * BYTES_PER_SAMPLE;
    let pending = Buffer.alloc(0);

    return {
        push(data) {
            pending = Buffer.concat([pending, data]);
            while (pending.length >= chunkBytes) {
                const chunk = pending.subarray(0, chunkBytes);
                pending = pending.subarray(chunkBytes);
                onChunk(Buffer.from(chunk));
            }
        },
    };
}

/**
 * Starts the recorder and passes its sound on in chunks.
 * `onExit` is called once when the recorder fails or ends by itself, not after `stop()`.
 */
function startPcmProcess({ command, args = [], sampleRate, chunkSeconds, onChunk, onExit, spawnFn = spawn }) {
    const reader = createPcmReader({ sampleRate, chunkSeconds, onChunk });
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

module.exports = { createPcmReader, startPcmProcess };
