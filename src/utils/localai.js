const fs = require('fs');
const path = require('path');
const { getSystemPrompt } = require('./prompts');
const { sendToRenderer, initializeNewSession, saveConversationTurn } = require('./gemini');
const { getDefaultContextDir, getPreferences } = require('../storage');
const { loadContextFolder } = require('./context-folder');
const {
    ensureNativeBinary,
    ensureLlamaModel,
    getAvailablePort,
    getModelsDirectory,
    startNativeServer,
    stopNativeServer,
    waitForServer,
} = require('./native-ai-runtime');
const { WhisperSttEngine, VAD_MODES } = require('./whisper-stt');
const { createSpeechQueue } = require('./speech-queue');
const { createIdleTimeout } = require('./idle-timeout');

// A slow computer can need minutes to read a long prompt before the first word
const LOCAL_RESPONSE_TIMEOUT_MS = 5 * 60 * 1000;

let llamaProcess = null;
let llamaBaseUrl = null;
let llamaModel = null;
let localConversationHistory = [];
let currentSystemPrompt = null;
let isLocalActive = false;
let initializationController = null;
let llamaCacheSnapshot = new Set();

const whisperEngine = new WhisperSttEngine();
const speechQueue = createSpeechQueue(text => sendToLlama(text));

let llamaTurns = Promise.resolve();
let localGeneration = 0;
let streamCounter = 0;
// Cancels the request in flight when the session closes
let sessionController = new AbortController();

/** One request at a time: two answers at once would share the history and mix on the screen. */
function inTurn(request) {
    const generation = localGeneration;
    const result = llamaTurns.then(() => {
        if (generation !== localGeneration) throw new Error('The local session was closed');
        return request();
    });
    llamaTurns = result.catch(() => {});
    return result;
}

function nextStreamId() {
    streamCounter += 1;
    return `local-${streamCounter}`;
}

async function readStreamingResponse(response, onText) {
    const decoder = new TextDecoder();
    let pendingText = '';
    let fullText = '';

    for await (const chunk of response.body) {
        pendingText += decoder.decode(chunk, { stream: true });
        const lines = pendingText.split('\n');
        pendingText = lines.pop() || '';

        for (const line of lines) {
            if (!line.startsWith('data: ')) continue;

            const data = line.slice(6).trim();
            if (!data || data === '[DONE]') continue;

            const event = JSON.parse(data);
            const token = event.choices?.[0]?.delta?.content || '';
            if (!token) continue;

            fullText += token;
            onText(fullText);
        }
    }

    return fullText;
}

async function requestLlama(messages, onText) {
    if (!llamaBaseUrl) {
        throw new Error('Llama server is not running');
    }

    const timeout = createIdleTimeout('The local model did not answer in time', LOCAL_RESPONSE_TIMEOUT_MS);
    const signal = AbortSignal.any([sessionController.signal, timeout.signal]);
    try {
        const response = await timeout.guard(
            fetch(`${llamaBaseUrl}/v1/chat/completions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal,
                body: JSON.stringify({
                    model: 'local',
                    messages,
                    stream: true,
                    max_tokens: 2048,
                    chat_template_kwargs: {
                        enable_thinking: false,
                    },
                }),
            })
        );

        if (!response.ok || !response.body) {
            const errorText = await response.text();
            throw new Error(`Llama server returned HTTP ${response.status}: ${errorText}`);
        }

        return await timeout.guard(
            readStreamingResponse(response, text => {
                timeout.feed();
                onText(text);
            })
        );
    } finally {
        timeout.stop();
    }
}

function sendToLlama(transcription) {
    return inTurn(() => answerText(transcription));
}

async function answerText(transcription) {
    const generation = localGeneration;
    localConversationHistory.push({
        role: 'user',
        content: transcription.trim(),
    });

    if (localConversationHistory.length > 20) {
        localConversationHistory = localConversationHistory.slice(-20);
    }

    try {
        const messages = [{ role: 'system', content: currentSystemPrompt || 'You are a helpful assistant.' }, ...localConversationHistory];

        let isFirst = true;
        const stream = nextStreamId();
        const fullText = await requestLlama(messages, text => {
            sendToRenderer(isFirst ? 'new-response' : 'update-response', text, stream);
            isFirst = false;
        });
        if (generation !== localGeneration) return;

        if (fullText.trim()) {
            localConversationHistory.push({
                role: 'assistant',
                content: fullText.trim(),
            });
            saveConversationTurn(transcription, fullText);
        }

        console.log('[LocalAI] Llama response completed');
        sendToRenderer('update-status', 'Listening...');
    } catch (error) {
        // Cancelled with its session: there is nothing to report
        if (generation !== localGeneration) return;
        console.error('[LocalAI] Llama error:', error);
        sendToRenderer('update-status', 'Local AI error: ' + error.message);
        throw error;
    }
}

function formatDownloadStatus(label, progress) {
    if (!progress.expectedBytes) {
        return `Downloading ${label}...`;
    }

    const percentage = Math.floor((progress.downloadedBytes / progress.expectedBytes) * 100);
    return `Downloading ${label}... ${percentage}%`;
}

function sendDownloadProgress(label, progress = null) {
    const percentage = progress?.expectedBytes ? Math.min(100, Math.floor((progress.downloadedBytes / progress.expectedBytes) * 100)) : null;
    sendToRenderer('local-ai-download-progress', {
        active: true,
        label,
        percentage,
    });
}

function getDirectoryEntries(directoryPath) {
    if (!fs.existsSync(directoryPath)) {
        return new Set();
    }

    const entries = new Set();
    const visit = currentPath => {
        for (const entry of fs.readdirSync(currentPath, { withFileTypes: true })) {
            const entryPath = path.join(currentPath, entry.name);
            entries.add(entryPath);
            if (entry.isDirectory()) {
                visit(entryPath);
            }
        }
    };

    visit(directoryPath);
    return entries;
}

function removeNewLlamaCacheEntries() {
    const cacheDirectory = path.join(getModelsDirectory(), 'llama');
    const currentEntries = Array.from(getDirectoryEntries(cacheDirectory));
    currentEntries.sort((first, second) => second.length - first.length);

    for (const entryPath of currentEntries) {
        if (!llamaCacheSnapshot.has(entryPath)) {
            fs.rmSync(entryPath, { recursive: true, force: true });
        }
    }
}

async function prepareNativeFiles(llamaModelReference, whisperModel, signal) {
    const binaryProgress = label => progress => {
        sendToRenderer('update-status', formatDownloadStatus(label, progress));
        sendDownloadProgress(label, progress);
    };

    sendDownloadProgress('Checking Llama runner');
    const llamaBinaryPath = await ensureNativeBinary('llama', binaryProgress('Llama runner'), signal);

    const whisperFiles = await whisperEngine.prepareFiles(whisperModel, {
        onProgress: (label, progress) => {
            if (progress) {
                sendToRenderer('update-status', formatDownloadStatus(label, progress));
            }
            sendDownloadProgress(label, progress);
        },
        onDownloadingChange: downloading => sendToRenderer('whisper-downloading', downloading),
        signal,
    });

    sendDownloadProgress('Checking language model');
    const llamaFiles = await ensureLlamaModel(llamaModelReference, binaryProgress('Language model'), binaryProgress('Vision model'), signal);
    return {
        llamaBinaryPath,
        whisperBinaryPath: whisperFiles.whisperBinaryPath,
        whisperModelPath: whisperFiles.whisperModelPath,
        llamaModelPath: llamaFiles.modelPath,
        projectorPath: llamaFiles.projectorPath,
    };
}

function validatePreparedNativeFiles(nativeFiles) {
    const requiredFiles = [
        ['Llama runner', nativeFiles.llamaBinaryPath],
        ['Whisper runner', nativeFiles.whisperBinaryPath],
        ['Whisper model', nativeFiles.whisperModelPath],
        ['Language model', nativeFiles.llamaModelPath],
        ['Vision model', nativeFiles.projectorPath],
    ];

    for (const [label, filePath] of requiredFiles) {
        if (!filePath || !fs.existsSync(filePath)) {
            throw new Error(`${label} path is invalid: ${filePath}`);
        }
    }
}

async function startLlamaServer(executablePath, modelPath, projectorPath) {
    if (!modelPath || !fs.existsSync(modelPath)) {
        throw new Error(`Language model path is invalid: ${modelPath}`);
    }
    if (!projectorPath || !fs.existsSync(projectorPath)) {
        throw new Error(`Vision model path is invalid: ${projectorPath}`);
    }

    const port = await getAvailablePort();
    const argumentsList = [
        '--host',
        '127.0.0.1',
        '--port',
        String(port),
        '--alias',
        'local',
        '-c',
        '8192',
        '-m',
        modelPath,
        '--mmproj',
        projectorPath,
    ];

    llamaBaseUrl = `http://127.0.0.1:${port}`;
    llamaProcess = startNativeServer({
        executablePath,
        arguments: argumentsList,
        name: 'Llama',
    });

    await waitForServer(`${llamaBaseUrl}/health`, llamaProcess, 30 * 60 * 1000);
}

async function initializeLocalSession(model, whisperModel, profile, customPrompt) {
    console.log('[LocalAI] Initializing native local session:', { model, whisperModel, profile });
    sendToRenderer('session-initializing', true);

    try {
        closeLocalSession();
        initializationController = new AbortController();
        llamaCacheSnapshot = getDirectoryEntries(path.join(getModelsDirectory(), 'llama'));
        const prefs = getPreferences() || {};
        const responseLanguage = prefs.responseLanguage || 'auto';
        let folderContext = null;
        if (prefs.contextFolderEnabled !== false) {
            const rawFolder =
                prefs.contextFolderPath && String(prefs.contextFolderPath).trim() ? prefs.contextFolderPath.trim() : getDefaultContextDir();
            if (rawFolder && fs.existsSync(rawFolder)) {
                const loadedBundle = await loadContextFolder(rawFolder, { inlineCharLimit: 10000 });
                if (loadedBundle && loadedBundle.mode !== 'empty') {
                    folderContext = loadedBundle;
                }
            }
        }
        currentSystemPrompt = getSystemPrompt(profile, customPrompt, false, responseLanguage, folderContext);
        llamaModel = model;

        const selectedLanguage = prefs.selectedLanguage || 'en-US';

        const nativeFiles = await prepareNativeFiles(model, whisperModel, initializationController.signal);
        validatePreparedNativeFiles(nativeFiles);

        await whisperEngine.start({
            whisperModel,
            language: selectedLanguage,
            initialPrompt: prefs.speechVocabulary || '',
            vadMode: VAD_MODES.VERY_AGGRESSIVE,
            preparedFiles: {
                whisperBinaryPath: nativeFiles.whisperBinaryPath,
                whisperModelPath: nativeFiles.whisperModelPath,
            },
            onStatus: status => sendToRenderer('update-status', status),
            onProgress: (label, progress) => sendDownloadProgress(label, progress),
            onTranscription: async (text, source) => {
                if (!isLocalActive) return;
                sendToRenderer('transcript-line', {
                    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    source: source === 'candidate' ? 'you' : 'speaker',
                    text,
                    ts: Date.now(),
                });
                sendToRenderer('update-status', 'Generating response...');
                await speechQueue.push(text);
            },
            signal: initializationController.signal,
        });

        sendToRenderer('update-status', 'Loading local language model...');
        sendDownloadProgress('Loading language model');
        await startLlamaServer(nativeFiles.llamaBinaryPath, nativeFiles.llamaModelPath, nativeFiles.projectorPath);

        localConversationHistory = [];

        initializeNewSession(profile, customPrompt);
        isLocalActive = true;
        initializationController = null;
        sendToRenderer('local-ai-download-progress', { active: false });
        sendToRenderer('session-initializing', false);
        sendToRenderer('update-status', 'Local AI ready - Listening...');
        console.log('[LocalAI] Native session initialized successfully');
        return true;
    } catch (error) {
        const wasCancelled = error.name === 'AbortError' || initializationController?.signal.aborted;
        if (wasCancelled) {
            console.log('[LocalAI] Initialization cancelled');
        } else {
            console.error('[LocalAI] Initialization error:', error);
        }
        closeLocalSession();
        if (wasCancelled) {
            removeNewLlamaCacheEntries();
        }
        sendToRenderer('local-ai-download-progress', { active: false });
        sendToRenderer('session-initializing', false);
        sendToRenderer('update-status', wasCancelled ? 'Local AI download cancelled' : 'Local AI error: ' + error.message);
        return false;
    }
}

function processLocalAudio(monoChunk, source = 'interviewer', sampleRate = 24000) {
    if (!isLocalActive) return;
    whisperEngine.processAudio(monoChunk, source, sampleRate);
}

function closeLocalSession() {
    isLocalActive = false;
    initializationController?.abort();
    initializationController = null;
    stopNativeServer(llamaProcess);
    whisperEngine.stop();
    llamaProcess = null;
    llamaBaseUrl = null;
    llamaModel = null;
    localConversationHistory = [];
    currentSystemPrompt = null;
    localGeneration += 1;
    sessionController.abort();
    sessionController = new AbortController();
    llamaTurns = Promise.resolve();
    speechQueue.clear();
}

async function cancelLocalInitialization() {
    if (!initializationController) {
        return false;
    }

    initializationController.abort();
    stopNativeServer(llamaProcess);
    whisperEngine.stop();
    await new Promise(resolve => setTimeout(resolve, 300));
    removeNewLlamaCacheEntries();
    sendToRenderer('local-ai-download-progress', { active: false });
    sendToRenderer('session-initializing', false);
    return true;
}

function isLocalSessionActive() {
    return isLocalActive;
}

async function sendLocalText(text) {
    if (!isLocalActive || !llamaProcess) {
        return { success: false, error: 'No active local session' };
    }

    try {
        await sendToLlama(text);
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

async function sendLocalImage(base64Data, prompt) {
    if (!isLocalActive || !llamaProcess) {
        return { success: false, error: 'No active local session' };
    }

    return inTurn(() => answerImage(base64Data, prompt)).catch(error => ({ success: false, error: error.message }));
}

async function answerImage(base64Data, prompt) {
    const generation = localGeneration;
    const closed = { success: false, error: 'The local session was closed' };
    const userMessage = {
        role: 'user',
        content: [
            { type: 'text', text: prompt },
            {
                type: 'image_url',
                image_url: {
                    url: `data:image/jpeg;base64,${base64Data}`,
                },
            },
        ],
    };

    localConversationHistory.push({ role: 'user', content: prompt });
    if (localConversationHistory.length > 20) {
        localConversationHistory = localConversationHistory.slice(-20);
    }

    try {
        sendToRenderer('update-status', 'Analyzing image...');
        const messages = [
            { role: 'system', content: currentSystemPrompt || 'You are a helpful assistant.' },
            ...localConversationHistory.slice(0, -1),
            userMessage,
        ];

        let isFirst = true;
        const stream = nextStreamId();
        const fullText = await requestLlama(messages, text => {
            sendToRenderer(isFirst ? 'new-response' : 'update-response', text, stream);
            isFirst = false;
        });
        if (generation !== localGeneration) return closed;

        if (fullText.trim()) {
            localConversationHistory.push({ role: 'assistant', content: fullText.trim() });
            saveConversationTurn(prompt, fullText);
        }

        sendToRenderer('update-status', 'Listening...');
        return { success: true, text: fullText, model: llamaModel };
    } catch (error) {
        if (generation !== localGeneration) return closed;
        console.error('[LocalAI] Image error:', error);
        sendToRenderer('update-status', 'Local AI image error: ' + error.message);
        return { success: false, error: error.message };
    }
}

module.exports = {
    initializeLocalSession,
    cancelLocalInitialization,
    processLocalAudio,
    closeLocalSession,
    isLocalSessionActive,
    sendLocalText,
    sendLocalImage,
};
