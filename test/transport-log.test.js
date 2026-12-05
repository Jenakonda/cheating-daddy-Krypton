// Diagnostic logs are written only on request, leave out audio and follow the retention period.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-logs-'));
os.homedir = () => home;
const storage = require('../src/storage');
const { startTransportLog, logTransportEvent, closeTransportLog } = require('../src/utils/transportLogger');

const logs = () => path.join(storage.getConfigDir(), 'logs');
const files = () => (fs.existsSync(logs()) ? fs.readdirSync(logs()) : []);

test.after(() => fs.rmSync(home, { recursive: true, force: true }));

test('nothing is written unless the logs are turned on', () => {
    storage.initializeStorage();
    startTransportLog('1000');
    logTransportEvent('spoken', { text: 'private words' });
    closeTransportLog();
    assert.deepEqual(files(), []);
});

test('a log keeps the words and leaves out the audio', async () => {
    storage.initializeStorage();
    storage.updatePreference('diagnosticLogsEnabled', true);
    startTransportLog('2000');
    const audio = 'QUJD'.repeat(500);
    logTransportEvent('gemini.live.message', {
        serverContent: {
            modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: audio } }] },
            outputTranscription: { text: 'an answer' },
        },
    });
    closeTransportLog();
    const file = path.join(logs(), '2000.json');
    const events = () => JSON.parse(fs.readFileSync(file, 'utf8'));
    // The stream is closed in the background
    for (let i = 0; i < 100; i++) {
        try {
            if (events().at(-1).type === 'session.closed') break;
        } catch {
            // not written out yet
        }
        await new Promise(resolve => setTimeout(resolve, 20));
    }
    const message = events().find(event => event.type === 'gemini.live.message').data.serverContent;
    assert.equal(message.outputTranscription.text, 'an answer');
    assert.equal(message.modelTurn.parts[0].inlineData.data, '[2000 characters of audio]');
});

test('the retention period removes old logs as well as old sessions', () => {
    storage.initializeStorage();
    fs.mkdirSync(logs(), { recursive: true });
    const recent = String(Date.now());
    for (const id of ['1000', recent]) fs.writeFileSync(path.join(logs(), `${id}.json`), '[]');

    storage.updatePreference('historyRetentionDays', 0);
    storage.pruneHistory();
    assert.ok(files().includes('1000.json'));

    storage.updatePreference('historyRetentionDays', 7);
    storage.pruneHistory();
    assert.ok(!files().includes('1000.json'));
    assert.ok(files().includes(`${recent}.json`));
});
