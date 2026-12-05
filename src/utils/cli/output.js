// Reading what the CLIs print: their stream lines and their errors.

function classifyCliError(message, exitCode = null) {
    const text = String(message || '').trim() || (exitCode !== null ? `CLI exited with code ${exitCode}` : 'Unknown CLI error');

    if (/rate\s*limit|usage\s*limit|quota|too many requests|\b429\b|capacity|exhausted|limit\s*reached|overloaded|try again later/i.test(text)) {
        return { code: 'RATE_LIMIT', message: text, fallbackRecommended: true };
    }

    if (
        /not logged in|please log in|login required|unauthorized|\b401\b|invalid.*auth|authentication\s*(failed|required|error)|credentials/i.test(
            text
        )
    ) {
        return { code: 'AUTH_REQUIRED', message: text, fallbackRecommended: true };
    }

    if (/enoent|not found|not recognized|cannot find/i.test(text)) {
        return { code: 'NOT_INSTALLED', message: text, fallbackRecommended: true };
    }

    if (/timed?\s*out|timeout/i.test(text)) {
        return { code: 'TIMEOUT', message: text, fallbackRecommended: true };
    }

    return { code: 'EXECUTION_ERROR', message: text, fallbackRecommended: true };
}

function extractTextFromContentArray(content) {
    if (typeof content === 'string') {
        return content;
    }
    if (!Array.isArray(content)) {
        return '';
    }
    return content
        .filter(block => block && block.type === 'text' && typeof block.text === 'string')
        .map(block => block.text)
        .join('');
}

function parseClaudeStreamLine(line) {
    const trimmed = typeof line === 'string' ? line.trim() : '';
    if (!trimmed) {
        return null;
    }

    let event;
    try {
        event = JSON.parse(trimmed);
    } catch {
        return null;
    }

    if (!event || typeof event !== 'object') {
        return null;
    }

    if (event.type === 'system') {
        return {
            type: 'init',
            sessionId: event.session_id || null,
            raw: event,
        };
    }

    if (event.type === 'stream_event' && event.event) {
        const inner = event.event;
        if (inner.type === 'content_block_delta' && inner.delta?.type === 'text_delta' && typeof inner.delta.text === 'string') {
            return {
                type: 'delta',
                text: inner.delta.text,
                sessionId: event.session_id || null,
                raw: event,
            };
        }
        return {
            type: 'stream_meta',
            sessionId: event.session_id || null,
            raw: event,
        };
    }

    if (event.type === 'assistant') {
        const text = extractTextFromContentArray(event.message?.content ?? event.content);
        return {
            type: 'assistant',
            text,
            sessionId: event.session_id || null,
            raw: event,
        };
    }

    if (event.type === 'result') {
        const errorText = Array.isArray(event.errors) ? event.errors.join('; ') : event.error || '';
        const isError = Boolean(event.is_error || event.subtype === 'error');
        return {
            type: 'result',
            isError,
            text: typeof event.result === 'string' ? event.result : '',
            errorMessage: isError ? errorText || (typeof event.result === 'string' ? event.result : 'Claude CLI error') : null,
            sessionId: event.session_id || null,
            raw: event,
        };
    }

    if (event.type === 'error') {
        return {
            type: 'error',
            errorMessage: event.error?.message || event.message || 'Claude CLI error',
            raw: event,
        };
    }

    return {
        type: 'unknown',
        raw: event,
    };
}

function parseGeminiStreamLine(line) {
    const trimmed = typeof line === 'string' ? line.trim() : '';
    if (!trimmed) {
        return null;
    }

    let event;
    try {
        event = JSON.parse(trimmed);
    } catch {
        return null;
    }

    if (!event || typeof event !== 'object') {
        return null;
    }

    if (event.type === 'init') {
        return {
            type: 'init',
            sessionId: event.session_id || null,
            model: event.model || null,
            raw: event,
        };
    }

    if (event.type === 'message') {
        if (event.role === 'assistant') {
            return {
                type: 'message',
                role: 'assistant',
                text: typeof event.content === 'string' ? event.content : '',
                delta: Boolean(event.delta),
                raw: event,
            };
        }
        return {
            type: 'message',
            role: event.role || 'user',
            text: typeof event.content === 'string' ? event.content : '',
            delta: false,
            raw: event,
        };
    }

    if (event.type === 'error') {
        return {
            type: 'error',
            errorMessage: event.message || event.error?.message || 'Gemini CLI error',
            raw: event,
        };
    }

    if (event.type === 'result') {
        const isError = event.status === 'error' || Boolean(event.error);
        return {
            type: 'result',
            isError,
            text: typeof event.response === 'string' ? event.response : '',
            errorMessage: isError ? event.error?.message || event.message || 'Gemini CLI failed' : null,
            stats: event.stats || null,
            raw: event,
        };
    }

    return {
        type: 'unknown',
        raw: event,
    };
}

function normalizeAgyModel(model) {
    if (typeof model !== 'string') {
        return 'gemini-4-hydrogen-low';
    }
    const trimmed = model.trim();
    if (!trimmed) {
        return 'gemini-4-hydrogen-low';
    }
    const legacyMapping = {
        'gemini-2.5-flash': 'gemini-4-hydrogen-low',
        'gemini-2.5-pro': 'gemini-4-hydrogen-medium',
    };
    return legacyMapping[trimmed] || trimmed;
}

function parseAgyStreamLine(line) {
    const trimmed = typeof line === 'string' ? line.trim() : '';
    if (!trimmed) {
        return null;
    }

    let obj;
    try {
        obj = JSON.parse(trimmed);
    } catch {
        return null;
    }

    if (!obj || typeof obj !== 'object') {
        return null;
    }

    if (obj.event === 'init') {
        return {
            type: 'init',
            sessionId: obj.conversation_id || null,
            model: obj.init?.model || null,
            raw: obj,
        };
    }

    if (obj.event === 'step_update') {
        const update = obj.step_update || {};
        if (update.step_type === 'agent_response' && typeof update.text_delta === 'string' && update.text_delta.length > 0) {
            return {
                type: 'delta',
                text: update.text_delta,
                sessionId: update.conversation_id || null,
                raw: obj,
            };
        }
        return {
            type: 'step_meta',
            sessionId: update.conversation_id || null,
            raw: obj,
        };
    }

    if (obj.event === 'result') {
        const result = obj.result || {};
        const isError = result.status === 'ERROR' || result.finished_reason === 'error' || Boolean(result.error);
        return {
            type: 'result',
            isError,
            text: typeof result.response === 'string' ? result.response : '',
            errorMessage: isError ? result.error || result.response || 'Antigravity CLI error' : null,
            sessionId: result.conversation_id || null,
            raw: obj,
        };
    }

    return {
        type: 'unknown',
        raw: obj,
    };
}

module.exports = { classifyCliError, parseClaudeStreamLine, parseGeminiStreamLine, normalizeAgyModel, parseAgyStreamLine };
