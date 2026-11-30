// Tells Gemini Live which language and words to expect when it writes down speech. Without a hint it guesses
// the language of every phrase, and short phrases often come out in the wrong one.
// No Electron imports, so it can be tested in Node.

const LANGUAGE_PATTERN = /^[a-z]{2,3}-[A-Z]{2}$/;
const MAX_TERMS = 100;

/**
 * The extra fields of the Live setup's inputAudioTranscription, or null when there is nothing to tell.
 * `language` is the Speech Language setting ('auto' sends no language); `vocabulary` is the list of expected
 * words, separated by commas or semicolons.
 */
function buildTranscriptionHints({ language, vocabulary } = {}) {
    const hints = {};
    if (typeof language === 'string' && LANGUAGE_PATTERN.test(language)) {
        hints.languageCodes = [language];
    }
    const terms = String(vocabulary ?? '')
        .split(/[,;]+/)
        .map(term => term.replace(/\s+/g, ' ').trim())
        .filter(Boolean);
    if (terms.length > 0) {
        hints.customVocabulary = [...new Set(terms)].slice(0, MAX_TERMS);
    }
    return Object.keys(hints).length > 0 ? hints : null;
}

/** The setup message with the hints added; any other message is returned unchanged. */
function withHints(message, hints) {
    if (typeof message !== 'string' || !message.includes('"inputAudioTranscription"')) return message;
    const parsed = JSON.parse(message);
    if (!parsed.setup?.inputAudioTranscription) return message;
    Object.assign(parsed.setup.inputAudioTranscription, hints);
    return JSON.stringify(parsed);
}

/**
 * Adds the hints to the Live connections of a GoogleGenAI client. @google/genai 1.2.0 drops every field of
 * inputAudioTranscription, and the versions that keep them need a newer Node than this Electron has, so the
 * fields are added to the setup message on its way to the socket. Returns false if the SDK cannot be hooked.
 */
function addTranscriptionHints(client, hints) {
    const factory = client?.live?.webSocketFactory;
    if (!hints || typeof factory?.create !== 'function') return false;
    const create = factory.create.bind(factory);
    client.live.webSocketFactory = {
        create(...args) {
            const socket = create(...args);
            const send = socket.send.bind(socket);
            socket.send = message => send(withHints(message, hints));
            return socket;
        },
    };
    return true;
}

module.exports = { buildTranscriptionHints, addTranscriptionHints };
