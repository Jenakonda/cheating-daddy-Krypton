// Runs the real capture code in the app with generated sound and picture instead of the computer's devices.
const test = require('node:test');
const assert = require('node:assert/strict');

const { startApp, waitFor, sleep } = require('./harness');

const SEED = { 'config.json': { configVersion: 1, onboarded: true, layout: 'normal' } };

// Replaces the media devices and records what the capture code asks for and sends
const FAKE_DEVICES = `(() => {
    const { ipcRenderer } = require('electron');
    const log = { display: [], mic: 0, sent: {}, images: [], tracks: [], failSystemAudio: false, failMic: false };
    window.__capture = log;

    const invoke = ipcRenderer.invoke.bind(ipcRenderer);
    ipcRenderer.invoke = (channel, ...args) => {
        if (channel === 'send-audio-content' || channel === 'send-mic-audio-content') {
            log.sent[channel] = (log.sent[channel] || 0) + 1;
            return Promise.resolve({ success: true });
        }
        if (channel === 'send-image-content') {
            log.images.push(args[0]);
            return Promise.resolve({ success: true, model: 'fake' });
        }
        return invoke(channel, ...args);
    };

    const audioTrack = () => {
        const context = new AudioContext();
        const tone = context.createOscillator();
        const output = context.createMediaStreamDestination();
        tone.connect(output);
        tone.start();
        return output.stream.getAudioTracks()[0];
    };
    const videoTrack = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 1600;
        canvas.height = 900;
        const paint = canvas.getContext('2d');
        setInterval(() => {
            paint.fillStyle = 'hsl(' + (Date.now() % 360) + ', 80%, 50%)';
            paint.fillRect(0, 0, 1600, 900);
        }, 50);
        return canvas.captureStream(20).getVideoTracks()[0];
    };
    const stream = tracks => {
        log.tracks.push(...tracks);
        return new MediaStream(tracks);
    };

    navigator.mediaDevices.getDisplayMedia = async constraints => {
        log.display.push(Boolean(constraints.audio));
        if (constraints.audio && log.failSystemAudio) throw new Error('no system audio');
        return stream(constraints.audio ? [videoTrack(), audioTrack()] : [videoTrack()]);
    };
    navigator.mediaDevices.getUserMedia = async () => {
        log.mic += 1;
        if (log.failMic) throw new Error('no microphone');
        return stream([audioTrack()]);
    };
})()`;

async function openApp() {
    const app = await startApp({ seed: SEED });
    await waitFor(() => app.evaluate('!!(window.cheatingDaddy && window.cheatingDaddy.startCapture)'), { label: 'the renderer API' });
    await app.evaluate(FAKE_DEVICES);
    return app;
}

async function capture(app, audioMode) {
    await app.evaluate(
        `Object.assign(window.__capture, { display: [], mic: 0, sent: {}, images: [], tracks: [] }) && cheatingDaddy.storage.updatePreference('audioMode', '${audioMode}')`
    );
    await app.evaluate(`cheatingDaddy.startCapture('5', 'medium')`);
}

const state = app =>
    app.evaluate(
        `({ display: __capture.display, mic: __capture.mic, system: __capture.sent['send-audio-content'] || 0, voice: __capture.sent['send-mic-audio-content'] || 0 })`
    );

async function stopAndCheck(app) {
    await app.evaluate('cheatingDaddy.stopCapture()');
    const before = await state(app);
    await sleep(600);
    const after = await state(app);
    assert.deepEqual([after.system, after.voice], [before.system, before.voice], 'sound is still sent after stopping');
    assert.equal(await app.evaluate(`__capture.tracks.filter(track => track.readyState !== 'ended').length`), 0, 'a device stays open');
}

test('each audio mode sends the sound it should, and stopping releases the devices', { timeout: 120000 }, async () => {
    const app = await openApp();
    try {
        const expected = {
            speaker_only: { display: [true], mic: 0, system: true, voice: false },
            both: { display: [true], mic: 1, system: true, voice: true },
            mic_only: { display: [false], mic: 1, system: false, voice: true },
        };
        for (const [mode, want] of Object.entries(expected)) {
            await capture(app, mode);
            await waitFor(
                async () => {
                    const now = await state(app);
                    return (!want.system || now.system > 1) && (!want.voice || now.voice > 1);
                },
                { label: `${mode} sound`, timeoutMs: 20000 }
            );
            const got = await state(app);
            assert.deepEqual({ display: got.display, mic: got.mic, system: got.system > 0, voice: got.voice > 0 }, want, `audio mode ${mode}`);
            await stopAndCheck(app);
        }
        assert.deepEqual(app.consoleErrors, []);
    } finally {
        await app.stop();
    }
});

test('a screenshot is scaled down and sent, also in the next session', { timeout: 120000 }, async () => {
    const app = await openApp();
    try {
        for (let session = 1; session <= 2; session += 1) {
            await capture(app, 'speaker_only');
            await app.evaluate('captureManualScreenshot()');
            await waitFor(() => app.evaluate('__capture.images.length === 1'), { label: `screenshot ${session}`, timeoutMs: 20000 });
            const size = await app.evaluate(`(async () => {
                const picture = new Image();
                picture.src = 'data:image/jpeg;base64,' + __capture.images[0].data;
                await picture.decode();
                return [picture.width, picture.height];
            })()`);
            assert.deepEqual(size, [1280, 720]);
            assert.ok((await app.evaluate('__capture.images[0].prompt')).length > 20);
            await stopAndCheck(app);
        }
    } finally {
        await app.stop();
    }
});

test('a missing microphone or system sound is handled as before', { timeout: 120000 }, async () => {
    const app = await openApp();
    try {
        await app.evaluate('__capture.failMic = true');
        await capture(app, 'both');
        await waitFor(async () => (await state(app)).system > 1, { label: 'system sound without a microphone', timeoutMs: 20000 });
        assert.equal((await state(app)).voice, 0);
        await stopAndCheck(app);

        await app.evaluate('__capture.failMic = false; __capture.failSystemAudio = true');
        await capture(app, 'both');
        const got = await state(app);
        if (process.platform === 'win32') {
            // Windows always has the loopback device, so a failure is an error and nothing is captured
            assert.deepEqual([got.display, got.mic], [[true], 0]);
        } else {
            // Elsewhere the session goes on with the screen and the microphone
            assert.deepEqual([got.display, got.mic], [[true, false], 1]);
        }
        await stopAndCheck(app);
    } finally {
        await app.stop();
    }
});
