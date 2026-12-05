// Drives the real IPC handlers of gemini.js with Electron, the Google SDK and the CLI session replaced by stand-ins.
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-mixed-'));
os.homedir = () => home;

const handlers = new Map();
const sent = [];
const connections = [];
const httpRequests = [];
const httpConfigs = [];
const httpContents = [];
const cliCalls = [];
const exhaustedKeys = new Set();
// When set, connecting behaves like the real SDK without a network: error, close, and a promise that never settles
let offline = false;

const cli = Object.fromEntries(
    ['processCliAudio', 'sendCliImage', 'sendCliText', 'addExternalTurn', 'closeCliSession'].map(name => [
        name,
        (...args) => {
            cliCalls.push([name, ...args]);
            // A screen analysis comes back with its answer
            return name === 'sendCliImage' ? { success: true, text: 'cli screen answer' } : { success: true };
        },
    ])
);
cli.initializeCliSession = async options => {
    cliCalls.push(['initializeCliSession', options]);
    return true;
};

const originalLoad = Module._load;
Module._load = function (request, ...rest) {
    if (request === 'electron') {
        return {
            BrowserWindow: { getAllWindows: () => [{ webContents: { send: (...args) => sent.push(args) } }] },
            ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
        };
    }
    if (request === './cliai') return cli;
    if (request === '@google/genai') {
        return {
            GoogleGenAI: class {
                constructor({ apiKey }) {
                    this.live = {
                        webSocketFactory: { create: sink => ({ send: sink }) },
                        connect: async ({ callbacks, config }) => {
                            if (offline) {
                                callbacks.onerror({ message: 'getaddrinfo ENOTFOUND generativelanguage.googleapis.com' });
                                callbacks.onclose({ reason: '' });
                                return new Promise(() => {});
                            }
                            const session = { apiKey, callbacks, config, inputs: [], sendRealtimeInput: async input => session.inputs.push(input) };
                            session.toolResponses = [];
                            session.sendToolResponse = response => session.toolResponses.push(response);
                            session.close = async () => callbacks.onclose({ reason: '' });
                            // The setup message goes through the socket, as in the real SDK
                            const socket = this.live.webSocketFactory.create(message => {
                                session.transcription = JSON.parse(message).setup.inputAudioTranscription;
                            });
                            socket.send(JSON.stringify({ setup: { inputAudioTranscription: {} } }));
                            connections.push(session);
                            callbacks.onopen();
                            return session;
                        },
                    };
                    this.models = {
                        generateContentStream: async ({ model, contents, config }) => {
                            httpRequests.push([apiKey, model]);
                            httpConfigs.push(config);
                            httpContents.push(contents);
                            if (exhaustedKeys.has(apiKey)) throw Object.assign(new Error('quota'), { status: 429 });
                            return (async function* () {
                                yield { text: `answer with ${apiKey}` };
                            })();
                        },
                    };
                }
            },
        };
    }
    return originalLoad.call(this, request, ...rest);
};

const storage = require('../src/storage');
storage.initializeStorage();
storage.setApiKey('main-key');
storage.setBackupKeys('gemini', ['spare-key']);

const { setupGeminiIpcHandlers } = require('../src/utils/gemini');
const sessionRef = { current: null };
setupGeminiIpcHandlers(sessionRef);

const invoke = (channel, ...args) => handlers.get(channel)({}, ...args);
const image = Buffer.alloc(2000).toString('base64');
const audio = { data: Buffer.alloc(200).toString('base64'), mimeType: 'audio/pcm;rate=24000', sampleRate: 24000 };
const called = name => cliCalls.filter(call => call[0] === name);
const reset = () => {
    cliCalls.length = 0;
    httpRequests.length = 0;
    sent.length = 0;
};

test.after(() => {
    Module._load = originalLoad;
    fs.rmSync(home, { recursive: true, force: true });
});

test('voice goes to Gemini Live while the screen and typed questions go to the CLI', async () => {
    reset();
    storage.updatePreference('mixedRoutes', { voice: 'byok', screen: 'cli', text: 'cli' });
    assert.deepEqual(await invoke('initialize-mixed', { profile: 'exam', language: 'uk-UA' }), { success: true });

    const [, options] = called('initializeCliSession')[0];
    assert.equal(options.whisperEnabled, false, 'the CLI must not transcribe speech that goes to the API');
    assert.equal(options.startsSession, false);

    await invoke('send-audio-content', audio);
    await invoke('send-mic-audio-content', audio);
    assert.equal(connections.at(-1).inputs.length, 2);
    assert.equal(called('processCliAudio').length, 0);

    await invoke('send-image-content', { data: image, prompt: 'what is this' });
    await invoke('send-text-message', 'hello');
    assert.equal(called('sendCliImage').length, 1);
    assert.equal(called('sendCliText').length, 1);
    assert.equal(httpRequests.length, 0);

    // What Live answered is passed on to the CLI
    const live = connections.at(-1);
    live.callbacks.onmessage({ serverContent: { inputTranscription: { text: 'a question' }, outputTranscription: { text: 'an answer' } } });
    live.callbacks.onmessage({ serverContent: { turnComplete: true } });
    assert.deepEqual(called('addExternalTurn')[0].slice(1), ['a question', 'an answer']);
    const shown = sent.find(args => args[0] === 'new-response');
    assert.match(shown[2], /^live-/, 'every answer carries a stream id');

    await invoke('close-session');
    assert.equal(called('closeCliSession').length, 1);
    assert.equal(sessionRef.current, null);
});

test('voice can go to the CLI while the API reads the screen and answers typed questions', async () => {
    reset();
    const before = connections.length;
    storage.updatePreference('mixedRoutes', { voice: 'cli', screen: 'byok', text: 'byok' });
    assert.deepEqual(await invoke('initialize-mixed', { profile: 'exam' }), { success: true });
    assert.equal(connections.length, before, 'no Live connection is needed');
    assert.equal(called('initializeCliSession')[0][1].whisperEnabled, true);

    await invoke('send-audio-content', audio);
    assert.equal(called('processCliAudio').length, 1);

    // The first key is out of quota, so the backup key answers both requests
    exhaustedKeys.add('main-key');
    const screen = await invoke('send-image-content', { data: image, prompt: 'what is this' });
    assert.equal(screen.text, 'answer with spare-key');
    const typed = await invoke('send-text-message', 'hello');
    assert.equal(typed.success, true);
    assert.deepEqual(
        httpRequests.map(request => request[0]),
        ['main-key', 'spare-key', 'spare-key']
    );
    assert.equal(called('addExternalTurn').length, 2);
    assert.equal(called('sendCliImage').length + called('sendCliText').length, 0);
    exhaustedKeys.clear();
    await invoke('close-session');
});

test('a Live session refused for its key reconnects with the backup key, then gives up', async () => {
    reset();
    connections.length = 0;
    const started = await invoke('initialize-gemini', '', 'interview', 'en-US');
    assert.equal(started.success, true);
    const first = connections.at(-1);

    first.callbacks.onclose({ reason: 'You exceeded your current quota' });
    const deadline = Date.now() + 8000;
    while (connections.length < 2 && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 100));
    const second = connections.at(-1);
    assert.notEqual(second.apiKey, first.apiKey);

    second.callbacks.onclose({ reason: 'API key not valid. Please pass a valid API key.' });
    await new Promise(resolve => setTimeout(resolve, 2500));
    assert.equal(connections.length, 2, 'each key is tried once');
    assert.ok(sent.some(args => args[0] === 'new-response' && args[1].startsWith('None of your Gemini keys worked')));
    await invoke('close-session');
});

// Waits without Date.now, which the next test replaces
async function waitForConnections(count) {
    for (let step = 0; step < 80 && connections.length < count; step++) {
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.equal(connections.length, count, 'the app did not reconnect');
    // Let the reconnect finish restoring the context
    await new Promise(resolve => setTimeout(resolve, 50));
    return connections.at(-1);
}

test('a long session keeps resuming, falls back to text context and stops only when connections keep failing', async t => {
    reset();
    connections.length = 0;
    let clock = 1_000_000;
    t.mock.method(Date, 'now', () => clock);
    const dropped = 'The operation was aborted.';

    assert.equal((await invoke('initialize-gemini', '', 'interview', 'en-US')).success, true);
    let live = connections.at(-1);
    assert.deepEqual(live.config.sessionResumption, {}, 'resumption is requested from the start');
    live.callbacks.onmessage({ serverContent: { inputTranscription: { text: 'a question' }, outputTranscription: { text: 'an answer' } } });
    live.callbacks.onmessage({ serverContent: { turnComplete: true } });

    // Six scheduled disconnects, ten minutes apart: more than the three attempts allowed in a row
    for (let round = 1; round <= 6; round++) {
        live.callbacks.onopen();
        live.callbacks.onmessage({ setupComplete: {} });
        live.callbacks.onmessage({ sessionResumptionUpdate: { resumable: true, newHandle: `handle-${round}` } });
        live.callbacks.onmessage({ sessionResumptionUpdate: { resumable: false, newHandle: '' } });
        clock += 10 * 60 * 1000;
        live.callbacks.onclose({ reason: dropped });
        live = await waitForConnections(round + 1);
        assert.deepEqual(live.config.sessionResumption, { handle: `handle-${round}` });
        assert.deepEqual(live.inputs, [], 'a resumed session is not told the conversation again');
    }

    // Google refuses the handle: the next connection starts fresh and receives the conversation as text
    live.callbacks.onopen();
    live.callbacks.onclose({ reason: 'Request contains an invalid argument.' });
    live = await waitForConnections(8);
    assert.deepEqual(live.config.sessionResumption, {});
    assert.match(live.inputs[0].text, /a question[\s\S]*an answer/);

    // Three short-lived connections in a row use up the attempts (this is the third attempt) and the user is told
    live.callbacks.onopen();
    live.callbacks.onmessage({ setupComplete: {} });
    live.callbacks.onclose({ reason: dropped });
    live = await waitForConnections(9);
    live.callbacks.onopen();
    live.callbacks.onclose({ reason: dropped });
    await new Promise(resolve => setTimeout(resolve, 2500));
    assert.equal(connections.length, 9);
    assert.ok(sent.some(args => args[0] === 'reconnect-failed'));
    await invoke('close-session');
});

test('closing the session while it is reconnecting leaves no connection behind', async () => {
    connections.length = 0;
    await invoke('initialize-gemini', '', 'interview', 'en-US');
    connections[0].callbacks.onclose({ reason: 'The operation was aborted.' });
    await invoke('close-session');
    await new Promise(resolve => setTimeout(resolve, 2500));
    assert.equal(connections.length, 1);
    assert.equal(sessionRef.current, null);
});

test('Gemini Live is told the speech language and vocabulary, and works without them if it refuses', async () => {
    storage.updatePreference('speechVocabulary', 'terabyte, SQL');
    connections.length = 0;
    await invoke('initialize-gemini', '', 'interview', 'uk-UA');
    assert.deepEqual(connections[0].transcription, { languageCodes: ['uk-UA'], customVocabulary: ['terabyte', 'SQL'] });
    await invoke('close-session');

    // A Mixed session passes the language on too; Auto-detect sends none
    storage.updatePreference('speechVocabulary', '');
    storage.updatePreference('mixedRoutes', { voice: 'byok', screen: 'cli', text: 'cli' });
    await invoke('initialize-mixed', { language: 'uk-UA' });
    assert.deepEqual(connections.at(-1).transcription, { languageCodes: ['uk-UA'] });
    await invoke('close-session');
    await invoke('initialize-gemini', '', 'interview', 'auto');
    assert.deepEqual(connections.at(-1).transcription, {});
    await invoke('close-session');

    for (const reason of ["Invalid value at 'setup.input_audio_transcription.language_codes'", 'Request contains an invalid argument.']) {
        reset();
        connections.length = 0;
        await invoke('initialize-gemini', '', 'interview', 'uk-UA');
        connections[0].callbacks.onclose({ reason });
        const second = await waitForConnections(2);
        assert.deepEqual(second.transcription, {}, reason);
        assert.ok(sent.some(args => args[0] === 'update-status' && args[1].includes('speech hints')));
        await invoke('close-session');
    }
});

test('screen analysis over the API follows the preset, the custom instructions and the context folder', async () => {
    const folder = storage.getDefaultContextDir();
    fs.mkdirSync(folder, { recursive: true });
    const notes = path.join(folder, 'notes.txt');
    fs.writeFileSync(notes, 'CONTEXT-MARKER: the release is on Friday.');
    storage.updatePreference('googleSearchEnabled', true);
    connections.length = 0;
    httpConfigs.length = 0;

    await invoke('initialize-gemini', 'CUSTOM-NOTE', 'interview', 'en-US');
    await invoke('send-image-content', { data: image, prompt: 'what is this' });
    const screenPrompt = httpConfigs.at(-1).systemInstruction;
    assert.ok(screenPrompt.includes('CUSTOM-NOTE'));
    assert.ok(screenPrompt.includes('CONTEXT-MARKER'));
    // Only the Live connection has the Google Search tool, so only its prompt talks about it
    assert.ok(!screenPrompt.includes('SEARCH TOOL USAGE'));
    const livePrompt = connections.at(-1).config.systemInstruction.parts[0].text;
    assert.ok(livePrompt.includes('SEARCH TOOL USAGE'));
    await invoke('close-session');

    // A folder too large to include is listed honestly, without promising excerpts that never come
    fs.writeFileSync(notes, 'long text '.repeat(4000));
    await invoke('initialize-gemini', '', 'interview', 'en-US');
    const largePrompt = connections.at(-1).config.systemInstruction.parts[0].text;
    assert.ok(largePrompt.includes('You cannot see the rest'));
    assert.ok(!/attach(es|ed)[^.]*automatically/i.test(largePrompt));
    await invoke('close-session');
    fs.rmSync(notes);
    storage.updatePreference('googleSearchEnabled', false);
});

test('a start without network fails with a reason and the next start works', async () => {
    reset();
    storage.updatePreference('mixedRoutes', { voice: 'byok', screen: 'cli', text: 'cli' });
    offline = true;
    const failed = await invoke('initialize-mixed', {});
    assert.equal(failed.success, false);
    assert.match(failed.error, /Check your internet connection/);
    assert.equal(called('closeCliSession').length, 1, 'the CLI part is closed again');

    offline = false;
    assert.deepEqual(await invoke('initialize-mixed', {}), { success: true });
    await invoke('close-session');
});

test('a network drop during a session ends with a message and does not block later sessions', async () => {
    reset();
    connections.length = 0;
    assert.equal((await invoke('initialize-gemini', '', 'interview', 'en-US')).success, true);

    offline = true;
    connections[0].callbacks.onclose({ reason: '' });
    const deadline = Date.now() + 15000;
    while (!sent.some(args => args[0] === 'reconnect-failed') && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 200));
    }
    assert.ok(
        sent.some(args => args[0] === 'reconnect-failed'),
        'the user was not told'
    );

    offline = false;
    assert.equal((await invoke('initialize-gemini', '', 'interview', 'en-US')).success, true);
    await invoke('close-session');
});

const voiceTurn = live => {
    live.callbacks.onmessage({ serverContent: { inputTranscription: { text: 'a question' }, outputTranscription: { text: 'a spoken answer' } } });
    live.callbacks.onmessage({ serverContent: { turnComplete: true } });
};

test('a typed follow-up tells Gemini Live what was answered about the screen, once', async () => {
    await invoke('initialize-gemini', '', 'interview', 'en-US');
    const live = connections.at(-1);

    await invoke('send-image-content', { data: image, prompt: 'what is this' });
    await invoke('send-text-message', 'Shorter');
    assert.match(live.inputs.at(-1).text, /answer with [\s\S]*My message: Shorter$/);
    await invoke('send-text-message', 'Shorter still');
    assert.equal(live.inputs.at(-1).text, 'Shorter still');

    // A spoken question answered afterwards is now the previous answer
    await invoke('send-image-content', { data: image, prompt: 'what is this' });
    voiceTurn(live);
    await invoke('send-text-message', 'Shorter');
    assert.equal(live.inputs.at(-1).text, 'Shorter');

    // A screen answer does not travel into the next session
    await invoke('send-image-content', { data: image, prompt: 'what is this' });
    await invoke('close-session');
    await invoke('initialize-gemini', '', 'interview', 'en-US');
    await invoke('send-text-message', 'Shorter');
    assert.equal(connections.at(-1).inputs.at(-1).text, 'Shorter');
    await invoke('close-session');
});

test('typed questions on the API know the screen answer whichever provider read the screen', async () => {
    storage.updatePreference('mixedRoutes', { voice: 'byok', screen: 'cli', text: 'byok' });
    assert.equal((await invoke('initialize-mixed', {})).success, true);
    await invoke('send-image-content', { data: image, prompt: 'what is this' });
    await invoke('send-text-message', 'Shorter');
    assert.match(connections.at(-1).inputs.at(-1).text, /cli screen answer/);
    await invoke('close-session');

    // Without a Live connection the answer goes into the request as an earlier turn
    storage.updatePreference('mixedRoutes', { voice: 'cli', screen: 'byok', text: 'byok' });
    assert.equal((await invoke('initialize-mixed', {})).success, true);
    const screen = await invoke('send-image-content', { data: image, prompt: 'what is this' });
    // A request that fails does not use up the screen answer
    exhaustedKeys.add('main-key').add('spare-key');
    assert.equal((await invoke('send-text-message', 'Shorter')).success, false);
    exhaustedKeys.clear();
    await invoke('send-text-message', 'Shorter');
    assert.deepEqual(
        httpContents.at(-1).map(turn => [turn.role, turn.parts[0].text]),
        [
            ['user', 'Analyze the screenshot I sent.'],
            ['model', screen.text],
            ['user', 'Shorter'],
        ]
    );
    // From then on the saved conversation carries on without repeating it
    await invoke('send-text-message', 'Again');
    assert.deepEqual(
        httpContents.at(-1).map(turn => turn.parts[0].text),
        ['Shorter', screen.text, 'Again']
    );
    await invoke('close-session');
});

test('Groq receives the screen answer with the typed follow-up', async t => {
    const bodies = [];
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        bodies.push(JSON.parse(options.body));
        const event = `data: ${JSON.stringify({ choices: [{ delta: { content: 'groq answer' } }] })}

`;
        return new Response(event, { status: 200 });
    });
    storage.setGroqApiKey('groq-key');
    storage.updatePreference('mixedRoutes', { voice: 'cli', screen: 'byok', text: 'byok' });
    assert.equal((await invoke('initialize-mixed', {})).success, true);

    await invoke('send-image-content', { data: image, prompt: 'what is this' });
    await invoke('send-text-message', 'Shorter');
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.deepEqual(
        bodies
            .at(-1)
            .messages.slice(1)
            .map(message => [message.role, message.content]),
        [
            ['user', 'Analyze the screenshot I sent.'],
            ['assistant', 'groq answer'],
            ['user', 'Shorter'],
        ]
    );
    await invoke('close-session');
    storage.setGroqApiKey('');
});

/** A context folder of about 40,000 characters: over the default limit, under the larger ones. */
function useLargeFolder(t) {
    const folder = storage.getDefaultContextDir();
    fs.mkdirSync(folder, { recursive: true });
    const notes = path.join(folder, 'large.txt');
    fs.writeFileSync(notes, `${'long text '.repeat(2000)}\nThe launch password is PINEAPPLE.\n${'long text '.repeat(2000)}`);
    t.after(() => {
        fs.rmSync(notes);
        storage.updatePreference('apiContextLimit', 24000);
        storage.setGroqApiKey('');
    });
}

const livePromptOf = connection => connection.config.systemInstruction.parts[0].text;
const searchToolOf = connection => connection.config.tools.find(tool => tool.functionDeclarations);

test('a higher limit gives Gemini the whole context folder', async t => {
    useLargeFolder(t);
    storage.updatePreference('apiContextLimit', 60000);
    await invoke('initialize-gemini', '', 'interview', 'en-US');
    const live = connections.at(-1);
    assert.ok(livePromptOf(live).includes('PINEAPPLE'));
    assert.equal(searchToolOf(live), undefined);

    await invoke('send-image-content', { data: image, prompt: 'what is this' });
    assert.ok(httpConfigs.at(-1).systemInstruction.includes('PINEAPPLE'));
    await invoke('send-text-message', 'launch password');
    assert.ok(!live.inputs.at(-1).text.includes('PINEAPPLE'), 'no excerpts are needed');
    await invoke('close-session');
});

test('Gemini Live searches a folder that is over the limit', async t => {
    useLargeFolder(t);
    await invoke('initialize-gemini', '', 'interview', 'en-US');
    const live = connections.at(-1);
    assert.equal(searchToolOf(live).functionDeclarations[0].name, 'search_context_folder');
    assert.ok(livePromptOf(live).includes('call search_context_folder'));
    assert.ok(!livePromptOf(live).includes('PINEAPPLE'));

    live.callbacks.onmessage({
        toolCall: { functionCalls: [{ id: 'call-7', name: 'search_context_folder', args: { query: 'launch password' } }] },
    });
    const [response] = live.toolResponses.at(-1).functionResponses;
    assert.equal(response.id, 'call-7');
    assert.ok(response.response.output.includes('PINEAPPLE'));

    // A typed question gets the excerpts straight away
    await invoke('send-text-message', 'What is the launch password?');
    assert.match(live.inputs.at(-1).text, /PINEAPPLE[\s\S]*\[Current question\]:\nWhat is the launch password\?$/);
    await invoke('close-session');
});

test('a model that refuses the search function is reconnected without it', async t => {
    useLargeFolder(t);
    await invoke('initialize-gemini', '', 'interview', 'en-US');
    const count = connections.length;
    connections.at(-1).callbacks.onclose({ reason: 'Function calling is not supported for this model.' });

    const deadline = Date.now() + 10000;
    while (connections.length === count && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.equal(connections.length, count + 1);
    assert.equal(searchToolOf(connections.at(-1)), undefined);
    assert.ok(!livePromptOf(connections.at(-1)).includes('search_context_folder'));
    await invoke('close-session');
});

test('typed questions over HTTP carry excerpts that are not saved with the conversation', async t => {
    useLargeFolder(t);
    storage.updatePreference('mixedRoutes', { voice: 'cli', screen: 'byok', text: 'byok' });
    assert.equal((await invoke('initialize-mixed', {})).success, true);

    await invoke('send-text-message', 'launch password');
    assert.ok(httpContents.at(-1).at(-1).parts[0].text.includes('PINEAPPLE'));
    await invoke('send-text-message', 'thanks');
    assert.deepEqual(
        httpContents.at(-1).map(turn => turn.parts[0].text.includes('PINEAPPLE')),
        [false, false, false]
    );
    await invoke('close-session');
});

test('with a Groq key the limit stays at the default and excerpts go to Groq', async t => {
    useLargeFolder(t);
    const bodies = [];
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        bodies.push(JSON.parse(options.body));
        return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: 'groq answer' } }] })}\n\n`, { status: 200 });
    });
    storage.updatePreference('apiContextLimit', 100000);
    storage.setGroqApiKey('groq-key');
    await invoke('initialize-gemini', '', 'interview', 'en-US');
    const live = connections.at(-1);
    assert.equal(searchToolOf(live), undefined, 'Live only transcribes, so it does not search');
    assert.ok(!livePromptOf(live).includes('PINEAPPLE'));

    // A spoken question
    live.callbacks.onmessage({ serverContent: { inputTranscription: { text: 'launch password' } } });
    await new Promise(resolve => setTimeout(resolve, 100));
    const [system, question] = bodies.at(-1).messages;
    assert.ok(!system.content.includes('PINEAPPLE'));
    assert.ok(question.content.includes('PINEAPPLE'));
    live.callbacks.onmessage({ serverContent: { turnComplete: true } });

    await invoke('send-text-message', 'thanks');
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.deepEqual(
        bodies
            .at(-1)
            .messages.slice(1)
            .map(message => message.content),
        ['launch password', 'groq answer', 'thanks']
    );
    assert.equal(live.inputs.at(-1).text, 'thanks');
    await invoke('close-session');
});

const saved = () => sent.filter(args => args[0] === 'save-conversation-turn').map(args => [args[1].turn.transcription, args[1].turn.ai_response]);
const says = (live, text) => live.callbacks.onmessage({ serverContent: { outputTranscription: { text } } });
const ends = (live, event = 'turnComplete') => live.callbacks.onmessage({ serverContent: { [event]: true } });

test('a question typed into Gemini Live is saved with its answer', async () => {
    await invoke('initialize-gemini', '', 'interview', 'en-US');
    const live = connections.at(-1);
    reset();

    await invoke('send-text-message', '  What is a closure?  ');
    says(live, 'A function ');
    says(live, 'with its scope.');
    ends(live, 'generationComplete');
    ends(live);
    assert.deepEqual(saved(), [['What is a closure?', 'A function with its scope.']]);

    // The excerpts and the screen answer that travel with a question are not part of the saved one
    reset();
    await invoke('send-image-content', { data: image, prompt: 'what is this' });
    await invoke('send-text-message', 'Shorter');
    says(live, 'Short.');
    ends(live);
    assert.deepEqual(saved(), [['Shorter', 'Short.']]);

    // Later turns are the spoken ones again
    reset();
    voiceTurn(live);
    assert.deepEqual(saved(), [['a question', 'a spoken answer']]);
    await invoke('close-session');
});

test('typing while another answer is arriving keeps each question with its own answer', async () => {
    await invoke('initialize-gemini', '', 'interview', 'en-US');
    const live = connections.at(-1);
    reset();

    // A spoken answer is cut off by a typed question
    live.callbacks.onmessage({ serverContent: { inputTranscription: { text: 'spoken one' }, outputTranscription: { text: 'half of ' } } });
    await invoke('send-text-message', 'typed one');
    says(live, 'the answer');
    ends(live, 'interrupted');
    ends(live);
    says(live, 'typed answer');
    ends(live);
    assert.deepEqual(saved(), [
        ['spoken one', 'half of the answer'],
        ['typed one', 'typed answer'],
    ]);

    // Typed after an answer was generated but before its turn ended
    reset();
    await invoke('send-text-message', 'first');
    says(live, 'first answer');
    ends(live, 'generationComplete');
    await invoke('send-text-message', 'second');
    ends(live);
    says(live, 'second answer');
    ends(live);
    assert.deepEqual(saved(), [
        ['first', 'first answer'],
        ['second', 'second answer'],
    ]);
    await invoke('close-session');
});

test('a typed question that got no answer does not label a later spoken one', async () => {
    await invoke('initialize-gemini', '', 'interview', 'en-US');
    const live = connections.at(-1);
    reset();

    await invoke('send-text-message', 'never answered');
    voiceTurn(live);
    assert.deepEqual(saved(), [['a question', 'a spoken answer']]);

    // Nor does it travel into the next session
    await invoke('send-text-message', 'left behind');
    await invoke('close-session');
    await invoke('initialize-gemini', '', 'interview', 'en-US');
    reset();
    says(connections.at(-1), 'a greeting');
    ends(connections.at(-1));
    assert.deepEqual(saved(), []);
    await invoke('close-session');
});

const hears = (live, text) => live.callbacks.onmessage({ serverContent: { inputTranscription: { text } } });

test('a question that starts before the previous turn has ended is saved', async () => {
    await invoke('initialize-gemini', '', 'interview', 'en-US');
    const live = connections.at(-1);
    reset();

    // Said while the finished answer is still being played
    hears(live, 'first question');
    says(live, 'first answer');
    ends(live, 'generationComplete');
    hears(live, 'second question');
    ends(live);
    says(live, 'second answer');
    ends(live, 'generationComplete');
    ends(live);

    // Said over an answer, which cuts it off
    hears(live, 'third question');
    says(live, 'half of the');
    hears(live, 'fourth question');
    ends(live, 'interrupted');
    ends(live);
    says(live, 'fourth answer');
    ends(live);

    assert.deepEqual(saved(), [
        ['first question', 'first answer'],
        ['second question', 'second answer'],
        ['third question', 'half of the'],
        ['fourth question', 'fourth answer'],
    ]);

    // Late words of a finished answer do not spill into the next one
    reset();
    hears(live, 'fifth question');
    says(live, 'fifth answer');
    ends(live, 'generationComplete');
    says(live, ' (late)');
    ends(live);
    hears(live, 'sixth question');
    says(live, 'sixth answer');
    ends(live);
    assert.deepEqual(saved(), [
        ['fifth question', 'fifth answer'],
        ['sixth question', 'sixth answer'],
    ]);
    await invoke('close-session');
});

test('a Groq request that is never answered ends with a message', async t => {
    t.mock.method(globalThis, 'fetch', () => new Promise(() => {}));
    storage.setGroqApiKey('groq-key');
    storage.updatePreference('mixedRoutes', { voice: 'cli', screen: 'byok', text: 'byok' });
    assert.equal((await invoke('initialize-mixed', {})).success, true);
    t.mock.timers.enable({ apis: ['setTimeout'] });

    const pending = invoke('send-image-content', { data: image, prompt: 'what is this' });
    await new Promise(resolve => setImmediate(resolve));
    t.mock.timers.tick(60000);
    assert.deepEqual(await pending, { success: false, error: 'Groq did not answer in time' });

    t.mock.timers.reset();
    await invoke('close-session');
    storage.setGroqApiKey('');
});

test('a long Groq answer that keeps arriving is not cut off', async t => {
    let stream = null;
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        const body = new ReadableStream({
            start(controller) {
                stream = controller;
                options.signal.addEventListener('abort', () => controller.error(options.signal.reason));
            },
        });
        return new Response(body, { status: 200 });
    });
    storage.setGroqApiKey('groq-key');
    storage.updatePreference('mixedRoutes', { voice: 'cli', screen: 'byok', text: 'byok' });
    assert.equal((await invoke('initialize-mixed', {})).success, true);
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const settle = async () => {
        for (let i = 0; i < 5; i++) await new Promise(resolve => setImmediate(resolve));
    };

    const pending = invoke('send-image-content', { data: image, prompt: 'what is this' });
    await settle();
    // Three parts, 40 seconds apart: two minutes in all
    for (const part of ['one ', 'two ', 'three']) {
        t.mock.timers.tick(40000);
        stream.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: part } }] })}\n\n`));
        await settle();
    }
    stream.close();
    assert.equal((await pending).text, 'one two three');

    t.mock.timers.reset();
    await invoke('close-session');
    storage.setGroqApiKey('');
});

test('Groq answers one question at a time and keeps only answered ones', async t => {
    const requests = [];
    t.mock.method(globalThis, 'fetch', (url, options) => {
        return new Promise(resolve => {
            const messages = JSON.parse(options.body).messages;
            const answer = text => resolve(new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`));
            const refuse = () => resolve(new Response('broken', { status: 500 }));
            requests.push({ messages, signal: options.signal, answer, refuse });
        });
    });
    const wait = () => new Promise(resolve => setTimeout(resolve, 50));
    const asked = request => request.messages.slice(1).map(message => message.content);
    storage.setGroqApiKey('groq-key');
    storage.updatePreference('mixedRoutes', { voice: 'cli', screen: 'byok', text: 'byok' });
    assert.equal((await invoke('initialize-mixed', {})).success, true);
    sent.length = 0;

    await invoke('send-text-message', 'first');
    await invoke('send-text-message', 'second');
    await wait();
    assert.equal(requests.length, 1, 'the second question waits');
    requests[0].refuse();
    await wait();
    assert.deepEqual(asked(requests[1]), ['second'], 'the question that failed is not kept');
    requests[1].answer('two');
    await wait();

    await invoke('send-text-message', 'third');
    await invoke('send-text-message', 'fourth');
    await wait();
    assert.deepEqual(asked(requests[2]), ['second', 'two', 'third']);

    // Ending the session cancels the answer in flight and drops what is waiting
    await invoke('close-session');
    sent.length = 0;
    assert.equal(requests[2].signal.aborted, true);
    requests[2].answer('too late');
    await wait();
    assert.equal(requests.length, 3);
    assert.deepEqual(
        sent.filter(args => ['new-response', 'update-response', 'save-conversation-turn'].includes(args[0])),
        []
    );
    storage.setGroqApiKey('');
});

test('an answer cut off by closing the session does not reach the next session', async () => {
    await invoke('initialize-gemini', '', 'interview', 'en-US');
    says(connections.at(-1), 'half of an old answer');
    await invoke('close-session');

    await invoke('initialize-gemini', '', 'interview', 'en-US');
    const live = connections.at(-1);
    reset();
    says(live, 'a new answer');
    assert.deepEqual(
        sent.filter(args => args[0] === 'new-response' || args[0] === 'update-response').map(args => args.slice(0, 2)),
        [['new-response', 'a new answer']]
    );
    await invoke('close-session');
});

test('after a reconnect in the middle of a turn the next question still reaches Groq', async t => {
    const asked = [];
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        asked.push(JSON.parse(options.body).messages.at(-1).content);
        return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: 'ok' } }] })}\n\n`);
    });
    storage.setGroqApiKey('groq-key');
    connections.length = 0;
    await invoke('initialize-gemini', '', 'interview', 'en-US');
    const hears = (live, text) => live.callbacks.onmessage({ serverContent: { inputTranscription: { text } } });

    hears(connections[0], 'before the drop');
    connections[0].callbacks.onclose({ reason: 'The operation was aborted.' });
    const live = await waitForConnections(2);
    hears(live, 'after the drop');
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.deepEqual(asked, ['before the drop', 'after the drop']);

    await invoke('close-session');
    storage.setGroqApiKey('');
});

test('a mixed session that needs a key refuses to start without one', async () => {
    storage.setApiKey('');
    storage.setBackupKeys('gemini', []);
    storage.updatePreference('mixedRoutes', { voice: 'byok', screen: 'cli', text: 'cli' });
    const result = await invoke('initialize-mixed', {});
    assert.equal(result.success, false);
    assert.match(result.error, /Gemini API key/);
});
