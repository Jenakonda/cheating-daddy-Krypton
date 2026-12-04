// Downloads the real local AI programs with the smallest models and runs them.
// About 1.2 GB of downloads, so it is not part of `npm test`.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

// Everything is downloaded into a temporary home folder, not into the settings of whoever runs this
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-native-'));
os.homedir = () => home;

const runtime = require('../src/utils/native-ai-runtime');
const { WhisperSttEngine } = require('../src/utils/whisper-stt');

const LANGUAGE_MODEL = 'unsloth/Qwen3.5-0.8B-GGUF:Q4_K_M';
const MINUTE = 60 * 1000;

test.after(() => {
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
});

test('Whisper starts and answers a transcription request', { timeout: 10 * MINUTE }, async () => {
    const engine = new WhisperSttEngine({ enableWarmup: false });
    try {
        await engine.start({ whisperModel: 'tiny.en', language: 'en-US' });
        // One second of silence
        const result = await engine._transcribeAudioDetailed(Buffer.alloc(32000));
        assert.equal(typeof result.text, 'string');
    } finally {
        engine.stop();
    }
});

test('the Llama server loads a model with pictures and answers', { timeout: 15 * MINUTE }, async () => {
    const executablePath = await runtime.ensureNativeBinary('llama', undefined, undefined, { vulkan: false });
    const { modelPath, projectorPath } = await runtime.ensureLlamaModel(LANGUAGE_MODEL);
    const port = await runtime.getAvailablePort();
    const url = `http://127.0.0.1:${port}`;
    // The same arguments as in localai.js
    const server = runtime.startNativeServer({
        executablePath,
        arguments: ['--host', '127.0.0.1', '--port', String(port), '--alias', 'local', '-c', '8192', '-m', modelPath, '--mmproj', projectorPath],
        name: 'Llama',
    });

    try {
        await runtime.waitForServer(`${url}/health`, server, 5 * MINUTE);
        const response = await fetch(`${url}/v1/chat/completions`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ model: 'local', messages: [{ role: 'user', content: 'Say hello.' }], max_tokens: 8 }),
        });
        assert.equal(response.status, 200);
        const answer = await response.json();
        assert.ok(answer.choices[0].message);
    } finally {
        runtime.stopNativeServer(server);
    }
});

const noVulkanBuild = process.platform !== 'linux' && 'only Linux has a separate Vulkan build';

test('the Vulkan build of the Llama server can be installed and run', { timeout: 5 * MINUTE, skip: noVulkanBuild }, async () => {
    const executablePath = await runtime.ensureNativeBinary('llama', undefined, undefined, { vulkan: true });

    assert.match(executablePath, /vulkan/);
    execFileSync(executablePath, ['--version'], { env: runtime.nativeEnvironment(executablePath, process.env), stdio: 'pipe' });
});
