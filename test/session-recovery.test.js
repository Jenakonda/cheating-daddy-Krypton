// A restarted CLI process gets the conversation again, and the local model answers one request at a time.
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-recovery-'));
os.homedir = () => home;

const sent = [];
let onSpeech = null;
const nativeFile = path.join(home, 'native.bin');
fs.writeFileSync(nativeFile, 'x');

const originalLoad = Module._load;
Module._load = function (request, ...rest) {
    if (request === './gemini') {
        return {
            sendToRenderer: (...args) => sent.push(args),
            initializeNewSession: () => {},
            saveConversationTurn: () => {},
        };
    }
    if (request === './native-ai-runtime') {
        return {
            ensureNativeBinary: async () => nativeFile,
            ensureLlamaModel: async () => ({ modelPath: nativeFile, projectorPath: nativeFile }),
            getAvailablePort: async () => 1,
            getModelsDirectory: () => path.join(home, 'models'),
            startNativeServer: () => ({}),
            stopNativeServer: () => {},
            waitForServer: async () => {},
        };
    }
    if (request === './whisper-stt' && rest[0]?.filename.endsWith('localai.js')) {
        return {
            VAD_MODES: {},
            WhisperSttEngine: class {
                async prepareFiles() {
                    return { whisperBinaryPath: nativeFile, whisperModelPath: nativeFile };
                }
                async start(options) {
                    onSpeech = options.onTranscription;
                }
                stop() {}
            },
        };
    }
    return originalLoad.call(this, request, ...rest);
};

const localai = require('../src/utils/localai');
const { createCliSessionManager } = require('../src/utils/cliai');

test.after(() => {
    Module._load = originalLoad;
    fs.rmSync(home, { recursive: true, force: true });
});

const tick = () => new Promise(resolve => setTimeout(resolve, 10));

test('the local model answers one request at a time, each in its own block', async t => {
    const requests = [];
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        const messages = JSON.parse(options.body).messages;
        let release;
        const released = new Promise(resolve => (release = resolve));
        requests.push({ messages, release });
        await released;
        const number = requests.findIndex(request => request.release === release) + 1;
        return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: `answer ${number}` } }] })}\n\n`);
    });
    assert.equal(await localai.initializeLocalSession('model', 'tiny', 'interview', ''), true);
    sent.length = 0;

    const spoken = onSpeech('spoken question', 'interviewer');
    await tick();
    const typed = localai.sendLocalText('typed question');
    await tick();
    assert.equal(requests.length, 1, 'the second request waits');
    requests[0].release();
    await tick();
    assert.equal(requests.length, 2);
    requests[1].release();
    await Promise.all([spoken, typed]);

    assert.deepEqual(
        requests[1].messages.slice(1).map(message => message.content),
        ['spoken question', 'answer 1', 'typed question']
    );
    const answers = sent.filter(args => args[0] === 'new-response');
    assert.deepEqual(
        answers.map(args => args[1]),
        ['answer 1', 'answer 2']
    );
    assert.notEqual(answers[0][2], answers[1][2]);
    localai.closeLocalSession();
});

test('a CLI process that had to be restarted is told about the conversation again', async () => {
    const prompts = [];
    class Runner {
        constructor() {
            this.starts = 0;
            this.alive = false;
        }
        ensureStarted() {
            if (!this.alive) {
                this.alive = true;
                this.starts += 1;
            }
        }
        async sendTurn({ text }) {
            this.ensureStarted();
            prompts.push(text);
            return { text: `reply ${prompts.length}` };
        }
        close() {
            return null;
        }
    }
    let runner = null;
    const manager = createCliSessionManager({
        getConfigDir: () => path.join(home, 'cli'),
        getPreferences: () => ({}),
        getDefaultContextDir: () => path.join(home, 'no-context'),
        sendToRenderer: () => {},
        initializeNewSession: () => {},
        saveConversationTurn: () => {},
        logTransportEvent: () => {},
        resolveCliBinary: provider => ({ found: provider === 'claude', path: nativeFile }),
        ClaudeCliRunner: class extends Runner {
            constructor() {
                super();
                runner = this;
            }
        },
        whisperEngine: { start: async () => {}, stop: () => {}, processAudio: () => {} },
    });
    assert.equal(await manager.initializeCliSession({ primaryProvider: 'claude', whisperEnabled: false }), true);

    await manager.sendCliText('first');
    await manager.sendCliText('second');
    assert.equal(prompts[1], 'second', 'a running process remembers by itself');

    runner.alive = false; // timed out or crashed
    await manager.sendCliText('third');
    assert.match(prompts[2], /Earlier conversation context[\s\S]*first[\s\S]*second[\s\S]*third$/);
    await manager.sendCliText('fourth');
    assert.equal(prompts[3], 'fourth');
    manager.closeCliSession();
});
