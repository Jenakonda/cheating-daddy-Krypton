// Teleprompter logic: saved scripts, settings, text layout and scroll timing. No Electron imports, so it can be
// tested in Node.

const MAX_SCRIPTS = 50;
const MAX_TITLE_LENGTH = 100;
const MAX_TEXT_LENGTH = 200000;

const LIMITS = Object.freeze({
    wpm: { min: 60, max: 220, step: 10 },
    fontSize: { min: 20, max: 72, step: 4 },
    width: { min: 40, max: 100, step: 10 },
});

const DEFAULT_SETTINGS = Object.freeze({ mode: 'auto', wpm: 130, fontSize: 32, width: 80, countdown: true });

const ID_PATTERN = /^[a-z0-9-]{1,40}$/i;

function clamp(value, { min, max }, fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, Math.round(number))) : fallback;
}

function sanitizeSettings(value) {
    const source = value && typeof value === 'object' ? value : {};
    return {
        mode: source.mode === 'manual' ? 'manual' : 'auto',
        wpm: clamp(source.wpm, LIMITS.wpm, DEFAULT_SETTINGS.wpm),
        fontSize: clamp(source.fontSize, LIMITS.fontSize, DEFAULT_SETTINGS.fontSize),
        width: clamp(source.width, LIMITS.width, DEFAULT_SETTINGS.width),
        countdown: source.countdown !== false,
    };
}

const cleanText = value =>
    String(value ?? '')
        .replace(/\r\n?/g, '\n')
        .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
        .slice(0, MAX_TEXT_LENGTH);

/** Saved scripts as the app may trust them: known fields only, unique ids, limited in size and number. */
function sanitizeScripts(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const scripts = [];
    for (const item of list) {
        if (scripts.length >= MAX_SCRIPTS) break;
        if (!item || typeof item !== 'object' || !ID_PATTERN.test(item.id) || seen.has(item.id)) continue;
        seen.add(item.id);
        scripts.push({
            id: item.id,
            title: String(item.title ?? '')
                .replace(/[\u0000-\u001f\u007f]+/g, ' ')
                .slice(0, MAX_TITLE_LENGTH),
            text: cleanText(item.text),
            updatedAt: Number(item.updatedAt) > 0 ? Number(item.updatedAt) : 0,
        });
    }
    return scripts;
}

// A line that is only [something] is a note for the speaker, such as a slide number: shown dimmed, not read aloud
const isMarker = line => /^\[[^\[\]]*\]$/.test(line);

const countWords = text => (String(text ?? '').match(/[\p{L}\p{N}]+(?:['’ʼ\-.,][\p{L}\p{N}]+)*/gu) || []).length;

/** The text as the player shows it: one block per line, with empty lines kept as one gap. */
function splitBlocks(text) {
    const blocks = [];
    for (const raw of cleanText(text).split('\n')) {
        const line = raw.trim();
        if (!line) {
            if (blocks.length > 0 && blocks.at(-1).type !== 'gap') blocks.push({ type: 'gap', text: '' });
        } else {
            blocks.push({ type: isMarker(line) ? 'marker' : 'text', text: line });
        }
    }
    while (blocks.at(-1)?.type === 'gap') blocks.pop();
    return blocks;
}

/** Words that are read aloud: markers do not count. */
function spokenWords(text) {
    return splitBlocks(text).reduce((total, block) => total + (block.type === 'text' ? countWords(block.text) : 0), 0);
}

function readingSeconds(words, wpm) {
    return words > 0 && wpm > 0 ? (words / wpm) * 60 : 0;
}

function formatClock(seconds) {
    const total = Math.max(0, Math.ceil(Number(seconds) || 0));
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Pixels per second that carry `distance` pixels of text past the reading line at the chosen pace. */
function scrollSpeed(distance, words, wpm) {
    const seconds = readingSeconds(words, wpm);
    return seconds > 0 && distance > 0 ? distance / seconds : 0;
}

/**
 * Script text from an imported file. A presentation with speaker notes gives its notes, one marker per slide;
 * any other file gives its text. `file` is what extractFileContent returned.
 */
function scriptFromFile(extension, file) {
    if (String(extension).toLowerCase() === '.pptx') {
        const noted = (file?.sections || []).filter(section => section.notes);
        if (noted.length > 0) {
            const text = noted.map(section => `[${section.heading}]\n${section.notes}`).join('\n\n');
            return { text: cleanText(text), source: 'notes' };
        }
        return { text: cleanText(file?.text), source: 'slides' };
    }
    return { text: cleanText(file?.text), source: 'text' };
}

module.exports = {
    MAX_SCRIPTS,
    MAX_TITLE_LENGTH,
    MAX_TEXT_LENGTH,
    LIMITS,
    DEFAULT_SETTINGS,
    sanitizeSettings,
    sanitizeScripts,
    splitBlocks,
    countWords,
    spokenWords,
    readingSeconds,
    formatClock,
    scrollSpeed,
    scriptFromFile,
};
