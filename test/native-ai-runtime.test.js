const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const {
    getBinaryRelease,
    extractArchive,
    nativeEnvironment,
    windowsPowerShellEnvironment,
    startNativeServer,
    waitForServer,
} = require('../src/utils/native-ai-runtime');

const releaseFor = (type, platform, vulkan = false) => getBinaryRelease(type, { platform, arch: 'x64', vulkan });

test('Windows and Linux each get their own pinned downloads', () => {
    for (const type of ['llama', 'whisper']) {
        const windows = releaseFor(type, 'win32');
        const linux = releaseFor(type, 'linux');

        assert.match(windows.sha256, /^[0-9a-f]{64}$/);
        assert.match(linux.sha256, /^[0-9a-f]{64}$/);
        assert.match(linux.archiveUrl, /^https:\/\/github\.com\/ggml-org\/.+ubuntu.*x64\.tar\.gz$/);
        assert.ok(linux.archiveFilename.endsWith('.tar.gz'));
        assert.equal(linux.executableName, `${type}-server`);
    }
});

test('Linux uses the Vulkan build of the Llama server only where Vulkan is installed', () => {
    const cpu = releaseFor('llama', 'linux', false);
    const gpu = releaseFor('llama', 'linux', true);

    assert.doesNotMatch(cpu.archiveUrl, /vulkan/);
    assert.match(gpu.archiveUrl, /vulkan/);
    assert.match(gpu.sha256, /^[0-9a-f]{64}$/);
    // The two builds must not unpack into the same folder
    assert.notEqual(gpu.extractDir, cpu.extractDir);
    assert.notEqual(gpu.archiveFilename, cpu.archiveFilename);
    // There is no such build of Whisper
    assert.deepEqual(releaseFor('whisper', 'linux', true), releaseFor('whisper', 'linux', false));
});

test('systems without a build are reported by name', () => {
    assert.throws(() => getBinaryRelease('llama', { platform: 'linux', arch: 'arm64', vulkan: false }), /linux\/arm64/);
    assert.throws(() => getBinaryRelease('whisper', { platform: 'darwin', arch: 'x64', vulkan: false }), /darwin\/x64/);
});

test('on Linux the server finds the libraries shipped next to it', () => {
    const executable = path.join('opt', 'whisper', 'whisper-server');
    const folder = path.dirname(executable);

    assert.equal(nativeEnvironment(executable, { HOME: '/home/a' }, 'linux').LD_LIBRARY_PATH, folder);
    assert.equal(nativeEnvironment(executable, { LD_LIBRARY_PATH: '/usr/local/lib' }, 'linux').LD_LIBRARY_PATH, `${folder}:/usr/local/lib`);
    assert.deepEqual(nativeEnvironment(executable, { HOME: 'C:\\Users\\a' }, 'win32'), { HOME: 'C:\\Users\\a' });
});

// Packs one file the way this system's releases are packed
function makeArchive(folder) {
    fs.mkdirSync(path.join(folder, 'packed'));
    fs.writeFileSync(path.join(folder, 'packed', 'program'), 'content');

    if (process.platform === 'win32') {
        const archive = path.join(folder, 'release.zip');
        execFileSync(
            'powershell.exe',
            ['-NoProfile', '-NonInteractive', '-Command', 'Compress-Archive -Path $env:CD_SRC -DestinationPath $env:CD_DST'],
            { env: { ...windowsPowerShellEnvironment(process.env), CD_SRC: path.join(folder, 'packed'), CD_DST: archive } }
        );
        return archive;
    }

    const archive = path.join(folder, 'release.tar.gz');
    execFileSync('tar', ['-czf', archive, '-C', folder, 'packed']);
    return archive;
}

// The abort signal is optional: WhisperSttEngine.start hands over null when its caller has none
test('a downloaded release is unpacked when there is no abort signal', async t => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-extract-'));
    t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
    const destination = path.join(folder, 'unpacked');

    await extractArchive(makeArchive(folder), destination, null);

    assert.equal(fs.readFileSync(path.join(destination, 'packed', 'program'), 'utf8'), 'content');
});

test('an archive that cannot be unpacked is reported', async t => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-extract-'));
    t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
    const archive = path.join(folder, process.platform === 'win32' ? 'release.zip' : 'release.tar.gz');
    fs.writeFileSync(archive, 'not an archive');

    await assert.rejects(extractArchive(archive, path.join(folder, 'unpacked'), null));
});

test('Windows PowerShell is started without the module folders it inherited', () => {
    assert.deepEqual(windowsPowerShellEnvironment({ PSModulePath: 'C:\\a', psmodulepath: 'C:\\b', Path: 'C:\\c' }), { Path: 'C:\\c' });
});

// What happens under PowerShell 7: its Archive module shadows the system one, unpacks nothing and reports success
const notWindows = process.platform !== 'win32' && 'only Windows unpacks with PowerShell';

test('a foreign Archive module in PSModulePath is not used for unpacking', { skip: notWindows }, async t => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cd-extract-'));
    const archive = makeArchive(folder);
    const modules = path.join(folder, 'modules');
    const foreign = path.join(modules, 'Microsoft.PowerShell.Archive');
    fs.mkdirSync(foreign, { recursive: true });
    fs.writeFileSync(
        path.join(foreign, 'Microsoft.PowerShell.Archive.psm1'),
        'function Expand-Archive { param($LiteralPath, $DestinationPath, [switch]$Force) }'
    );

    const inherited = process.env.PSModulePath;
    process.env.PSModulePath = modules;
    t.after(() => {
        if (inherited === undefined) delete process.env.PSModulePath;
        else process.env.PSModulePath = inherited;
        fs.rmSync(folder, { recursive: true, force: true });
    });

    const destination = path.join(folder, 'unpacked');
    await extractArchive(archive, destination, null);

    assert.equal(fs.readFileSync(path.join(destination, 'packed', 'program'), 'utf8'), 'content');
});

test('a server that cannot start for lack of a system library says which one', async () => {
    const complaint = 'whisper-server: error while loading shared libraries: libgomp.so.1: cannot open shared object file';
    const server = startNativeServer({
        executablePath: process.execPath,
        arguments: ['-e', `process.stderr.write(${JSON.stringify(complaint)}, () => process.exit(127))`],
        name: 'Test',
    });

    await assert.rejects(waitForServer('http://127.0.0.1:9/health', server, 20000), /library libgomp\.so\.1 is missing/);
});
