const { BrowserWindow, globalShortcut, ipcMain, screen, shell } = require('electron');
const path = require('node:path');
const storage = require('../storage');
const { isSafeExternalUrl } = require('./external-url');
const { getDefaultKeybinds: getDefaultKeybindsForPlatform } = require('./keybinds');

let mouseEventsIgnored = false;

const DEFAULT_MAIN_WINDOW_SIZE = { width: 1100, height: 800 };
const MIN_WINDOW_SIZE = { width: 700, height: 320 };

function createWindow(sendToRenderer, geminiSessionRef) {
    let windowWidth = DEFAULT_MAIN_WINDOW_SIZE.width;
    let windowHeight = DEFAULT_MAIN_WINDOW_SIZE.height;

    const mainWindow = new BrowserWindow({
        width: windowWidth,
        height: windowHeight,
        minWidth: MIN_WINDOW_SIZE.width,
        minHeight: MIN_WINDOW_SIZE.height,
        resizable: true,
        frame: false,
        transparent: true,
        hasShadow: false,
        alwaysOnTop: process.platform === 'win32',
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false, // TODO: change to true
            backgroundThrottling: false,
            enableBlinkFeatures: 'GetDisplayMedia',
            webSecurity: true,
            allowRunningInsecureContent: false,
        },
        backgroundColor: '#00000000',
    });

    const { session, desktopCapturer } = require('electron');
    session.defaultSession.setDisplayMediaRequestHandler(
        (request, callback) => {
            desktopCapturer
                .getSources({ types: ['screen'] })
                .then(sources => {
                    const preferredId = String(storage.getPreferences().selectedDisplayId || '').trim();
                    const chosen = (preferredId && sources.find(source => String(source.display_id) === preferredId)) || sources[0];
                    if (!chosen) {
                        callback({});
                        return;
                    }
                    callback(request.audioRequested === false ? { video: chosen } : { video: chosen, audio: 'loopback' });
                })
                .catch(() => callback({}));
        },
        process.platform === 'darwin' ? { useSystemPicker: true } : undefined
    );

    const notifyDisplaysChanged = () => {
        if (!mainWindow.isDestroyed()) {
            mainWindow.webContents.send('displays-changed');
        }
    };
    screen.on('display-added', notifyDisplaysChanged);
    screen.on('display-removed', notifyDisplaysChanged);
    mainWindow.on('closed', () => {
        screen.removeListener('display-added', notifyDisplaysChanged);
        screen.removeListener('display-removed', notifyDisplaysChanged);
    });

    mainWindow.setContentProtection(true);
    if (process.platform === 'win32') {
        mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
        mainWindow.setAlwaysOnTop(true, 'screen-saver', 1);
    }

    // Hide from Windows taskbar
    if (process.platform === 'win32') {
        try {
            mainWindow.setSkipTaskbar(true);
        } catch (error) {
            console.warn('Could not hide from taskbar:', error.message);
        }
    }

    // Hide from Mission Control on macOS
    if (process.platform === 'darwin') {
        try {
            mainWindow.setHiddenInMissionControl(true);
        } catch (error) {
            console.warn('Could not hide from Mission Control:', error.message);
        }
    }

    // This window has Node integration, so it must never navigate away from the app or open new windows.
    // Web links are handed to the default browser instead.
    const openInBrowser = url => {
        if (isSafeExternalUrl(url)) {
            shell.openExternal(url).catch(error => console.warn('Could not open link:', error.message));
        }
    };
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        openInBrowser(url);
        return { action: 'deny' };
    });
    mainWindow.webContents.on('will-navigate', (event, url) => {
        if (!url.startsWith('file://')) {
            event.preventDefault();
            openInBrowser(url);
        }
    });

    mainWindow.loadFile(path.join(__dirname, '../index.html'));

    // After window is created, initialize keybinds
    mainWindow.webContents.once('dom-ready', () => {
        setTimeout(() => {
            const defaultKeybinds = getDefaultKeybinds();
            let keybinds = defaultKeybinds;

            // Load keybinds from storage
            const savedKeybinds = storage.getKeybinds();
            if (savedKeybinds) {
                keybinds = { ...defaultKeybinds, ...savedKeybinds };
            }

            updateGlobalShortcuts(keybinds, mainWindow, sendToRenderer, geminiSessionRef);
        }, 150);
    });

    setupWindowIpcHandlers(mainWindow, sendToRenderer, geminiSessionRef);

    return mainWindow;
}

function getDefaultKeybinds() {
    return getDefaultKeybindsForPlatform(process.platform === 'darwin');
}

function registerGlobalShortcut(accelerator, actionName, callback) {
    try {
        const registered = globalShortcut.register(accelerator, callback);
        if (registered) {
            console.log(`Registered ${actionName}: ${accelerator}`);
        } else {
            console.warn(`Global shortcut ${actionName} (${accelerator}) is already claimed by Windows or another app`);
        }
        return registered;
    } catch (error) {
        console.error(`Failed to register ${actionName} (${accelerator}):`, error);
        return false;
    }
}

function dispatchToMainWindow(mainWindow, sendToRenderer, channel, data) {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(channel, data);
        return;
    }
    sendToRenderer(channel, data);
}

function updateGlobalShortcuts(keybinds, mainWindow, sendToRenderer, geminiSessionRef) {
    console.log('Updating global shortcuts with:', keybinds);
    const results = {};

    // Unregister all existing shortcuts
    globalShortcut.unregisterAll();

    const primaryDisplay = screen.getPrimaryDisplay();
    const { width, height } = primaryDisplay.workAreaSize;
    const moveIncrement = Math.floor(Math.min(width, height) * 0.1);

    const movementActions = {
        moveUp: () => {
            if (!mainWindow.isVisible()) return;
            const [currentX, currentY] = mainWindow.getPosition();
            mainWindow.setPosition(currentX, currentY - moveIncrement);
        },
        moveDown: () => {
            if (!mainWindow.isVisible()) return;
            const [currentX, currentY] = mainWindow.getPosition();
            mainWindow.setPosition(currentX, currentY + moveIncrement);
        },
        moveLeft: () => {
            if (!mainWindow.isVisible()) return;
            const [currentX, currentY] = mainWindow.getPosition();
            mainWindow.setPosition(currentX - moveIncrement, currentY);
        },
        moveRight: () => {
            if (!mainWindow.isVisible()) return;
            const [currentX, currentY] = mainWindow.getPosition();
            mainWindow.setPosition(currentX + moveIncrement, currentY);
        },
    };

    Object.keys(movementActions).forEach(action => {
        const keybind = keybinds[action];
        if (keybind) {
            results[action] = {
                accelerator: keybind,
                registered: registerGlobalShortcut(keybind, action, movementActions[action]),
            };
        }
    });

    // Register toggle visibility shortcut
    if (keybinds.toggleVisibility) {
        results.toggleVisibility = {
            accelerator: keybinds.toggleVisibility,
            registered: registerGlobalShortcut(keybinds.toggleVisibility, 'toggleVisibility', () => {
                if (mainWindow.isVisible()) {
                    mainWindow.hide();
                } else {
                    mainWindow.showInactive();
                }
            }),
        };
    }

    // Register toggle click-through shortcut
    if (keybinds.toggleClickThrough) {
        results.toggleClickThrough = {
            accelerator: keybinds.toggleClickThrough,
            registered: registerGlobalShortcut(keybinds.toggleClickThrough, 'toggleClickThrough', () => {
                mouseEventsIgnored = !mouseEventsIgnored;
                if (mouseEventsIgnored) {
                    mainWindow.setIgnoreMouseEvents(true, { forward: true });
                    console.log('Mouse events ignored');
                } else {
                    mainWindow.setIgnoreMouseEvents(false);
                    console.log('Mouse events enabled');
                }
                mainWindow.webContents.send('click-through-toggled', mouseEventsIgnored);
            }),
        };
    }

    // Register mute/pause audio shortcut
    if (keybinds.toggleMute) {
        results.toggleMute = {
            accelerator: keybinds.toggleMute,
            registered: registerGlobalShortcut(keybinds.toggleMute, 'toggleMute', () => {
                dispatchToMainWindow(mainWindow, sendToRenderer, 'toggle-audio-pause');
            }),
        };
    }

    // Register next step shortcut (either starts session or takes screenshot based on view)
    if (keybinds.nextStep) {
        results.nextStep = {
            accelerator: keybinds.nextStep,
            registered: registerGlobalShortcut(keybinds.nextStep, 'nextStep', async () => {
                console.log('Next step shortcut triggered');
                try {
                    // Determine the shortcut key format
                    const isMac = process.platform === 'darwin';
                    const shortcutKey = isMac ? 'cmd+enter' : 'ctrl+enter';

                    // Use the new handleShortcut function
                    mainWindow.webContents.executeJavaScript(`
                        cheatingDaddy.handleShortcut('${shortcutKey}');
                    `);
                } catch (error) {
                    console.error('Error handling next step shortcut:', error);
                }
            }),
        };
    }

    // Register previous response shortcut
    if (keybinds.previousResponse) {
        results.previousResponse = {
            accelerator: keybinds.previousResponse,
            registered: registerGlobalShortcut(keybinds.previousResponse, 'previousResponse', () => {
                console.log('Previous response shortcut triggered');
                dispatchToMainWindow(mainWindow, sendToRenderer, 'navigate-previous-response');
            }),
        };
    }

    // Register next response shortcut
    if (keybinds.nextResponse) {
        results.nextResponse = {
            accelerator: keybinds.nextResponse,
            registered: registerGlobalShortcut(keybinds.nextResponse, 'nextResponse', () => {
                console.log('Next response shortcut triggered');
                dispatchToMainWindow(mainWindow, sendToRenderer, 'navigate-next-response');
            }),
        };
    }

    // Register scroll up shortcut
    if (keybinds.scrollUp) {
        results.scrollUp = {
            accelerator: keybinds.scrollUp,
            registered: registerGlobalShortcut(keybinds.scrollUp, 'scrollUp', () => {
                console.log('Scroll up shortcut triggered');
                dispatchToMainWindow(mainWindow, sendToRenderer, 'scroll-response-up');
            }),
        };
    }

    // Register scroll down shortcut
    if (keybinds.scrollDown) {
        results.scrollDown = {
            accelerator: keybinds.scrollDown,
            registered: registerGlobalShortcut(keybinds.scrollDown, 'scrollDown', () => {
                console.log('Scroll down shortcut triggered');
                dispatchToMainWindow(mainWindow, sendToRenderer, 'scroll-response-down');
            }),
        };
    }

    // Register emergency erase shortcut
    if (keybinds.emergencyErase) {
        results.emergencyErase = {
            accelerator: keybinds.emergencyErase,
            registered: registerGlobalShortcut(keybinds.emergencyErase, 'emergencyErase', () => {
                console.log('Emergency Erase triggered!');
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.hide();

                    if (geminiSessionRef.current) {
                        geminiSessionRef.current.close();
                        geminiSessionRef.current = null;
                    }

                    try {
                        require('./localai').closeLocalSession();
                    } catch {
                        // Ignore cleanup error during emergency erase
                    }

                    try {
                        require('./cliai').closeCliSession();
                    } catch {
                        // Ignore cleanup error during emergency erase
                    }

                    dispatchToMainWindow(mainWindow, sendToRenderer, 'clear-sensitive-data');

                    setTimeout(() => {
                        const { app } = require('electron');
                        app.quit();
                    }, 300);
                }
            }),
        };
    }

    return results;
}

function setupWindowIpcHandlers(mainWindow, sendToRenderer, geminiSessionRef) {
    ipcMain.on('view-changed', (event, view) => {
        if (!mainWindow.isDestroyed()) {
            const isLiveMode = view === 'assistant' || view === 'teleprompter-live';

            if (process.platform !== 'win32') {
                mainWindow.setAlwaysOnTop(isLiveMode);
                mainWindow.setVisibleOnAllWorkspaces(isLiveMode, { visibleOnFullScreen: isLiveMode });
            }

            if (!isLiveMode) {
                mainWindow.setIgnoreMouseEvents(false);
                // Otherwise the shortcut would first have to "turn off" what is already off
                if (mouseEventsIgnored) {
                    mouseEventsIgnored = false;
                    mainWindow.webContents.send('click-through-toggled', false);
                }
            }
        }
    });

    ipcMain.handle('window-minimize', () => {
        if (!mainWindow.isDestroyed()) {
            mainWindow.minimize();
        }
    });

    ipcMain.on('update-keybinds', (event, newKeybinds) => {
        if (!mainWindow.isDestroyed() && newKeybinds && typeof newKeybinds === 'object') {
            storage.setKeybinds(newKeybinds);
            updateGlobalShortcuts(newKeybinds, mainWindow, sendToRenderer, geminiSessionRef);
        }
    });

    ipcMain.handle('update-keybinds-with-status', (event, newKeybinds) => {
        if (mainWindow.isDestroyed() || !newKeybinds || typeof newKeybinds !== 'object') {
            return { success: false, error: 'Invalid keybinds' };
        }
        storage.setKeybinds(newKeybinds);
        const results = updateGlobalShortcuts(newKeybinds, mainWindow, sendToRenderer, geminiSessionRef);
        return { success: true, results };
    });

    ipcMain.handle('keybinds:pause', () => {
        globalShortcut.unregisterAll();
        return { success: true };
    });

    ipcMain.handle('keybinds:resume', () => {
        if (mainWindow.isDestroyed()) {
            return { success: false, results: {} };
        }
        const merged = { ...getDefaultKeybinds(), ...(storage.getKeybinds() || {}) };
        const results = updateGlobalShortcuts(merged, mainWindow, sendToRenderer, geminiSessionRef);
        return { success: true, results };
    });

    ipcMain.handle('screen:list-displays', () => {
        try {
            const primaryId = screen.getPrimaryDisplay().id;
            const displays = screen.getAllDisplays().map((display, index) => {
                const isPrimary = display.id === primaryId;
                const res = `${display.size.width}x${display.size.height}`;
                const cleanLabel = typeof display.label === 'string' ? display.label.trim() : '';
                const tags = [isPrimary ? 'Primary' : '', res].filter(Boolean).join(' · ');
                const baseName = cleanLabel ? `Display ${index + 1} — ${cleanLabel}` : `Display ${index + 1}`;
                return {
                    id: String(display.id),
                    label: `${baseName} (${tags})`,
                    width: display.size.width,
                    height: display.size.height,
                    primary: isPrimary,
                };
            });
            return { success: true, data: displays };
        } catch (error) {
            console.error('Error listing displays:', error);
            return { success: false, data: [], error: error.message };
        }
    });

    ipcMain.handle('toggle-window-visibility', async event => {
        try {
            if (mainWindow.isDestroyed()) {
                return { success: false, error: 'Window has been destroyed' };
            }

            if (mainWindow.isVisible()) {
                mainWindow.hide();
            } else {
                mainWindow.showInactive();
            }
            return { success: true };
        } catch (error) {
            console.error('Error toggling window visibility:', error);
            return { success: false, error: error.message };
        }
    });
}

module.exports = {
    createWindow,
    getDefaultKeybinds,
    updateGlobalShortcuts,
    setupWindowIpcHandlers,
};
