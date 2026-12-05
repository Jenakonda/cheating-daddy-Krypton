// Pure keybind parsing, formatting, and matching helpers. No Electron imports so this module is unit-testable in Node.

const CODE_TO_ACCELERATOR = {
    Enter: 'Enter',
    NumpadEnter: 'Enter',
    Space: 'Space',
    Tab: 'Tab',
    Backspace: 'Backspace',
    Delete: 'Delete',
    Insert: 'Insert',
    Home: 'Home',
    End: 'End',
    PageUp: 'PageUp',
    PageDown: 'PageDown',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    IntlBackslash: '\\',
    Minus: '-',
    Equal: '=',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Slash: '/',
    Backquote: '`',
    Numpad0: 'num0',
    Numpad1: 'num1',
    Numpad2: 'num2',
    Numpad3: 'num3',
    Numpad4: 'num4',
    Numpad5: 'num5',
    Numpad6: 'num6',
    Numpad7: 'num7',
    Numpad8: 'num8',
    Numpad9: 'num9',
    NumpadAdd: 'numadd',
    NumpadSubtract: 'numsub',
    NumpadMultiply: 'nummult',
    NumpadDivide: 'numdiv',
    NumpadDecimal: 'numdec',
};

const IGNORED_KEYS = new Set([
    'Control',
    'Shift',
    'Alt',
    'Meta',
    'AltGraph',
    'CapsLock',
    'NumLock',
    'ScrollLock',
    'Dead',
    'Process',
    'Unidentified',
    'OS',
    'ContextMenu',
    'Fn',
]);

function getDefaultKeybinds() {
    return {
        moveUp: 'Ctrl+Up',
        moveDown: 'Ctrl+Down',
        moveLeft: 'Ctrl+Left',
        moveRight: 'Ctrl+Right',
        toggleVisibility: 'Ctrl+\\',
        toggleClickThrough: 'Ctrl+M',
        toggleMute: 'Ctrl+Shift+M',
        nextStep: 'Ctrl+Enter',
        previousResponse: 'Ctrl+[',
        nextResponse: 'Ctrl+]',
        scrollUp: 'Ctrl+Shift+Up',
        scrollDown: 'Ctrl+Shift+Down',
        emergencyErase: 'Ctrl+Shift+E',
    };
}

const MAX_ACCELERATOR_LENGTH = 64;

/** Keeps the known actions with text values, or null for "use the defaults". An empty text leaves an action unbound. */
function sanitizeKeybinds(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const result = {};
    for (const action of Object.keys(getDefaultKeybinds())) {
        if (typeof value[action] === 'string' && value[action].length <= MAX_ACCELERATOR_LENGTH) {
            result[action] = value[action];
        }
    }
    return result;
}

/**
 * Normalizes a KeyboardEvent's `code` and `key` into an Electron globalShortcut accelerator key token,
 * independent of non-Latin keyboard layouts. Returns null when the key cannot be mapped safely.
 */
function normalizeKeyToken(code = '', key = '') {
    const cleanCode = typeof code === 'string' ? code : '';
    const cleanKey = typeof key === 'string' ? key : '';

    if (cleanCode && Object.prototype.hasOwnProperty.call(CODE_TO_ACCELERATOR, cleanCode)) {
        return CODE_TO_ACCELERATOR[cleanCode];
    }

    const letterMatch = /^Key([A-Z])$/.exec(cleanCode);
    if (letterMatch) {
        return letterMatch[1];
    }

    const digitMatch = /^Digit([0-9])$/.exec(cleanCode);
    if (digitMatch) {
        return digitMatch[1];
    }

    const fnCodeMatch = /^F([1-9]|1[0-9]|2[0-4])$/.exec(cleanCode);
    if (fnCodeMatch) {
        return `F${fnCodeMatch[1]}`;
    }

    if (cleanKey === 'Enter' || cleanKey === 'Return') {
        return 'Enter';
    }
    if (cleanKey === ' ') {
        return 'Space';
    }
    if (cleanKey === '+') {
        return 'Plus';
    }

    const fnKeyMatch = /^F([1-9]|1[0-9]|2[0-4])$/i.exec(cleanKey);
    if (fnKeyMatch) {
        return `F${fnKeyMatch[1]}`;
    }

    if (/^[\x21-\x7e]$/.test(cleanKey)) {
        return cleanKey.toUpperCase();
    }

    return null;
}

/**
 * Converts a KeyboardEvent into a structured keybind recording outcome:
 * `{ status: 'cancel' | 'ignore' | 'invalid' | 'ok', accelerator?, reason? }`.
 */
function eventToAccelerator(e) {
    if (!e || typeof e !== 'object') {
        return { status: 'invalid', reason: 'Unsupported key' };
    }

    const code = typeof e.code === 'string' ? e.code : '';
    const key = typeof e.key === 'string' ? e.key : '';

    if ((code === 'Escape' || key === 'Escape') && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        return { status: 'cancel' };
    }

    if (IGNORED_KEYS.has(key) || /^(Control|Shift|Alt|Meta)(Left|Right)$/.test(code)) {
        return { status: 'ignore' };
    }

    const modifiers = [];
    if (e.ctrlKey) modifiers.push('Ctrl');
    if (e.metaKey) modifiers.push('Super');
    if (e.altKey) modifiers.push('Alt');
    if (e.shiftKey) modifiers.push('Shift');

    const mainKey = normalizeKeyToken(code, key);
    if (!mainKey) {
        return { status: 'invalid', reason: 'Unsupported key' };
    }

    return {
        status: 'ok',
        accelerator: [...modifiers, mainKey].join('+'),
    };
}

function normalizeComparisonKey(token) {
    const lower = String(token || '')
        .trim()
        .toLowerCase();
    if (lower === 'return') return 'enter';
    if (lower === 'plus') return '=';
    if (lower === 'arrowup') return 'up';
    if (lower === 'arrowdown') return 'down';
    if (lower === 'arrowleft') return 'left';
    if (lower === 'arrowright') return 'right';
    return lower;
}

/** Checks whether a DOM KeyboardEvent matches an Electron accelerator string (case-insensitive, layout-safe). */
function keyEventMatchesAccelerator(e, accelerator) {
    if (!e || typeof accelerator !== 'string' || !accelerator.trim()) {
        return false;
    }

    const parts = accelerator
        .split('+')
        .map(part => part.trim())
        .filter(Boolean);
    if (parts.length === 0) {
        return false;
    }

    const rawExpectedKey = parts.pop();
    const expectCtrl = parts.some(p => ['ctrl', 'control', 'commandorcontrol', 'cmdorctrl'].includes(p.toLowerCase()));
    const expectCmd = parts.some(p => ['cmd', 'command', 'meta', 'super'].includes(p.toLowerCase()));
    const expectAlt = parts.some(p => ['alt', 'option'].includes(p.toLowerCase()));
    const expectShift = parts.some(p => p.toLowerCase() === 'shift');

    if (Boolean(e.ctrlKey) !== expectCtrl) return false;
    if (Boolean(e.metaKey) !== expectCmd) return false;
    if (Boolean(e.altKey) !== expectAlt) return false;
    if (Boolean(e.shiftKey) !== expectShift) return false;

    const actualToken = normalizeKeyToken(e.code || '', e.key || '');
    if (!actualToken) {
        return false;
    }

    return normalizeComparisonKey(actualToken) === normalizeComparisonKey(rawExpectedKey);
}

/** Finds actions sharing the same non-empty accelerator (case-insensitive). */
function findDuplicateKeybinds(keybinds) {
    const byAccel = new Map();
    for (const [action, raw] of Object.entries(keybinds || {})) {
        const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
        if (!normalized) continue;
        if (!byAccel.has(normalized)) {
            byAccel.set(normalized, []);
        }
        byAccel.get(normalized).push(action);
    }

    const duplicates = {};
    for (const actions of byAccel.values()) {
        if (actions.length > 1) {
            for (const action of actions) {
                duplicates[action] = actions.filter(other => other !== action);
            }
        }
    }
    return duplicates;
}

module.exports = {
    sanitizeKeybinds,
    CODE_TO_ACCELERATOR,
    IGNORED_KEYS,
    getDefaultKeybinds,
    normalizeKeyToken,
    eventToAccelerator,
    keyEventMatchesAccelerator,
    findDuplicateKeybinds,
};
