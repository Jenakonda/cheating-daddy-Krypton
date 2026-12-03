const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const prompter = require('../src/utils/teleprompter');

test('settings stay within their limits and unknown values fall back to the defaults', () => {
    const { sanitizeSettings, DEFAULT_SETTINGS } = prompter;
    assert.deepEqual(sanitizeSettings(undefined), DEFAULT_SETTINGS);
    assert.deepEqual(sanitizeSettings({ mode: 'manual', wpm: 999, fontSize: 1, width: '70', countdown: false, extra: 1 }), {
        mode: 'manual',
        wpm: 220,
        fontSize: 20,
        width: 70,
        countdown: false,
    });
    assert.equal(sanitizeSettings({ mode: 'fast', wpm: 'x' }).mode, 'auto');
    assert.equal(sanitizeSettings({ wpm: 'x' }).wpm, 130);
});

test('saved scripts keep only safe values, with unique ids and a limited number', () => {
    const { sanitizeScripts, MAX_SCRIPTS, MAX_TEXT_LENGTH } = prompter;
    const [first, ...rest] = sanitizeScripts([
        { id: 'a-1', title: 'Мій\nвиступ', text: 'one\r\ntwo\u0007', updatedAt: 5, other: true },
        { id: 'a-1', title: 'duplicate', text: '' },
        { id: '../evil', title: 'x', text: '' },
        null,
        'text',
    ]);
    assert.deepEqual(first, { id: 'a-1', title: 'Мій виступ', text: 'one\ntwo', updatedAt: 5 });
    assert.deepEqual(rest, []);
    assert.equal(sanitizeScripts('nothing').length, 0);
    const many = Array.from({ length: 80 }, (_, index) => ({ id: `s${index}`, text: 'x'.repeat(MAX_TEXT_LENGTH + 10) }));
    const kept = sanitizeScripts(many);
    assert.equal(kept.length, MAX_SCRIPTS);
    assert.equal(kept[0].text.length, MAX_TEXT_LENGTH);
});

test('text is split into lines, notes in brackets and gaps, and only spoken words are counted', () => {
    const { splitBlocks, spokenWords, countWords } = prompter;
    const text = '\n[Slide 1]\nДоброго дня, шановна комісіє!\n\n\n  Ім’я та e-mail: 3.5 разів.  \n\n';
    assert.deepEqual(
        splitBlocks(text).map(block => [block.type, block.text]),
        [
            ['marker', '[Slide 1]'],
            ['text', 'Доброго дня, шановна комісіє!'],
            ['gap', ''],
            ['text', 'Ім’я та e-mail: 3.5 разів.'],
        ]
    );
    assert.equal(spokenWords(text), 4 + 5);
    assert.equal(countWords('— … !'), 0);
    assert.deepEqual(splitBlocks(''), []);
});

test('the scroll speed carries the text past the reading line at the chosen pace', () => {
    const { readingSeconds, scrollSpeed, formatClock } = prompter;
    assert.equal(readingSeconds(260, 130), 120);
    assert.equal(scrollSpeed(1200, 260, 130), 10);
    assert.equal(scrollSpeed(1200, 0, 130), 0);
    assert.equal(scrollSpeed(0, 260, 130), 0);
    assert.equal(formatClock(0), '0:00');
    assert.equal(formatClock(61.2), '1:02');
    assert.equal(formatClock(-3), '0:00');
});

test('a presentation gives its speaker notes, and its slides when it has none', () => {
    const { scriptFromFile } = prompter;
    const sections = [
        { heading: 'Slide 1', text: 'Title\nNotes: Say hello', notes: 'Say hello' },
        { heading: 'Slide 2', text: 'Chart', notes: '' },
        { heading: 'Slide 3', text: 'Notes: Say bye', notes: 'Say bye' },
    ];
    assert.deepEqual(scriptFromFile('.PPTX', { text: 'all', sections }), {
        text: '[Slide 1]\nSay hello\n\n[Slide 3]\nSay bye',
        source: 'notes',
    });
    assert.deepEqual(scriptFromFile('.pptx', { text: 'slide text', sections: [{ heading: 'Slide 1', text: 'slide text', notes: '' }] }), {
        text: 'slide text',
        source: 'slides',
    });
    assert.deepEqual(scriptFromFile('.txt', { text: 'a\r\nb' }), { text: 'a\nb', source: 'text' });
});

test('scripts and settings are saved apart, kept when damaged, and can be cleared as their own data', () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-prompter-'));
    const originalHomedir = os.homedir;
    os.homedir = () => home;
    try {
        const storage = require('../src/storage');
        storage.initializeStorage();
        assert.deepEqual(storage.getTeleprompter(), { scripts: [], settings: prompter.DEFAULT_SETTINGS });

        storage.saveTeleprompter({ scripts: [{ id: 'a', title: 'Talk', text: 'hello', updatedAt: 1 }] });
        storage.saveTeleprompter({ settings: { wpm: 90 } });
        const saved = storage.getTeleprompter();
        assert.equal(saved.scripts[0].title, 'Talk', 'saving settings keeps the scripts');
        assert.equal(saved.settings.wpm, 90);
        assert.equal(saved.settings.fontSize, 32);

        const usage = storage.getDataUsage().find(item => item.id === 'teleprompter');
        assert.ok(usage.clearable && usage.bytes > 0);

        const file = path.join(storage.getConfigDir(), 'teleprompter', 'scripts.json');
        fs.writeFileSync(file, '{ broken');
        assert.throws(() => storage.getTeleprompter(), 'an unreadable file is not taken for an empty list');
        assert.throws(() => storage.saveTeleprompter({ settings: { wpm: 100 } }));
        assert.equal(fs.readFileSync(file, 'utf8'), '{ broken');
        storage.initializeStorage();
        assert.ok(fs.readdirSync(path.dirname(file)).some(name => name.startsWith('scripts.json.damaged-')));
        assert.deepEqual(storage.getTeleprompter().scripts, []);

        storage.saveTeleprompter({ scripts: [{ id: 'b', text: 'x' }] });
        assert.equal(storage.clearDataCategory('teleprompter').success, true);
        assert.deepEqual(storage.getTeleprompter().scripts, []);
    } finally {
        os.homedir = originalHomedir;
        fs.rmSync(home, { recursive: true, force: true });
    }
});
