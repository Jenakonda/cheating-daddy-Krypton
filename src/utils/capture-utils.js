// Pure helpers for the capture pipeline. They have no Electron or DOM dependencies so they can be tested in Node.

const MANUAL_SCREENSHOT_LANGUAGE_LABELS = {
    uk: 'Ukrainian',
    en: 'English',
    ru: 'Russian',
    pl: 'Polish',
    de: 'German',
    es: 'Spanish',
    fr: 'French',
    it: 'Italian',
    pt: 'Portuguese',
};

/** Converts float samples (-1..1) to 16-bit PCM, clamping values that would clip. */
function convertFloat32ToInt16(float32Array) {
    const int16Array = new Int16Array(float32Array.length);
    for (let i = 0; i < float32Array.length; i++) {
        const s = Math.max(-1, Math.min(1, float32Array[i]));
        int16Array[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return int16Array;
}

function arrayBufferToBase64(buffer) {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

/**
 * Collects incoming float samples and hands them out as fixed-size 16-bit PCM chunks, oldest first.
 * Leftover samples wait for the next push.
 */
function createPcmChunker(samplesPerChunk) {
    const size = Math.max(1, Math.floor(samplesPerChunk) || 1);
    let buffer = [];

    return {
        push(samples) {
            for (let i = 0; i < samples.length; i++) {
                buffer.push(samples[i]);
            }
            const chunks = [];
            while (buffer.length >= size) {
                chunks.push(convertFloat32ToInt16(buffer.splice(0, size)));
            }
            return chunks;
        },
        get pending() {
            return buffer.length;
        },
        reset() {
            buffer = [];
        },
    };
}

const QUICK_FOLLOWUP_ACTIONS = [
    {
        id: 'shorter',
        label: 'Shorter',
        instruction: 'Make your previous answer shorter and more concise (1-2 sentences or 2-3 crisp bullets).',
    },
    {
        id: 'detail',
        label: 'More detail',
        instruction: 'Explain your previous answer in more detail with key reasoning and nuances.',
    },
    {
        id: 'code',
        label: 'Code example',
        instruction: 'Provide a clean, practical code example illustrating your previous answer.',
    },
];

function resolveResponseLanguageLabel(responseLanguage = 'auto') {
    const raw = typeof responseLanguage === 'string' ? responseLanguage.trim() : '';
    const base = raw ? raw.split('-')[0].toLowerCase() : 'auto';
    if (!raw || base === 'auto') {
        return '';
    }
    return MANUAL_SCREENSHOT_LANGUAGE_LABELS[raw.toLowerCase()] || MANUAL_SCREENSHOT_LANGUAGE_LABELS[base] || raw;
}

function buildManualScreenshotPrompt(responseLanguage = 'auto') {
    const label = resolveResponseLanguageLabel(responseLanguage);
    const languageLine = label
        ? `Analyze the question or content on this screen and give a direct, accurate answer in ${label} (unless the question explicitly requires another language).`
        : 'Analyze the question or content on this screen and give a direct, accurate answer in the same language as the question.';

    return `${languageLine}
- Carefully verify all calculations, formulas, tables, and logic BEFORE writing the first line. Give one consistent, verified final verdict — never guess and revise it mid-message.
- If it is a multiple-choice question: put the verified correct option (or ALL correct options if multiple answers / checkboxes apply) in bold on the first line, then a concise justification on the lines below.
- If it is a coding question: give the approach in a few bullet points, then the complete code.
- If it is a general question about the page: give a concise, complete, readable answer.`;
}

function buildQuickFollowupPrompt(actionId, responseLanguage = 'auto') {
    const action = QUICK_FOLLOWUP_ACTIONS.find(item => item.id === actionId);
    if (!action) {
        return '';
    }
    const label = resolveResponseLanguageLabel(responseLanguage);
    return label ? `${action.instruction} Respond in ${label}.` : action.instruction;
}

function buildClipboardImagePrompt(userQuestion = '', responseLanguage = 'auto') {
    const trimmed = String(userQuestion || '').trim();
    if (!trimmed) {
        return buildManualScreenshotPrompt(responseLanguage);
    }
    const label = resolveResponseLanguageLabel(responseLanguage);
    if (label) {
        return `Answer the user's request about this screenshot in ${label} (unless the task explicitly requires another language):\n\n${trimmed}`;
    }
    return `Analyze this screenshot and answer:\n\n${trimmed}`;
}

/** Computes a normalized 0..1 audio activity level from float PCM samples. */
function calculateAudioLevel(float32Samples) {
    if (!float32Samples || !float32Samples.length) {
        return 0;
    }
    let sumSquares = 0;
    for (let i = 0; i < float32Samples.length; i++) {
        const sample = float32Samples[i];
        sumSquares += sample * sample;
    }
    const rms = Math.sqrt(sumSquares / float32Samples.length);
    return Math.min(1, rms * 6);
}

/** Whether the chosen audio input includes the sound the computer plays. */
function capturesSystemAudio(audioMode) {
    return audioMode !== 'mic_only';
}

/** Whether the chosen audio input includes the user's own microphone. */
function capturesMicrophone(audioMode) {
    return audioMode === 'mic_only' || audioMode === 'both';
}

/** What to ask getDisplayMedia for: the screen, and the computer's sound when a sample rate for it is given. */
function displayConstraints(systemAudioRate = null) {
    return {
        video: { frameRate: 1, width: { ideal: 1920 }, height: { ideal: 1080 } },
        // The processing meant for a voice would distort the sound the computer plays
        audio: systemAudioRate
            ? { sampleRate: systemAudioRate, channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false }
            : false,
    };
}

function microphoneConstraints(sampleRate) {
    return {
        audio: { sampleRate, channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
    };
}

/**
 * Opens the screen stream. With `continueWithoutSystemAudio` a failure to get the computer's sound is retried
 * with the screen alone, otherwise it is the caller's error.
 */
async function openDisplayStream(mediaDevices, { systemAudioRate = null, continueWithoutSystemAudio = false } = {}) {
    try {
        return await mediaDevices.getDisplayMedia(displayConstraints(systemAudioRate));
    } catch (error) {
        if (!systemAudioRate || !continueWithoutSystemAudio) {
            throw error;
        }
        console.warn('System audio capture failed, continuing with the screen only:', error);
        return mediaDevices.getDisplayMedia(displayConstraints());
    }
}

module.exports = {
    capturesSystemAudio,
    capturesMicrophone,
    displayConstraints,
    microphoneConstraints,
    openDisplayStream,
    MANUAL_SCREENSHOT_LANGUAGE_LABELS,
    QUICK_FOLLOWUP_ACTIONS,
    convertFloat32ToInt16,
    arrayBufferToBase64,
    createPcmChunker,
    buildManualScreenshotPrompt,
    buildQuickFollowupPrompt,
    buildClipboardImagePrompt,
    calculateAudioLevel,
};
