const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { getBinaryRelease, nativeEnvironment } = require('../src/utils/native-ai-runtime');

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
