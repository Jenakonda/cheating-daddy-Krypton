const test = require('node:test');
const assert = require('node:assert/strict');

const { getX11Relaunch, toggleWindowVisibility, createOverlayPin } = require('../src/utils/window-behavior');
const { getPlatformTraits } = require('../src/utils/platform');

const WAYLAND = { XDG_SESSION_TYPE: 'wayland', WAYLAND_DISPLAY: 'wayland-0', DISPLAY: ':0' };
const relaunch = options =>
    getX11Relaunch({ platform: 'linux', env: WAYLAND, argv: ['/opt/app/app', '--flag'], execPath: '/opt/app/app', ...options });

test('on a Wayland desktop the app starts again under XWayland, keeping its arguments', () => {
    assert.deepEqual(relaunch(), { command: '/opt/app/app', args: ['--flag', '--ozone-platform=x11'] });
});

test('the app does not start again where it is not needed or not possible', () => {
    assert.equal(relaunch({ platform: 'win32' }), null);
    assert.equal(relaunch({ env: { XDG_SESSION_TYPE: 'x11', DISPLAY: ':0' } }), null);
    assert.equal(relaunch({ env: { XDG_SESSION_TYPE: 'wayland', WAYLAND_DISPLAY: 'wayland-0' } }), null);
    // The second start, and a display server the user asked for
    assert.equal(relaunch({ argv: ['/opt/app/app', '--ozone-platform=x11'] }), null);
    assert.equal(relaunch({ argv: ['/opt/app/app', '--ozone-platform=wayland'] }), null);
});

test('an AppImage starts the image again, not the program inside it', () => {
    const env = { ...WAYLAND, APPIMAGE: '/home/u/App.AppImage', APPDIR: '/tmp/.mount_App' };
    assert.equal(relaunch({ env, execPath: '/tmp/.mount_App/app' }).command, '/home/u/App.AppImage');
    // The variables of another AppImage, inherited from the terminal it opened
    assert.equal(relaunch({ env, execPath: '/opt/app/app' }).command, '/opt/app/app');
});

function fakeWindow() {
    const window = {
        visible: true,
        minimized: false,
        onTop: false,
        isDestroyed: () => false,
        isVisible: () => window.visible,
        isMinimized: () => window.minimized,
        hide: () => (window.visible = false),
        showInactive: () => (window.visible = true),
        minimize: () => (window.minimized = true),
        restore: () => (window.minimized = false),
        setAlwaysOnTop: value => (window.onTop = value),
        setVisibleOnAllWorkspaces: () => {},
    };
    return window;
}

test('Windows hides the window, Linux minimizes it so that it can be found again', () => {
    const windows = fakeWindow();
    toggleWindowVisibility(windows, getPlatformTraits('win32'));
    assert.deepEqual([windows.visible, windows.minimized], [false, false]);
    toggleWindowVisibility(windows, getPlatformTraits('win32'));
    assert.equal(windows.visible, true);

    const linux = fakeWindow();
    toggleWindowVisibility(linux, getPlatformTraits('linux'));
    assert.deepEqual([linux.visible, linux.minimized], [true, true]);
    toggleWindowVisibility(linux, getPlatformTraits('linux'));
    assert.equal(linux.minimized, false);
});

test('the overlay stays under a question of the system and returns to the top after it', () => {
    const window = fakeWindow();
    const pin = createOverlayPin(window, getPlatformTraits('linux'));

    // The session view and the question can come in either order
    const answered = pin.stepBack();
    pin.setLive(true);
    assert.equal(window.onTop, false);
    answered();
    assert.equal(window.onTop, true);

    const first = pin.stepBack();
    const second = pin.stepBack();
    assert.equal(window.onTop, false);
    first();
    first();
    assert.equal(window.onTop, false, 'another question is still open');
    second();
    assert.equal(window.onTop, true);

    pin.setLive(false);
    assert.equal(window.onTop, false);
});

test('on Windows the pin leaves the window alone', () => {
    const window = fakeWindow();
    window.onTop = true;
    const pin = createOverlayPin(window, getPlatformTraits('win32'));
    pin.stepBack()();
    pin.setLive(false);
    assert.equal(window.onTop, true);
});
