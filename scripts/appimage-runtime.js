// The AppImage runtime is the small program at the start of every AppImage, so it ends up in what users run.
// The maker would take whatever the project publishes at build time; this pins one release and checks it.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const RUNTIME = {
    url: 'https://github.com/AppImage/type2-runtime/releases/download/20251108/runtime-x86_64',
    sha256: '2fca8b443c92510f1483a883f60061ad09b46b978b2631c807cd873a47ec260d',
};
const RUNTIME_PATH = path.join(__dirname, '..', 'out', 'appimage-runtime', 'runtime-x86_64');

const sha256Of = data => crypto.createHash('sha256').update(data).digest('hex');

/** Puts the checked runtime at `destination`. Throws, and writes nothing, when the download is not that file. */
async function fetchAppImageRuntime({ destination = RUNTIME_PATH, runtime = RUNTIME, fetchImpl = fetch } = {}) {
    if (fs.existsSync(destination) && sha256Of(fs.readFileSync(destination)) === runtime.sha256) {
        return destination;
    }

    const response = await fetchImpl(runtime.url);
    if (!response.ok) {
        throw new Error(`Could not download the AppImage runtime: ${response.status}`);
    }
    const data = Buffer.from(await response.arrayBuffer());
    const actual = sha256Of(data);
    if (actual !== runtime.sha256) {
        throw new Error(`The AppImage runtime has checksum ${actual}, expected ${runtime.sha256}`);
    }

    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, data);
    return destination;
}

module.exports = { RUNTIME, RUNTIME_PATH, fetchAppImageRuntime };
