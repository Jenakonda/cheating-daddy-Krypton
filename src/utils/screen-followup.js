// Screen analysis is answered outside the conversation that serves typed questions over the API, so "make it shorter"
// would not know what "it" is. The latest such answer is kept here and handed over with the next typed question.
// No Electron imports so this module is unit-testable in Node.

const MAX_SCREEN_ANSWER_CHARS = 6000;
// Stands in for the picture where a provider takes the conversation as a list of turns
const SCREEN_QUESTION = 'Analyze the screenshot I sent.';

function createScreenMemory() {
    let pending = '';
    return {
        remember(answer) {
            pending = typeof answer === 'string' ? answer.trim().slice(0, MAX_SCREEN_ANSWER_CHARS) : '';
        },
        /** A newer answer or a new session: the screen answer is no longer "the previous answer". */
        forget() {
            pending = '';
        },
        /** Returns the answer once; after that the conversation has it. */
        take() {
            const answer = pending;
            pending = '';
            return answer;
        },
    };
}

/** For Gemini Live, which only accepts the new message: the answer travels inside it. */
function withScreenContext(text, answer) {
    if (!answer) return text;
    return `Your previous answer, about a screenshot I sent:\n"""\n${answer}\n"""\n\nMy message: ${text}`;
}

module.exports = {
    MAX_SCREEN_ANSWER_CHARS,
    SCREEN_QUESTION,
    createScreenMemory,
    withScreenContext,
};
