// Answers from Groq: the history of the conversation, one answer at a time, and screen analysis.
const { getProviderKeys, incrementCharUsage, getConfig } = require('../storage');
const { GROQ_SEARCH_OPTIONS, withExcerpts } = require('./api-context');
const { createLineSplitter } = require('./sse');
const { createIdleTimeout } = require('./idle-timeout');
const { SCREEN_QUESTION } = require('./screen-followup');
const { logTransportEvent } = require('./transportLogger');

const GROQ_MAX_COMPLETION_TOKENS = 16384;
const GROQ_EMPTY_RESPONSE_MESSAGE =
    'Groq reached the maximum completion-token limit before returning a final answer. Disable thinking in Home → AI responses and try again.';

function stripThinkingTags(text) {
    const trimmedStart = text.trimStart();
    if ('<think>'.startsWith(trimmedStart)) {
        return '';
    }

    return text.replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '').trim();
}

function getGroqReasoningOptions(model, disableThinking) {
    if (model.includes('qwen3')) {
        const options = {
            reasoning_format: 'hidden',
        };

        if (disableThinking) {
            options.reasoning_effort = 'none';
        }

        return options;
    }

    if (model.startsWith('openai/gpt-oss-')) {
        return {
            include_reasoning: false,
        };
    }

    return {};
}

/**
 * `send` talks to the window, `nextStreamId` names each answer on the screen, `onAnswer(question, answer)` and
 * `onScreenAnswer(prompt, answer, model)` get what was answered.
 */
function createGroqChat({ keyRing, send, nextStreamId, onAnswer, onScreenAnswer }) {
    let history = [];
    // One answer at a time: two would share the history and take turns on the screen
    let turns = Promise.resolve();
    let controller = new AbortController();
    // The instructions of the session and its context folder
    let instructions = null;
    let folder = null;

    /** Ends what is being answered or still has to be answered, for the end of a session. */
    function cancel() {
        controller.abort();
        controller = new AbortController();
        turns = Promise.resolve();
    }

    /** For a new conversation. */
    function startSession() {
        cancel();
        history = [];
    }

    function useSetup(nextInstructions, nextFolder) {
        instructions = nextInstructions;
        folder = nextFolder;
    }

    function hasKey() {
        return getProviderKeys('groq').length > 0;
    }

    /** Calls Groq, moving to a backup key when one is rate-limited or rejected. */
    async function requestGroq(body, signal) {
        try {
            return await keyRing.run(
                'groq',
                getProviderKeys('groq'),
                async key => {
                    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
                        method: 'POST',
                        headers: {
                            Authorization: `Bearer ${key}`,
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify(body),
                        signal,
                    });
                    if ([401, 403, 429].includes(response.status)) {
                        throw Object.assign(new Error(`Groq error: ${response.status}`), { status: response.status, response });
                    }
                    return response;
                },
                index => send('update-status', `Switching to Groq key ${index + 1}...`)
            );
        } catch (error) {
            // Every key was refused: the caller reports the last response like any other HTTP error
            if (error.response) return error.response;
            throw error;
        }
    }

    function addScreenTurnToGroq(screenAnswer) {
        if (screenAnswer) {
            history.push({ role: 'user', content: SCREEN_QUESTION }, { role: 'assistant', content: screenAnswer });
        }
    }

    /** Queues a question for Groq. `screenAnswer` is a screen answer given since the last question. */
    function sendToGroq(transcription, screenAnswer = '') {
        const { signal } = controller;
        turns = turns
            .then(() => (signal.aborted ? undefined : answerWithGroq(transcription, screenAnswer, signal)))
            .catch(error => console.error('Error calling Groq API:', error));
    }

    async function answerWithGroq(transcription, screenAnswer, sessionSignal) {
        if (!hasKey()) {
            console.log('No Groq API key configured, skipping Groq response');
            return;
        }

        if (!transcription || transcription.trim() === '') {
            console.log('Empty transcription, skipping Groq');
            return;
        }

        const config = getConfig();
        const modelToUse = config.groqModel;

        console.log(`Sending to Groq (${modelToUse}):`, transcription.substring(0, 100) + '...');
        logTransportEvent('groq.text.request', {
            model: modelToUse,
            transcription,
        });

        addScreenTurnToGroq(screenAnswer);

        // Excerpts from a large context folder go with this request only, so that the history stays small
        const question = transcription.trim();
        const messages = [
            { role: 'system', content: instructions || 'You are a helpful assistant.' },
            ...history.slice(-19),
            { role: 'user', content: withExcerpts(folder, question, question, GROQ_SEARCH_OPTIONS) },
        ];

        const timeout = createIdleTimeout('Groq did not answer in time');
        try {
            const response = await timeout.guard(
                requestGroq(
                    {
                        model: modelToUse,
                        messages,
                        stream: true,
                        temperature: 0.7,
                        max_completion_tokens: GROQ_MAX_COMPLETION_TOKENS,
                        ...getGroqReasoningOptions(modelToUse, config.disableGroqThinking),
                    },
                    AbortSignal.any([timeout.signal, sessionSignal])
                )
            );

            if (!response.ok) {
                const errorText = await response.text();
                console.error('Groq API error:', response.status, errorText);
                logTransportEvent('groq.text.http_error', {
                    status: response.status,
                    body: errorText,
                });
                send('update-status', `Groq error: ${response.status}`);
                return;
            }

            logTransportEvent('groq.text.http_response', {
                status: response.status,
            });

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            const splitLines = createLineSplitter();
            let fullText = '';
            let isFirst = true;
            let finishReason = null;
            const stream = nextStreamId('groq');

            while (true) {
                const { done, value } = await timeout.guard(reader.read());
                if (sessionSignal.aborted) return;
                if (done) break;
                timeout.feed();

                const chunk = decoder.decode(value, { stream: true });
                logTransportEvent('groq.text.stream_chunk', { chunk });
                const lines = splitLines(chunk);

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const data = line.slice(6);
                        if (data === '[DONE]') continue;

                        try {
                            const json = JSON.parse(data);
                            logTransportEvent('groq.text.stream_event', json);
                            finishReason = json.choices?.[0]?.finish_reason || finishReason;
                            const token = json.choices?.[0]?.delta?.content || '';
                            if (token) {
                                fullText += token;
                                const displayText = stripThinkingTags(fullText);
                                if (displayText) {
                                    send(isFirst ? 'new-response' : 'update-response', displayText, stream);
                                    isFirst = false;
                                }
                            }
                        } catch (parseError) {
                            logTransportEvent('groq.text.stream_parse_error', {
                                data,
                                error: parseError.message,
                            });
                        }
                    }
                }
            }

            const cleanedResponse = stripThinkingTags(fullText);
            const modelKey = modelToUse.split('/').pop();

            const inputChars = messages.reduce((sum, msg) => sum + (msg.content || '').length, 0);
            const outputChars = cleanedResponse.length;

            incrementCharUsage('groq', modelKey, inputChars + outputChars);

            if (cleanedResponse) {
                // Only an answered question goes into the history
                history.push({ role: 'user', content: question }, { role: 'assistant', content: cleanedResponse });
                history = history.slice(-20);

                onAnswer(transcription, cleanedResponse);
            } else {
                console.warn(`Groq returned no final answer (${modelToUse})`);
                logTransportEvent('groq.text.empty_response', {
                    model: modelToUse,
                    fullText,
                    finishReason,
                });
                send('new-response', GROQ_EMPTY_RESPONSE_MESSAGE);
                send('update-status', 'Groq reached the completion-token limit');
                return;
            }

            logTransportEvent('groq.text.completed', {
                model: modelToUse,
                response: cleanedResponse,
            });
            console.log(`Groq response completed (${modelToUse})`);
            send('update-status', 'Listening...');
        } catch (error) {
            if (sessionSignal.aborted) return;
            console.error('Error calling Groq API:', error);
            logTransportEvent('groq.text.error', {
                error: error.message,
                stack: error.stack,
            });
            send('update-status', 'Groq error: ' + error.message);
        } finally {
            timeout.stop();
        }
    }

    async function sendImageToGroq(base64Data, prompt) {
        const config = getConfig();
        const model = config.groqImageModel;

        logTransportEvent('groq.image.request', {
            model,
            prompt,
            imageBytes: Buffer.byteLength(base64Data, 'base64'),
        });

        const timeout = createIdleTimeout('Groq did not answer in time');
        try {
            const response = await timeout.guard(
                requestGroq(
                    {
                        model,
                        messages: [
                            { role: 'system', content: instructions || 'You are a helpful assistant.' },
                            {
                                role: 'user',
                                content: [
                                    { type: 'text', text: prompt },
                                    { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64Data}` } },
                                ],
                            },
                        ],
                        stream: true,
                        temperature: 0.7,
                        max_completion_tokens: GROQ_MAX_COMPLETION_TOKENS,
                        ...getGroqReasoningOptions(model, config.disableGroqThinking),
                    },
                    timeout.signal
                )
            );

            if (!response.ok) {
                const errorText = await response.text();
                console.error('Groq image API error:', response.status, errorText);
                logTransportEvent('groq.image.http_error', {
                    status: response.status,
                    body: errorText,
                });
                return { success: false, error: `Groq error: ${response.status}` };
            }

            logTransportEvent('groq.image.http_response', {
                status: response.status,
            });

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            const splitLines = createLineSplitter();
            let fullText = '';
            let isFirst = true;
            let finishReason = null;
            const stream = nextStreamId('groq-image');

            while (true) {
                const { done, value } = await timeout.guard(reader.read());
                if (done) break;
                timeout.feed();

                const chunk = decoder.decode(value, { stream: true });
                logTransportEvent('groq.image.stream_chunk', { chunk });
                const lines = splitLines(chunk);

                for (const line of lines) {
                    if (!line.startsWith('data: ')) continue;

                    const data = line.slice(6);
                    if (data === '[DONE]') continue;

                    try {
                        const json = JSON.parse(data);
                        logTransportEvent('groq.image.stream_event', json);
                        finishReason = json.choices?.[0]?.finish_reason || finishReason;
                        const token = json.choices?.[0]?.delta?.content || '';
                        if (!token) continue;

                        fullText += token;
                        const displayText = stripThinkingTags(fullText);
                        if (displayText) {
                            send(isFirst ? 'new-response' : 'update-response', displayText, stream);
                            isFirst = false;
                        }
                    } catch (parseError) {
                        logTransportEvent('groq.image.stream_parse_error', {
                            data,
                            error: parseError.message,
                        });
                    }
                }
            }

            const cleanedResponse = stripThinkingTags(fullText);
            if (!cleanedResponse) {
                logTransportEvent('groq.image.empty_response', {
                    model,
                    fullText,
                    finishReason,
                });
                return { success: false, error: GROQ_EMPTY_RESPONSE_MESSAGE };
            }

            onScreenAnswer(prompt, cleanedResponse, model);
            logTransportEvent('groq.image.completed', {
                model,
                response: cleanedResponse,
            });
            return { success: true, text: cleanedResponse, model };
        } catch (error) {
            console.error('Error calling Groq image API:', error);
            logTransportEvent('groq.image.error', {
                error: error.message,
                stack: error.stack,
            });
            return { success: false, error: error.message };
        } finally {
            timeout.stop();
        }
    }

    return { hasKey, ask: sendToGroq, askAboutImage: sendImageToGroq, cancel, startSession, useSetup };
}

module.exports = { createGroqChat, stripThinkingTags, getGroqReasoningOptions };
