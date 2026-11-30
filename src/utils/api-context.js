// How the context folder reaches the API providers. Gemini can be given a larger folder in full than Groq, whose
// requests are limited more tightly. A folder over a provider's limit is searched instead: matching excerpts
// travel with the question, and Gemini Live can search on its own through a function call.
// No Electron imports so this module is unit-testable in Node.

const { DEFAULT_INLINE_CHAR_LIMIT, searchContextBundle } = require('./context-folder');

const API_CONTEXT_LIMITS = [DEFAULT_INLINE_CHAR_LIMIT, 60000, 100000];
const SEARCH_TOOL_NAME = 'search_context_folder';
// Fewer excerpts for Groq, to stay within its limit of tokens per minute
const GROQ_SEARCH_OPTIONS = { maxChunks: 4, maxChars: 4500 };
const MAX_QUERY_CHARS = 500;

const CONTEXT_SEARCH_TOOL = {
    functionDeclarations: [
        {
            name: SEARCH_TOOL_NAME,
            description: 'Searches the files the user added as reference material and returns the best matching excerpts.',
            // The model waits for the excerpts before it answers
            behavior: 'BLOCKING',
            parameters: {
                type: 'OBJECT',
                properties: {
                    query: { type: 'STRING', description: 'A few keywords, in the language the files are written in.' },
                },
                required: ['query'],
            },
        },
    ],
};

function sanitizeApiContextLimit(value) {
    const limit = Number(value);
    return API_CONTEXT_LIMITS.includes(limit) ? limit : DEFAULT_INLINE_CHAR_LIMIT;
}

/**
 * Puts the excerpts that match `question` in front of `message` (by default the question itself).
 * A folder that is already included in full, or has nothing matching, leaves the message as it is.
 */
function withExcerpts(folder, question, message = question, searchOptions = undefined) {
    if (folder?.mode !== 'rag') return message;
    const { formattedText } = searchContextBundle(folder, question, searchOptions);
    if (!formattedText) return message;
    return `Excerpts from my files that may be relevant:\n${formattedText}\n\n[Current question]:\n${message}`;
}

/** The function response for one call the Live model made. */
function answerToolCall(folder, call) {
    const reply = response => ({ id: call?.id, name: call?.name, response });
    if (call?.name !== SEARCH_TOOL_NAME) {
        return reply({ error: 'Unknown function.' });
    }
    const query = typeof call.args?.query === 'string' ? call.args.query.trim().slice(0, MAX_QUERY_CHARS) : '';
    if (!query) {
        return reply({ error: 'Give a query with a few keywords.' });
    }
    const { formattedText } = searchContextBundle(folder, query);
    return reply({ output: formattedText || 'Nothing in the files matches this query.' });
}

module.exports = {
    API_CONTEXT_LIMITS,
    CONTEXT_SEARCH_TOOL,
    GROQ_SEARCH_OPTIONS,
    SEARCH_TOOL_NAME,
    sanitizeApiContextLimit,
    withExcerpts,
    answerToolCall,
};
