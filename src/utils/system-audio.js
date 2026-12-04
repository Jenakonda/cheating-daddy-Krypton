// The computer's own sound on Linux. Electron can capture it on Windows only, so here `parec`
// records what the default output plays (PulseAudio, or PipeWire through its PulseAudio service).
// No Electron imports, so it can be tested in Node.
const { spawn } = require('child_process');
const { startPcmProcess } = require('./pcm-process');
const { calculateAudioLevel } = require('./capture-utils');

const SAMPLE_RATE = 24000;
const CHUNK_SECONDS = 0.1;
const RECORDER = 'parec';
const RECORDER_ARGS = ['--device=@DEFAULT_MONITOR@', '--format=s16le', `--rate=${SAMPLE_RATE}`, '--channels=1', '--latency-msec=100'];

/** The loudness of a chunk of 16-bit sound, from 0 to 1. */
function chunkLevel(chunk) {
    const samples = new Float32Array(Math.floor(chunk.length / 2));
    for (let i = 0; i < samples.length; i++) {
        samples[i] = chunk.readInt16LE(i * 2) / 32768;
    }
    return calculateAudioLevel(samples);
}

function describeFailure({ code, error }) {
    if (error?.code === 'ENOENT') {
        return `System sound needs the ${RECORDER} program. Install the pulseaudio-utils package.`;
    }
    if (error) {
        return `System sound cannot be captured: ${error.message}`;
    }
    return `System sound capture stopped: ${RECORDER} exited with code ${code}.`;
}

/** `onChunk(pcm, level)` receives the sound, `onFailure(message)` is told when the recorder cannot go on. */
function createSystemAudioRecorder({ onChunk, onFailure, spawnFn = spawn }) {
    let recorder = null;

    function stop() {
        recorder?.stop();
        recorder = null;
    }

    function start() {
        stop();
        recorder = startPcmProcess({
            command: RECORDER,
            args: RECORDER_ARGS,
            sampleRate: SAMPLE_RATE,
            chunkSeconds: CHUNK_SECONDS,
            onChunk: chunk => onChunk(chunk, chunkLevel(chunk)),
            onExit: result => {
                recorder = null;
                onFailure(describeFailure(result));
            },
            spawnFn,
        });
    }

    return { start, stop };
}

module.exports = { SAMPLE_RATE, RECORDER, RECORDER_ARGS, chunkLevel, createSystemAudioRecorder };
