const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { checkCliStatus, checkAllCliStatuses } = require('../src/utils/cli-runners');

// Everything the status check reads from the computer is pointed at a temporary folder
const ENV_NAMES = ['HOME', 'USERPROFILE', 'APPDATA', 'ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'GEMINI_API_KEY', 'GOOGLE_API_KEY'];

// A stand-in for the CLI: it prints what the test asks for
const MOCK_CLI = `
if (process.argv.includes('--version')) {
    process.stdout.write('\\n9.9.9 (mock)\\nsecond line\\n');
    process.exit(0);
}
process.stdout.write(process.env.MOCK_STDOUT || '');
if (process.env.MOCK_SAW_KEY_FILE) {
    require('fs').writeFileSync(process.env.MOCK_SAW_KEY_FILE, String(Boolean(process.env.ANTHROPIC_API_KEY)));
}
process.exitCode = Number(process.env.MOCK_EXIT || 0);
`;

function setUp(t, { stdout = '', exit = 0, env = {} } = {}) {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-status-'));
    const names = [...ENV_NAMES, 'MOCK_STDOUT', 'MOCK_EXIT', 'MOCK_SAW_KEY_FILE'];
    const saved = Object.fromEntries(names.map(name => [name, process.env[name]]));
    for (const name of names) delete process.env[name];
    Object.assign(process.env, {
        HOME: home,
        USERPROFILE: home,
        APPDATA: path.join(home, 'AppData', 'Roaming'),
        MOCK_STDOUT: stdout,
        MOCK_EXIT: String(exit),
        ...env,
    });
    t.after(() => {
        for (const [name, value] of Object.entries(saved)) {
            if (value === undefined) delete process.env[name];
            else process.env[name] = value;
        }
        fs.rmSync(home, { recursive: true, force: true });
    });

    const write = (relative, content = '{"token":"not-a-real-one"}') => {
        const file = path.join(home, relative);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
        return file;
    };
    const cli = name => write(path.join('bin', name), MOCK_CLI);
    return { home, write, cli };
}

const auth = status => [status.authStatus, status.authDetail];

test('a CLI that is not there is reported as missing', async t => {
    const { home } = setUp(t, { env: { GOOGLE_API_KEY: 'test-value' } });
    const missing = path.join(home, 'nowhere', 'claude.js');

    const claude = await checkCliStatus('claude', missing);
    assert.deepEqual(
        [claude.installed, claude.authStatus, claude.version, claude.resolvedPath, claude.source, claude.engine],
        [false, 'missing', null, null, 'custom', 'claude']
    );
    assert.match(claude.authDetail, /Executable not found/);
    assert.equal(claude.hostApiKeyDetected, false);
    assert.equal((await checkCliStatus('gemini', missing)).hostApiKeyDetected, true);
});

test('Claude: the version and the JSON answer of auth status', async t => {
    const { cli, home } = setUp(t, { stdout: JSON.stringify({ loggedIn: true, subscriptionType: 'max' }) });
    const keySeen = path.join(home, 'key-seen.txt');
    process.env.ANTHROPIC_API_KEY = 'test-value';
    process.env.MOCK_SAW_KEY_FILE = keySeen;
    const binary = cli('mock-claude.js');

    const status = await checkCliStatus('claude', binary);
    assert.deepEqual(status, {
        provider: 'claude',
        engine: 'claude',
        installed: true,
        resolvedPath: binary,
        source: 'custom',
        version: '9.9.9 (mock)',
        authStatus: 'authenticated',
        authDetail: 'Signed in (max)',
        hostApiKeyDetected: true,
    });
    // The check uses the subscription, so an API key of the computer is not handed to the CLI
    assert.equal(fs.readFileSync(keySeen, 'utf8'), 'false');
});

test('Claude: signed in without a plan name, and signed out', async t => {
    const { cli } = setUp(t, { stdout: '{"loggedIn": true}' });
    const binary = cli('mock-claude.js');
    assert.deepEqual(auth(await checkCliStatus('claude', binary)), ['authenticated', 'Signed in to Claude']);

    process.env.MOCK_STDOUT = '{"loggedIn": false}';
    process.env.MOCK_EXIT = '1';
    assert.deepEqual(auth(await checkCliStatus('claude', binary)), ['unauthenticated', 'Run `claude` to sign in']);
});

test('Claude: a text answer is read when it is not JSON', async t => {
    const { cli, write } = setUp(t, { stdout: 'You are not logged in.' });
    const binary = cli('mock-claude.js');
    write(path.join('.claude', '.credentials.json'));
    // What the CLI says wins over files that are still there
    assert.deepEqual(auth(await checkCliStatus('claude', binary)), ['unauthenticated', 'Run `claude` in terminal to sign in']);

    process.env.MOCK_STDOUT = 'Logged in with a Claude Pro plan';
    assert.deepEqual(auth(await checkCliStatus('claude', binary)), ['authenticated', 'Signed in to Claude']);

    // The same words from a failed command do not count: the files decide
    process.env.MOCK_EXIT = '1';
    assert.deepEqual(auth(await checkCliStatus('claude', binary)), ['authenticated', 'Claude credentials found']);
});

test('Claude: without an answer the files in the home folder decide', async t => {
    const { cli, write, home } = setUp(t);
    const binary = cli('mock-claude.js');
    assert.deepEqual(auth(await checkCliStatus('claude', binary)), ['unauthenticated', 'Run `claude` in terminal to sign in']);

    write(path.join('.claude', '.credentials.json'), '{}');
    assert.equal((await checkCliStatus('claude', binary)).authStatus, 'unauthenticated', 'an empty credentials file is not a sign-in');

    write('.claude.json');
    assert.deepEqual(auth(await checkCliStatus('claude', binary)), ['unknown', 'Installed (login verified on first session)']);

    fs.rmSync(path.join(home, '.claude', '.credentials.json'));
    write(path.join('.claude', '.credentials.json'));
    assert.deepEqual(auth(await checkCliStatus('claude', binary)), ['authenticated', 'Claude credentials found']);
});

test('Gemini: the files in the home folder decide', async t => {
    for (const file of ['oauth_creds.json', 'google_accounts.json', 'settings.json', null]) {
        await t.test(file || 'no files', async inner => {
            const { cli, write } = setUp(inner);
            const binary = cli('mock-gemini.js');
            if (file) write(path.join('.gemini', file));
            const status = await checkCliStatus('gemini', binary);
            const expected = {
                'oauth_creds.json': ['authenticated', 'Google OAuth credentials found'],
                'google_accounts.json': ['authenticated', 'Google OAuth credentials found'],
                'settings.json': ['unknown', 'Installed (verify Google login if prompted)'],
                null: ['unauthenticated', 'Run `agy` in terminal to sign in with Google'],
            }[file];
            assert.deepEqual(auth(status), expected);
            assert.equal(status.engine, 'gemini');
        });
    }
});

test('Antigravity: recognised by its name and by its own folders', async t => {
    for (const folder of [
        ['.gemini', 'antigravity'],
        ['.gemini', 'antigravity-cli'],
        ['AppData', 'Roaming', 'Antigravity'],
    ]) {
        await t.test(folder.join('/'), async inner => {
            const { cli, write } = setUp(inner);
            const binary = cli('mock-agy.js');
            // Sign-in files of the old Gemini CLI say nothing about Antigravity
            write(path.join('.gemini', 'oauth_creds.json'));
            const before = await checkCliStatus('gemini', binary);
            assert.deepEqual([before.engine, before.authStatus], ['agy', 'unauthenticated']);

            write(path.join(...folder, 'state.json'));
            assert.deepEqual(auth(await checkCliStatus('gemini', binary)), ['authenticated', 'Antigravity CLI (Google AI Pro) ready']);
        });
    }
});

test('both CLIs are checked together', async t => {
    const { cli } = setUp(t, { stdout: '{"loggedIn": true}' });
    const result = await checkAllCliStatuses({ claudePath: cli('mock-claude.js'), geminiPath: cli('mock-agy.js') });
    assert.deepEqual([result.claude.provider, result.claude.authStatus, result.gemini.engine], ['claude', 'authenticated', 'agy']);
});
