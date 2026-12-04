const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { RUNTIME, fetchAppImageRuntime } = require('../scripts/appimage-runtime');

const CONTENT = Buffer.from('stand-in runtime');
const runtime = { url: 'https://example.invalid/runtime', sha256: crypto.createHash('sha256').update(CONTENT).digest('hex') };
const answering =
    (body, ok = true) =>
    async () => ({ ok, status: ok ? 200 : 404, arrayBuffer: async () => body });

test('the AppImage runtime is a dated release with a checksum', () => {
    assert.match(RUNTIME.url, /\/releases\/download\/\d{8}\//, 'not the moving "continuous" release');
    assert.match(RUNTIME.sha256, /^[0-9a-f]{64}$/);
});

test('only the expected AppImage runtime is kept, and it is not downloaded twice', async () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-runtime-'));
    try {
        const destination = path.join(folder, 'cache', 'runtime');

        await assert.rejects(fetchAppImageRuntime({ destination, runtime, fetchImpl: answering(Buffer.from('something else')) }), /checksum/);
        await assert.rejects(fetchAppImageRuntime({ destination, runtime, fetchImpl: answering(CONTENT, false) }), /404/);
        assert.equal(fs.existsSync(destination), false);

        await fetchAppImageRuntime({ destination, runtime, fetchImpl: answering(CONTENT) });
        assert.deepEqual(fs.readFileSync(destination), CONTENT);

        const offline = async () => assert.fail('downloaded again');
        assert.equal(await fetchAppImageRuntime({ destination, runtime, fetchImpl: offline }), destination);

        // A damaged copy is replaced
        fs.writeFileSync(destination, 'damaged');
        await fetchAppImageRuntime({ destination, runtime, fetchImpl: answering(CONTENT) });
        assert.deepEqual(fs.readFileSync(destination), CONTENT);
    } finally {
        fs.rmSync(folder, { recursive: true, force: true });
    }
});
