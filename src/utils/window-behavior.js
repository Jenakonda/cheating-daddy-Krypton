// How the overlay behaves where Windows and Linux desktops differ. No Electron imports, so it can be tested in Node.

const OZONE_SWITCH = '--ozone-platform=';

/**
 * A native Wayland window cannot be moved or kept on top by the app, so there it has to run under XWayland.
 * Electron picks the display server before the app's code runs, which leaves starting again with a switch.
 * Returns the command to start instead, or null when the app can go on.
 */
function getX11Relaunch({ platform = process.platform, env = process.env, argv = process.argv, execPath = process.execPath } = {}) {
    if (platform !== 'linux') return null;
    const wayland = env.XDG_SESSION_TYPE === 'wayland' || Boolean(env.WAYLAND_DISPLAY);
    // Without DISPLAY there is no XWayland to run under
    if (!wayland || !env.DISPLAY) return null;
    // Already started again, or the user chose a display server
    if (argv.some(arg => arg.startsWith(OZONE_SWITCH))) return null;

    // An AppImage unmounts its files when it exits, so the image itself is started again.
    // The path check ignores variables inherited from another AppImage, such as an editor's terminal.
    const fromAppImage = Boolean(env.APPIMAGE && env.APPDIR && execPath.startsWith(`${env.APPDIR}/`));
    return { command: fromAppImage ? env.APPIMAGE : execPath, args: [...argv.slice(1), `${OZONE_SWITCH}x11`] };
}

/**
 * Hides the window, or brings it back. On Linux the shortcut does not reach the app while another window has
 * the keyboard, so the window is minimized there and can be brought back from the dock.
 */
function toggleWindowVisibility(window, traits) {
    if (traits.hideByMinimizing) {
        if (window.isMinimized()) {
            window.restore();
        } else {
            window.minimize();
        }
    } else if (window.isVisible()) {
        window.hide();
    } else {
        window.showInactive();
    }
}

/**
 * Keeps the overlay above other windows during a session, where it is not above them all the time.
 * It steps back while the system asks the user something, or the question would be hidden under it.
 */
function createOverlayPin(window, traits) {
    let live = false;
    let questions = 0;

    function apply() {
        if (traits.alwaysOnTopAlways || window.isDestroyed()) return;
        const pinned = live && questions === 0;
        window.setAlwaysOnTop(pinned);
        window.setVisibleOnAllWorkspaces(pinned, { visibleOnFullScreen: pinned });
    }

    return {
        setLive(value) {
            live = value;
            apply();
        },
        /** Call before the system asks. Returns the function to call once it has an answer. */
        stepBack() {
            questions += 1;
            apply();
            let returned = false;
            return () => {
                if (returned) return;
                returned = true;
                questions -= 1;
                apply();
            };
        },
    };
}

module.exports = { getX11Relaunch, toggleWindowVisibility, createOverlayPin };
