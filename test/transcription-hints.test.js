const test = require('node:test');
const assert = require('node:assert/strict');
const { GoogleGenAI } = require('@google/genai');

const { buildTranscriptionHints, addTranscriptionHints } = require('../src/utils/transcription-hints');

test('hints hold the chosen language and each expected word once', () => {
    assert.deepEqual(buildTranscriptionHints({ language: 'uk-UA', vocabulary: ' terabyte,  Cheating   Daddy ;SQL;terabyte,, ' }), {
        languageCodes: ['uk-UA'],
        customVocabulary: ['terabyte', 'Cheating Daddy', 'SQL'],
    });
    assert.deepEqual(buildTranscriptionHints({ language: 'cmn-CN' }), { languageCodes: ['cmn-CN'] });
    assert.deepEqual(buildTranscriptionHints({ language: 'auto', vocabulary: 'SQL' }), { customVocabulary: ['SQL'] });
    for (const language of ['auto', '', undefined, 'uk', 'uk-UA"}', 42]) {
        assert.equal(buildTranscriptionHints({ language, vocabulary: ' , ' }), null, String(language));
    }
    const many = Array.from({ length: 150 }, (_, index) => `word${index}`).join(',');
    assert.equal(buildTranscriptionHints({ vocabulary: many }).customVocabulary.length, 100);
});

test('the installed Google SDK sends the hints in the Live setup, and nothing else changes', async () => {
    const connect = async hints => {
        const sent = [];
        const client = new GoogleGenAI({ vertexai: false, apiKey: 'test-key' });
        client.live.webSocketFactory = {
            create: (url, headers, callbacks) => ({ connect: () => callbacks.onopen(), send: message => sent.push(message), close: () => {} }),
        };
        const applied = addTranscriptionHints(client, hints);
        const session = await client.live.connect({
            model: 'gemini-3.8-live',
            callbacks: { onmessage: () => {} },
            config: { responseModalities: ['AUDIO'], inputAudioTranscription: {}, outputAudioTranscription: {} },
        });
        session.sendRealtimeInput({ text: 'the word "inputAudioTranscription" in a message' });
        return { applied, sent };
    };

    const plain = await connect(null);
    assert.equal(plain.applied, false);
    assert.deepEqual(JSON.parse(plain.sent[0]).setup.inputAudioTranscription, {});

    const hinted = await connect({ languageCodes: ['uk-UA'], customVocabulary: ['SQL'] });
    assert.equal(hinted.applied, true);
    const setup = JSON.parse(hinted.sent[0]).setup;
    assert.deepEqual(setup.inputAudioTranscription, { languageCodes: ['uk-UA'], customVocabulary: ['SQL'] });
    assert.deepEqual(setup.outputAudioTranscription, {});
    assert.equal(hinted.sent[1], plain.sent[1]);
});

test('a client without the expected SDK internals is left alone', () => {
    assert.equal(addTranscriptionHints({ live: {} }, { languageCodes: ['uk-UA'] }), false);
});
