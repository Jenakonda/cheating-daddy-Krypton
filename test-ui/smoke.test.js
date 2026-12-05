const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { startApp, waitFor, sleep } = require('./harness');

const APP = "document.querySelector('cheating-daddy-app')";

const SCREENS = [
    { view: 'main', element: 'main-view', expect: 'Start Session' },
    { view: 'ai-customize', element: 'ai-customize-view', expect: 'My presets' },
    { view: 'history', element: 'history-view', expect: 'History' },
    { view: 'customize', element: 'customize-view', expect: 'Data and storage' },
    { view: 'help', element: 'help-view', expect: 'Original project' },
];

const REQUIRED_API = [
    'startCapture',
    'stopCapture',
    'sendTextMessage',
    'handleShortcut',
    'initializeCli',
    'initializeLocal',
    'initializeGemini',
    'initializeMixed',
    'listGeminiModels',
    'storage',
    'presets',
    'theme',
    'sanitizeHtml',
    'checkForUpdates',
];

test('the app starts in a fresh profile and every screen renders without errors', { timeout: 180000 }, async () => {
    const app = await startApp();
    try {
        // A new profile starts with onboarding
        await waitFor(() => app.evaluate(`${APP} && ${APP}.currentView`).then(view => view === 'onboarding'), { label: 'onboarding' });

        await app.evaluate("cheatingDaddy.storage.updateConfig('onboarded', true)");

        const api = await app.evaluate('Object.keys(window.cheatingDaddy)');
        for (const name of REQUIRED_API) {
            assert.ok(api.includes(name), `window.cheatingDaddy.${name} is missing`);
        }
        assert.equal(await app.evaluate('typeof window.captureManualScreenshot'), 'function');

        for (const screen of SCREENS) {
            await app.evaluate(`${APP}.navigate('${screen.view}')`);
            const text = await waitFor(
                async () => {
                    const content = await app.evaluate(
                        `(() => { const el = ${APP}.shadowRoot.querySelector('${screen.element}'); return el && el.shadowRoot ? el.shadowRoot.textContent : null; })()`
                    );
                    return content && content.includes(screen.expect) ? content : null;
                },
                { label: `${screen.view} screen showing "${screen.expect}"`, timeoutMs: 30000 }
            );
            assert.ok(text.length > 20);
        }

        assert.deepEqual(app.consoleErrors, [], `unexpected console errors:\n${app.consoleErrors.join('\n')}`);
    } finally {
        await app.stop();
    }
});

test('untrusted HTML and unsafe links are blocked', { timeout: 120000 }, async () => {
    const app = await startApp({ seed: { 'config.json': { configVersion: 1, onboarded: true, layout: 'normal' } } });
    try {
        await waitFor(() => app.evaluate(`!!(${APP} && window.cheatingDaddy && ${APP}.currentView)`), { label: 'the main screen' });

        // The sanitizer removes scripts, handlers and script links but keeps formatting
        const cleaned = await app.evaluate(
            `cheatingDaddy.sanitizeHtml('<img src=x onerror="window.__xss=1"><script>window.__xss=2</script><a href="javascript:window.__xss=3">a</a><b>bold</b>')`
        );
        assert.ok(!/onerror|<script|javascript:/i.test(cleaned), `sanitizer left unsafe markup: ${cleaned}`);
        assert.ok(cleaned.includes('<b>bold</b>'));

        // The CSP stops inline handlers even if markup slips through
        const ran = await app.evaluate(`(async () => {
            window.__xss = null;
            const div = document.createElement('div');
            div.innerHTML = '<img src=x onerror="window.__xss=1">';
            document.body.appendChild(div);
            await new Promise(resolve => setTimeout(resolve, 600));
            div.remove();
            return window.__xss;
        })()`);
        assert.equal(ran, null, 'an inline event handler ran');

        // Only web links can be opened through IPC
        const refused = await app.evaluate(`require('electron').ipcRenderer.invoke('open-external', 'file:///C:/Windows/notepad.exe')`);
        assert.equal(refused.success, false);
    } finally {
        await app.stop();
    }
});

test('presets and data usage work against a real profile', { timeout: 120000 }, async () => {
    const app = await startApp({ seed: { 'config.json': { configVersion: 1, onboarded: true, layout: 'normal' } } });
    try {
        await waitFor(() => app.evaluate(`!!(window.cheatingDaddy && window.cheatingDaddy.presets)`), { label: 'the renderer API' });

        const before = await app.evaluate('cheatingDaddy.presets.list().then(list => list.length)');
        await app.evaluate(
            `cheatingDaddy.presets.saveCustom([{ id: 'custom:smoke', name: 'Smoke test', basePreset: 'exam', instructions: 'Be brief.' }, { id: 'interview', name: 'Not allowed' }])`
        );
        const after = await app.evaluate('cheatingDaddy.presets.list().then(list => list.map(item => item.label))');
        assert.equal(after.length, before + 1, 'invalid presets must be dropped');
        assert.ok(after.includes('Smoke test'));

        const usage = await app.evaluate('cheatingDaddy.data.getUsage()');
        assert.equal(usage.success, true);
        assert.deepEqual(
            usage.data.map(item => item.id),
            ['history', 'models', 'binaries', 'logs', 'cli-sessions', 'teleprompter', 'context']
        );
    } finally {
        await app.stop();
    }
});

// Without a keyring (as on the Linux CI runner) the app cannot encrypt and keeps the keys as they are
const noKeyring = process.platform === 'linux' && Boolean(process.env.CI) && 'the Linux CI runner has no keyring';

test(
    'saved API keys are encrypted on disk with the operating system and still readable by the app',
    { timeout: 120000, skip: noKeyring },
    async () => {
        const app = await startApp({
            seed: {
                'config.json': { configVersion: 1, onboarded: true, layout: 'normal' },
                'credentials.json': { apiKey: 'plain-gemini-key-123', groqApiKey: 'plain-groq-key-456', cloudToken: 'old-token' },
            },
        });
        try {
            await waitFor(() => app.evaluate(`!!(window.cheatingDaddy && window.cheatingDaddy.storage)`), { label: 'the renderer API' });

            // The app reads the real values back
            assert.equal(await app.evaluate('cheatingDaddy.storage.getApiKey()'), 'plain-gemini-key-123');
            const credentials = await app.evaluate('cheatingDaddy.storage.getCredentials()');
            assert.equal(credentials.groqApiKey, 'plain-groq-key-456');
            assert.ok(!('cloudToken' in credentials));

            // On disk they are encrypted
            const onDisk = fs.readFileSync(path.join(app.configDir, 'credentials.json'), 'utf8');
            assert.ok(!onDisk.includes('plain-gemini-key-123'), 'the Gemini key is stored in clear text');
            assert.ok(!onDisk.includes('plain-groq-key-456'), 'the Groq key is stored in clear text');
            assert.ok(!onDisk.includes('old-token'));
            assert.ok(onDisk.includes('enc:v1:'));

            // A key saved from the UI is encrypted as well
            await app.evaluate(`cheatingDaddy.storage.setApiKey('another-key-789')`);
            const afterSave = fs.readFileSync(path.join(app.configDir, 'credentials.json'), 'utf8');
            assert.ok(!afterSave.includes('another-key-789'));
            assert.equal(await app.evaluate('cheatingDaddy.storage.getApiKey()'), 'another-key-789');
            assert.equal((await app.evaluate('cheatingDaddy.storage.getCredentials()')).groqApiKey, 'plain-groq-key-456');
        } finally {
            await app.stop();
        }
    }
);

test('Home suggests a better speech model and offers vocabulary hints', { timeout: 120000 }, async () => {
    const app = await startApp({ seed: { 'config.json': { configVersion: 1, onboarded: true, layout: 'normal' } } });
    try {
        const homeText = () =>
            app.evaluate(
                `(() => { const el = ${APP} && ${APP}.shadowRoot.querySelector('main-view'); return el && el.shadowRoot ? el.shadowRoot.textContent : ''; })()`
            );
        await waitFor(async () => (await homeText()).includes('Start Session'), { label: 'the Home screen' });

        // The default small model with automatic language gets a suggestion and the vocabulary field
        await app.evaluate(`(() => { const mv = ${APP}.shadowRoot.querySelector('main-view'); mv._mode = 'cli'; mv.requestUpdate(); })()`);
        await waitFor(async () => (await homeText()).includes('Switch to Large v3 Turbo'), { label: 'the model suggestion' });
        assert.ok((await homeText()).includes('Vocabulary hints'));

        // Switching the model removes the suggestion
        await app.evaluate(`${APP}.shadowRoot.querySelector('main-view')._saveWhisperModel('large-v3-turbo-q5_0')`);
        await waitFor(async () => !(await homeText()).includes('Switch to Large v3 Turbo'), { label: 'the suggestion to disappear' });

        // Vocabulary hints are saved, cleaned and limited
        await app.evaluate(`${APP}.shadowRoot.querySelector('main-view')._saveSpeechVocabulary('terabyte,\\nSQL')`);
        const saved = await app.evaluate('cheatingDaddy.storage.getPreferences().then(prefs => prefs.speechVocabulary)');
        assert.equal(saved, 'terabyte, SQL');
        await app.evaluate(`cheatingDaddy.storage.updatePreference('speechVocabulary', '${'x'.repeat(900)}')`);
        assert.equal((await app.evaluate('cheatingDaddy.storage.getPreferences().then(prefs => prefs.speechVocabulary)')).length, 400);
    } finally {
        await app.stop();
    }
});

test('a transcript line can be edited in the message box before it is sent', { timeout: 120000 }, async () => {
    const app = await startApp({ seed: { 'config.json': { configVersion: 1, onboarded: true, layout: 'normal' } } });
    try {
        await waitFor(() => app.evaluate(`!!(${APP} && ${APP}.shadowRoot.querySelector('main-view'))`), { label: 'the Home screen' });

        await app.evaluate(`(() => {
            const a = ${APP};
            a._transcript = [{ id: '1', source: 'speaker', text: 'Скільки мегабайт ви витрабайте?', ts: Date.now() }];
            a.navigate('assistant');
        })()`);
        await waitFor(() => app.evaluate(`!!${APP}.shadowRoot.querySelector('assistant-view')`), { label: 'the session screen' });
        await app.evaluate(`${APP}.shadowRoot.querySelector('assistant-view')._showTranscript = true`);

        const clicked = await waitFor(
            () =>
                app.evaluate(`(() => {
                    const view = ${APP}.shadowRoot.querySelector('assistant-view');
                    const edit = [...view.shadowRoot.querySelectorAll('.transcript-ask')].find(button => button.textContent.trim() === 'Edit');
                    if (!edit) return false;
                    edit.click();
                    return true;
                })()`),
            { label: 'the Edit button' }
        );
        assert.equal(clicked, true);

        const value = await app.evaluate(`${APP}.shadowRoot.querySelector('assistant-view').shadowRoot.querySelector('#textInput').value`);
        assert.equal(value, 'Скільки мегабайт ви витрабайте?');

        const focused = await app.evaluate(
            `${APP}.shadowRoot.querySelector('assistant-view').shadowRoot.activeElement && ${APP}.shadowRoot.querySelector('assistant-view').shadowRoot.activeElement.id`
        );
        assert.equal(focused, 'textInput');
    } finally {
        await app.stop();
    }
});

test('the Gemini models for a personal API key can be chosen on Home', { timeout: 120000 }, async () => {
    // A profile saved by 0.11.0 still holds the old default Live model
    const app = await startApp({
        seed: { 'config.json': { configVersion: 1, onboarded: true, layout: 'normal', geminiLiveModel: 'gemini-3.1-flash-live-preview' } },
    });
    try {
        const view = `${APP}.shadowRoot.querySelector('main-view')`;
        await waitFor(() => app.evaluate(`!!(${APP} && ${view})`), { label: 'the Home screen' });
        const config = () => app.evaluate('cheatingDaddy.storage.getConfig()');
        assert.equal((await config()).geminiLiveModel, 'gemini-3.8-live', 'the old default is replaced');

        await app.evaluate(`(() => { const mv = ${view}; mv._mode = 'byok'; mv.requestUpdate(); })()`);
        const select = `${view}.shadowRoot.querySelector('[data-field="screen"] select')`;
        await waitFor(() => app.evaluate(`!!${select}`), { label: 'the model list' });
        assert.equal(await app.evaluate(`${select}.value`), 'gemini-3.8-flash');

        const choose = value => app.evaluate(`(() => { const s = ${select}; s.value = '${value}'; s.dispatchEvent(new Event('change')); })()`);
        await choose('gemini-3.5-flash-lite');
        await waitFor(async () => (await config()).geminiModel === 'gemini-3.5-flash-lite', { label: 'the choice to be saved' });

        // Any other model id can be typed in
        await choose('__custom__');
        const input = `${view}.shadowRoot.querySelector('[data-field="screen"] input')`;
        await waitFor(() => app.evaluate(`!!${input}`), { label: 'the custom field' });
        await app.evaluate(`(() => { const i = ${input}; i.value = 'gemini-9-test'; i.dispatchEvent(new Event('input')); })()`);
        await waitFor(async () => (await config()).geminiModel === 'gemini-9-test', { label: 'the custom id to be saved' });

        // Gemini Live and Whisper share the vocabulary list, which is shown once wherever it is used
        const vocabulary = `${view}.shadowRoot.querySelectorAll('[data-field="speech-vocabulary"]')`;
        const fieldsIn = (mode, voice) =>
            app.evaluate(`(async () => {
                const mv = ${view};
                mv._mode = '${mode}';
                mv._mixedRoutes = { voice: '${voice}', screen: 'byok', text: 'cli' };
                mv.requestUpdate();
                await mv.updateComplete;
                return ${vocabulary}.length;
            })()`);
        assert.equal(await fieldsIn('mixed', 'byok'), 1);
        assert.equal(await fieldsIn('mixed', 'cli'), 1);
        assert.equal(await fieldsIn('byok', 'byok'), 1);
        await app.evaluate(`(() => {
            const field = ${vocabulary}[0].querySelector('textarea');
            field.value = 'SQL, terabyte';
            field.dispatchEvent(new Event('input'));
        })()`);
        await waitFor(async () => (await app.evaluate('cheatingDaddy.storage.getPreferences()')).speechVocabulary === 'SQL, terabyte', {
            label: 'the vocabulary to be saved',
        });

        // Without a key the model list explains what is missing instead of calling Google
        const listing = await app.evaluate('cheatingDaddy.listGeminiModels()');
        assert.equal(listing.success, false);
        assert.deepEqual(app.consoleErrors, [], app.consoleErrors.join('\n'));
    } finally {
        await app.stop();
    }
});

test('the mode switch offers a mixed mode and backup keys are saved encrypted', { timeout: 120000 }, async () => {
    const app = await startApp({ seed: { 'config.json': { configVersion: 1, onboarded: true, layout: 'normal' } } });
    try {
        const view = `${APP}.shadowRoot.querySelector('main-view')`;
        const find = selector => `${view}.shadowRoot.querySelector('${selector}')`;
        await waitFor(() => app.evaluate(`!!(${APP} && ${view} && ${find('[data-mode="mixed"]')})`), { label: 'the mode switch' });
        const prefs = () => app.evaluate('cheatingDaddy.storage.getPreferences()');

        await app.evaluate(`${find('[data-mode="mixed"]')}.click()`);
        await waitFor(async () => (await prefs()).providerMode === 'mixed', { label: 'the mode to be saved' });
        await waitFor(() => app.evaluate(`!!${find('[data-route="screen"] select')}`), { label: 'the routes' });
        const values = await app.evaluate(`[...${view}.shadowRoot.querySelectorAll('[data-route] select')].map(select => select.value)`);
        assert.deepEqual(values, ['byok', 'cli', 'cli']);

        await app.evaluate(
            `(() => { const s = ${find('[data-route="screen"] select')}; s.value = 'byok'; s.dispatchEvent(new Event('change')); })()`
        );
        await waitFor(async () => (await prefs()).mixedRoutes.screen === 'byok', { label: 'the route to be saved' });

        // Add two backup keys, type into them and remove the first
        const rows = `${view}.shadowRoot.querySelectorAll('[data-backups="gemini"] .key-row')`;
        const add = find('[data-backups="gemini"] .key-add');
        await app.evaluate(`${add}.click()`);
        await waitFor(() => app.evaluate(`${rows}.length === 1`), { label: 'the first key field' });
        await app.evaluate(`${add}.click()`);
        await waitFor(() => app.evaluate(`${rows}.length === 2`), { label: 'the second key field' });
        await app.evaluate(
            `[...${rows}].forEach((row, i) => { const input = row.querySelector('input'); input.value = 'backup-secret-' + (i + 1); input.dispatchEvent(new Event('input')); })`
        );
        await waitFor(() => app.evaluate(`cheatingDaddy.storage.getBackupKeys('gemini').then(keys => keys.length === 2)`), {
            label: 'both keys to be saved',
        });
        if (!noKeyring) {
            assert.ok(!fs.readFileSync(path.join(app.configDir, 'credentials.json'), 'utf8').includes('backup-secret'));
        }

        await app.evaluate(`${rows}[0].querySelector('.key-remove').click()`);
        await waitFor(() => app.evaluate(`cheatingDaddy.storage.getBackupKeys('gemini').then(keys => keys.join() === 'backup-secret-2')`), {
            label: 'the first key to be removed',
        });
        assert.equal(await app.evaluate(`${rows}[0].querySelector('input').value`), 'backup-secret-2');

        // Every mode renders
        for (const mode of ['cli', 'byok', 'local', 'mixed']) {
            await app.evaluate(`${find(`[data-mode="${mode}"]`)}.click()`);
            await waitFor(() => app.evaluate(`${find('.mode-tab.active')}.dataset.mode === '${mode}' && !!${find('.start-button')}`), {
                label: `the ${mode} mode`,
            });
        }

        // The key fields warn when the system cannot protect what is typed into them
        const warning = find('[data-field="key-protection"]');
        await app.evaluate(`${find('[data-mode="byok"]')}.click()`);
        await waitFor(() => app.evaluate(`!!${find('[data-backups="gemini"]')}`), { label: 'the key fields' });
        assert.equal(await app.evaluate(`!!${warning}`), !(await app.evaluate('cheatingDaddy.storage.areKeysProtected()')));
        for (const protectedKeys of [false, true]) {
            await app.evaluate(`(() => { const mv = ${view}; mv._keysProtected = ${protectedKeys}; return mv.updateComplete; })()`);
            assert.equal(await app.evaluate(`!!${warning}`), !protectedKeys);
        }

        // Two answers arriving at once stay apart
        const responses = await app.evaluate(`(() => {
            const a = ${APP};
            a.responses = [];
            a.addNewResponse('voice 1', 'live-1');
            a.addNewResponse('screen 1', 'cli-1');
            a.updateCurrentResponse('voice 2', 'live-1');
            a.updateCurrentResponse('screen 2', 'cli-1');
            return a.responses;
        })()`);
        assert.deepEqual(responses, ['voice 2', 'screen 2']);
        assert.deepEqual(app.consoleErrors, [], app.consoleErrors.join('\n'));
    } finally {
        await app.stop();
    }
});

test('a saved answer text size applies at start and Settings shows it in pixels', { timeout: 120000 }, async () => {
    // 'medium' is what older versions saved; the second profile has a size the user picked
    for (const [saved, expected] of [
        ['medium', 15],
        [24, 24],
    ]) {
        const app = await startApp({
            seed: { 'config.json': { configVersion: 1, onboarded: true, layout: 'normal' }, 'preferences.json': { fontSize: saved } },
        });
        try {
            const applied = () => app.evaluate(`document.documentElement.style.getPropertyValue('--response-font-size')`);
            await waitFor(async () => (await applied()) === `${expected}px`, { label: 'the saved size to apply on the Home screen' });

            await app.evaluate(`${APP}.navigate('customize')`);
            const labels = `[...${APP}.shadowRoot.querySelector('customize-view').shadowRoot.querySelectorAll('.slider-value')].map(el => el.textContent.trim())`;
            await waitFor(() => app.evaluate(`!!${APP}.shadowRoot.querySelector('customize-view') && ${labels}.includes('${expected}px')`), {
                label: 'the size in Settings',
            });

            await app.evaluate(`${APP}.navigate('assistant')`);
            await waitFor(
                () =>
                    app.evaluate(`(() => {
                        const view = ${APP}.shadowRoot.querySelector('assistant-view');
                        const box = view && view.shadowRoot.querySelector('.response-container');
                        return !!box && getComputedStyle(box).fontSize === '${expected}px';
                    })()`),
                { label: 'the answer text to use the size' }
            );
        } finally {
            await app.stop();
        }
    }
});

test('a setting that cannot be saved is reported until the message is dismissed', { timeout: 120000 }, async () => {
    const app = await startApp({ seed: { 'config.json': { configVersion: 1, onboarded: true, layout: 'normal' } } });
    try {
        await waitFor(() => app.evaluate(`!!(${APP} && ${APP}.shadowRoot.querySelector('main-view'))`), { label: 'the Home screen' });
        const notice = `${APP}.shadowRoot.querySelector('.save-error')`;
        const save = `cheatingDaddy.storage.updatePreference('audioMode', 'both')`;
        assert.equal(await app.evaluate(`!!${notice}`), false);

        // A file that cannot be read is not overwritten, so saving into it fails
        const preferences = path.join(app.configDir, 'preferences.json');
        fs.rmSync(preferences, { force: true });
        fs.mkdirSync(preferences);
        assert.equal(await app.evaluate(`(async () => (await ${save}).success)()`), false);
        await waitFor(() => app.evaluate(`!!${notice}`), { label: 'the message' });
        assert.match(await app.evaluate(`${notice}.textContent`), /Could not save your last change/);

        // Nothing may lie over the button: the window buttons at the top are close by
        const uncovered = await app.evaluate(`(() => {
            const button = ${notice}.querySelector('button');
            const box = button.getBoundingClientRect();
            const at = ${APP}.shadowRoot.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
            const bar = ${APP}.shadowRoot.querySelector('.window-controls').getBoundingClientRect();
            return at === button && box.top > bar.bottom;
        })()`);
        assert.equal(uncovered, true);

        await app.evaluate(`${notice}.querySelector('button').click()`);
        await waitFor(() => app.evaluate(`!${notice}`), { label: 'the message to go' });
    } finally {
        await app.stop();
    }
});

test('deleting all data asks for a second click', { timeout: 120000 }, async () => {
    const app = await startApp({ seed: { 'config.json': { configVersion: 1, onboarded: true, layout: 'normal' } } });
    try {
        const notes = path.join(app.configDir, 'context', 'notes.txt');
        fs.mkdirSync(path.dirname(notes), { recursive: true });
        fs.writeFileSync(notes, 'keep me');
        await waitFor(() => app.evaluate(`!!(${APP} && ${APP}.shadowRoot.querySelector('main-view'))`), { label: 'the Home screen' });
        await app.evaluate(`${APP}.navigate('customize')`);
        const view = `${APP}.shadowRoot.querySelector('customize-view')`;
        const button = `[...${view}.shadowRoot.querySelectorAll('.danger-button')].at(-1)`;
        await waitFor(() => app.evaluate(`!!(${view} && ${button})`), { label: 'Settings' });

        await app.evaluate(`${button}.click()`);
        const text = () => app.evaluate(`${button}.textContent.trim()`);
        await waitFor(async () => (await text()) === 'Click again to delete', { label: 'the confirmation' });
        assert.match(await app.evaluate(`${view}.shadowRoot.querySelector('[role="alert"]').textContent`), /context folder/);
        assert.equal(fs.readFileSync(notes, 'utf8'), 'keep me');

        await app.evaluate(`[...${view}.shadowRoot.querySelectorAll('button')].find(b => b.textContent.trim() === 'Cancel').click()`);
        await waitFor(async () => (await text()) === 'Delete all data', { label: 'the cancelled confirmation' });
        assert.equal(fs.readFileSync(notes, 'utf8'), 'keep me');
    } finally {
        await app.stop();
    }
});

test('every shortcut has a field in Settings, and the quit one can be changed there', { timeout: 120000 }, async () => {
    const app = await startApp({ seed: { 'config.json': { configVersion: 1, onboarded: true, layout: 'normal' } } });
    try {
        await waitFor(() => app.evaluate(`!!(${APP} && ${APP}.shadowRoot.querySelector('main-view'))`), { label: 'the Home screen' });
        await app.evaluate(`${APP}.navigate('customize')`);
        const view = `${APP}.shadowRoot.querySelector('customize-view')`;
        const field = `${view}.shadowRoot.querySelector('input[data-action="emergencyErase"]')`;
        await waitFor(() => app.evaluate(`!!(${view} && ${field})`), { label: 'the quit shortcut' });

        const fields = await app.evaluate(`[...${view}.shadowRoot.querySelectorAll('input[data-action]')].map(input => input.dataset.action)`);
        const defaults = await app.evaluate(`Object.keys(cheatingDaddy.keybinds.getDefaultKeybinds())`);
        assert.deepEqual(fields.sort(), defaults.sort());

        await app.evaluate(`(() => {
            const input = ${field};
            input.focus();
            input.dispatchEvent(new KeyboardEvent('keydown', { code: 'F9', key: 'F9', ctrlKey: true, altKey: true, bubbles: true }));
        })()`);
        await waitFor(async () => (await app.evaluate(`cheatingDaddy.storage.getKeybinds()`))?.emergencyErase === 'Ctrl+Alt+F9', {
            label: 'the saved shortcut',
        });
    } finally {
        await app.stop();
    }
});

test('a session is started only once, and the shortcut is checked like the button', { timeout: 120000 }, async () => {
    const app = await startApp({
        seed: {
            'config.json': { configVersion: 1, onboarded: true, layout: 'normal' },
            'preferences.json': { providerMode: 'byok' },
        },
    });
    try {
        const view = `${APP}.shadowRoot.querySelector('main-view')`;
        await waitFor(() => app.evaluate(`!!(${APP} && ${view} && ${view}._mode === 'byok')`), { label: 'the Home screen' });

        // Without a key the shortcut is refused with the same message as the button
        await app.evaluate(`(() => {
            window.__starts = 0;
            cheatingDaddy.initializeGemini = () => { window.__starts += 1; return new Promise(resolve => (window.__finish = resolve)); };
            cheatingDaddy.handleShortcut('ctrl+enter');
        })()`);
        await waitFor(() => app.evaluate(`${view}._startError.includes('Gemini API key')`), { label: 'the refusal' });
        assert.equal(await app.evaluate('window.__starts'), 0);

        await app.evaluate(`${view}._saveGeminiKey('sample-key')`);
        await app.evaluate(
            `(() => { cheatingDaddy.handleShortcut('ctrl+enter'); cheatingDaddy.handleShortcut('ctrl+enter'); ${APP}.handleStart(); })()`
        );
        await waitFor(() => app.evaluate(`window.__starts === 1 && ${view}.shadowRoot.querySelector('.start-button').disabled`), {
            label: 'a disabled Start button',
        });
        await app.evaluate(`${APP}.handleStart()`);
        assert.equal(await app.evaluate('window.__starts'), 1);

        await app.evaluate("window.__finish({ success: false, error: 'refused' })");
        await waitFor(() => app.evaluate(`!${view}.shadowRoot.querySelector('.start-button').disabled`), { label: 'Start enabled again' });
    } finally {
        await app.stop();
    }
});

test('the transcript button is shown only in sessions that fill the transcript', { timeout: 120000 }, async () => {
    const app = await startApp({ seed: { 'config.json': { configVersion: 1, onboarded: true, layout: 'normal' } } });
    try {
        await waitFor(() => app.evaluate(`!!(${APP} && ${APP}.shadowRoot.querySelector('main-view'))`), { label: 'the Home screen' });
        // Sessions start without any AI service or audio device
        await app.evaluate(`(() => {
            cheatingDaddy.initializeGemini = async () => ({ success: true });
            cheatingDaddy.initializeMixed = async () => ({ success: true });
            cheatingDaddy.initializeCli = async () => true;
            cheatingDaddy.startCapture = () => {};
        })()`);

        const view = `${APP}.shadowRoot.querySelector('assistant-view')`;
        const hasButton = async preferences => {
            for (const [key, value] of Object.entries(preferences)) {
                await app.evaluate(`cheatingDaddy.storage.updatePreference('${key}', ${JSON.stringify(value)})`);
            }
            // Kept in a variable: DevTools reports "Promise was collected" for a pending promise nothing else holds
            await app.evaluate(`window.__start = ${APP}.handleStart()`);
            await waitFor(() => app.evaluate(`!!(${view} && ${view}.shadowRoot.querySelector('.tool-btn'))`), { label: 'the session screen' });
            const found = await app.evaluate(
                `[...${view}.shadowRoot.querySelectorAll('.tool-btn')].some(button => button.textContent.trim().startsWith('Transcript'))`
            );
            await app.evaluate(`${APP}.handleClose()`);
            await waitFor(() => app.evaluate(`!!${APP}.shadowRoot.querySelector('main-view')`), { label: 'Home again' });
            return found;
        };

        assert.equal(await hasButton({ providerMode: 'byok' }), false);
        assert.equal(await hasButton({ providerMode: 'mixed', mixedRoutes: { voice: 'byok', screen: 'cli', text: 'cli' } }), false);
        assert.equal(await hasButton({ providerMode: 'mixed', mixedRoutes: { voice: 'cli', screen: 'byok', text: 'byok' } }), true);
        assert.equal(await hasButton({ providerMode: 'cli', cliWhisperEnabled: true }), true);
        assert.equal(await hasButton({ providerMode: 'cli', cliWhisperEnabled: false }), false);
        assert.deepEqual(app.consoleErrors, [], app.consoleErrors.join('\n'));
    } finally {
        await app.stop();
    }
});

test('a script can be written, scrolled by hand or by itself, and is kept', { timeout: 120000 }, async () => {
    const app = await startApp({ seed: { 'config.json': { configVersion: 1, onboarded: true, layout: 'normal' } } });
    try {
        await waitFor(() => app.evaluate(`!!(${APP} && ${APP}.shadowRoot.querySelector('main-view'))`), { label: 'the Home screen' });
        await app.evaluate(`[...${APP}.shadowRoot.querySelectorAll('.nav-item')].find(b => b.title === 'Teleprompter').click()`);
        const view = `${APP}.shadowRoot.querySelector('teleprompter-view')`;
        await waitFor(() => app.evaluate(`!!(${view} && ${view}._loaded)`), { label: 'the script list' });

        // A list that could not be read is never saved over
        await app.evaluate(
            `window.__get = cheatingDaddy.teleprompter.get; cheatingDaddy.teleprompter.get = async () => null; ${APP}.navigate('help')`
        );
        await app.evaluate(`${APP}.navigate('teleprompter')`);
        await waitFor(() => app.evaluate(`!!(${view} && ${view}._notice.includes('Could not read'))`), { label: 'the read error' });
        await app.evaluate(`${view}.shadowRoot.querySelector('.new').click()`);
        assert.equal(await app.evaluate(`${view}._scripts.length`), 0);
        await app.evaluate(`cheatingDaddy.teleprompter.get = window.__get; ${APP}.navigate('help')`);
        await app.evaluate(`${APP}.navigate('teleprompter')`);
        await waitFor(() => app.evaluate(`!!(${view} && ${view}._loaded)`), { label: 'the script list again' });

        // Starting without any text is refused
        await app.evaluate(`${view}.shadowRoot.querySelector('.new').click()`);
        await waitFor(() => app.evaluate(`!!${view}.shadowRoot.querySelector('textarea')`), { label: 'the editor' });
        await app.evaluate(`${view}.shadowRoot.querySelector('.start').click()`);
        await waitFor(() => app.evaluate(`${view}._notice.includes('Write or import')`), { label: 'the refusal' });

        await app.evaluate(`(() => {
            const root = ${view}.shadowRoot;
            const type = (selector, value) => {
                const field = root.querySelector(selector);
                field.value = value;
                field.dispatchEvent(new Event('input'));
            };
            type('.title', 'My talk');
            type('textarea', '[Slide 1]\\n' + Array.from({ length: 60 }, (_, i) => 'Line number ' + i + ' of the speech <b>x</b>').join('\\n'));
        })()`);
        const file = path.join(app.configDir, 'teleprompter', 'scripts.json');
        await waitFor(() => fs.existsSync(file) && JSON.parse(fs.readFileSync(file, 'utf8')).scripts[0]?.title === 'My talk', {
            label: 'the autosave',
        });

        await app.evaluate('cheatingDaddy.teleprompter.save({ settings: { countdown: false, wpm: 220 } })');
        await app.evaluate(
            `(async () => { const v = ${view}; v._settings = (await cheatingDaddy.teleprompter.get()).settings; await v.start(); })()`
        );
        const player = `${APP}.shadowRoot.querySelector('teleprompter-player')`;
        await waitFor(() => app.evaluate(`!!(${player} && ${player}._viewHeight > 0)`), { label: 'the player' });
        assert.equal(await app.evaluate(`${APP}.shadowRoot.querySelector('.sidebar').classList.contains('hidden')`), true);
        assert.equal(await app.evaluate(`${player}.shadowRoot.querySelectorAll('.line').length`), 60);
        assert.equal(await app.evaluate(`${player}.shadowRoot.querySelectorAll('.marker').length`), 1);
        assert.equal(await app.evaluate(`${player}.shadowRoot.querySelectorAll('.text b').length`), 0, 'text is not read as HTML');

        const top = () => app.evaluate(`${player}.shadowRoot.querySelector('.scroller').scrollTop`);
        const key = code => app.evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { code: '${code}' }))`);
        assert.equal(await top(), 0);

        // By itself: Space starts, the Ctrl+Enter shortcut stops
        await key('Space');
        await waitFor(async () => (await top()) > 10, { label: 'the text to move' });
        await app.evaluate("cheatingDaddy.handleShortcut('ctrl+enter')");
        const stopped = await top();
        await sleep(700);
        assert.equal(await top(), stopped, 'a paused script stays put');

        // A click on the text starts and stops it too, and the bar below it jumps
        const click = selector => app.evaluate(`${player}.shadowRoot.querySelector('${selector}').click()`);
        const playing = () => app.evaluate(`${player}._playing`);
        await click('.scroller');
        await waitFor(playing, { label: 'a click to start' });
        await click('.scroller');
        assert.equal(await playing(), false);
        await app.evaluate(`(() => {
            const bar = ${player}.shadowRoot.querySelector('.progress');
            const box = bar.getBoundingClientRect();
            bar.dispatchEvent(new MouseEvent('click', { clientX: box.left + box.width / 2 }));
        })()`);
        assert.ok(Math.abs((await app.evaluate(`${player}._progress`)) - 0.5) < 0.01, 'the middle of the bar is the middle of the text');
        const hint = () => app.evaluate(`${player}.shadowRoot.querySelector('.hint')?.textContent || ''`);
        assert.equal(await hint(), '', 'no hint in the middle of the text');
        await key('Home');
        await waitFor(async () => (await hint()).includes('Space or click'), { label: 'the hint at the start' });
        assert.equal(await app.evaluate(`${player}.shadowRoot.querySelector('.marker').textContent.trim()`), 'Slide 1');

        // By hand: one line at a time, and the wheel (a direct scroll) is respected
        await key('Home');
        await key('ArrowDown');
        const first = await top();
        await key('ArrowDown');
        assert.ok((await top()) > first && first > 0);
        await key('ArrowUp');
        assert.equal(await top(), first);
        await app.evaluate(`${player}.shadowRoot.querySelector('.scroller').scrollTop = 500`);
        await waitFor(() => app.evaluate(`Math.abs(${player}._position - 500) < 2`), { label: 'the wheel position' });

        await app.evaluate(`${player}.shadowRoot.querySelector('.mode-manual').click()`);
        await waitFor(() => app.evaluate(`!${player}.shadowRoot.querySelector('.play')`), { label: 'manual mode' });
        const before = await top();
        await key('Space');
        assert.ok((await top()) > before, 'Space goes to the next line in manual mode');

        // A bigger text keeps the place, and the settings are saved
        const share = () => app.evaluate(`${player}._progress`);
        const place = await share();
        await app.evaluate(`${player}.shadowRoot.querySelector('[data-setting="fontSize"] button:last-child').click()`);
        await waitFor(() => app.evaluate(`${player}.settings.fontSize === 36`), { label: 'the bigger text' });
        await sleep(300);
        assert.ok(Math.abs((await share()) - place) < 0.03);
        await waitFor(async () => (await app.evaluate('cheatingDaddy.teleprompter.get()')).settings.fontSize === 36, { label: 'saved settings' });
        assert.equal((await app.evaluate('cheatingDaddy.teleprompter.get()')).settings.mode, 'manual');

        // Back to the same script, which is deleted with a second click
        await key('Escape');
        await waitFor(() => app.evaluate(`!!(${view} && ${view}._loaded && ${view}.shadowRoot.querySelector('.delete'))`), {
            label: 'the editor again',
        });
        assert.equal(await app.evaluate(`${view}.shadowRoot.querySelector('.title').value`), 'My talk');
        await app.evaluate(
            `cheatingDaddy.teleprompter.importFile = async () => ({ success: true, title: 'Deck', text: 'From the notes', source: 'notes' })`
        );
        await app.evaluate(`${view}.shadowRoot.querySelector('.import').click()`);
        await waitFor(() => app.evaluate(`${view}._scripts.length === 2 && ${view}._notice.includes('speaker notes')`), { label: 'the import' });
        await app.evaluate(`${view}.shadowRoot.querySelector('.delete').click()`);
        await waitFor(() => app.evaluate(`${view}.shadowRoot.querySelector('.delete').textContent.includes('Click again')`), { label: 'confirm' });
        assert.equal(await app.evaluate(`${view}._scripts.length`), 2);
        await app.evaluate(`${view}.shadowRoot.querySelector('.delete').click()`);
        await waitFor(() => JSON.parse(fs.readFileSync(file, 'utf8')).scripts.length === 1, { label: 'the deletion' });

        const usage = await app.evaluate('cheatingDaddy.data.getUsage()');
        assert.ok(JSON.stringify(usage).includes('Teleprompter scripts'));
        assert.deepEqual(app.consoleErrors, [], app.consoleErrors.join('\n'));
    } finally {
        await app.stop();
    }
});
