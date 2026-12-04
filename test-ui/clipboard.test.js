// Copies and pastes through the real system clipboard.
const test = require('node:test');
const assert = require('node:assert/strict');

const { startApp, waitFor } = require('./harness');

// On a developer's computer the test would overwrite whatever they have copied
const skip = !process.env.CI && 'runs on CI only, because it overwrites the clipboard';

test('text is copied and a copied picture is read back as a JPEG', { timeout: 120000, skip }, async () => {
    const app = await startApp({ seed: { 'config.json': { configVersion: 1, onboarded: true, layout: 'normal' } } });
    try {
        await waitFor(() => app.evaluate('!!(window.cheatingDaddy && window.cheatingDaddy.copyText)'), { label: 'the renderer API' });
        // A virtual display has no window manager, and the page may write a picture only while it has the focus
        await app.send('Emulation.setFocusEmulationEnabled', { enabled: true });

        assert.equal(await app.evaluate(`cheatingDaddy.copyText('Copied answer: Привіт')`), true);
        assert.equal(await app.evaluate('navigator.clipboard.readText()'), 'Copied answer: Привіт');
        assert.equal(await app.evaluate('cheatingDaddy.readClipboardImage()'), null);

        await app.evaluate(`(async () => {
            const canvas = document.createElement('canvas');
            canvas.width = 1600;
            canvas.height = 900;
            const paint = canvas.getContext('2d');
            paint.fillStyle = 'teal';
            paint.fillRect(0, 0, 1600, 900);
            const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
        })()`);
        const image = await app.evaluate('cheatingDaddy.readClipboardImage()');
        assert.deepEqual([image.width, image.height], [1280, 720]);
        assert.ok(image.dataUrl.startsWith('data:image/jpeg;base64,'));
    } finally {
        await app.stop();
    }
});
