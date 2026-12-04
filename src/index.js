const { isSetupEvent, removeOldShortcuts } = require('./utils/old-shortcuts');

// Has to run before the next lines, which end the process when the installer started it
if (isSetupEvent(process.argv)) {
    try {
        const { app, shell } = require('electron');
        removeOldShortcuts({
            execPath: process.execPath,
            desktop: app.getPath('desktop'),
            startMenu: require('path').join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
            readShortcutLink: file => shell.readShortcutLink(file),
        });
    } catch (error) {
        console.warn('Could not remove old shortcuts:', error.message);
    }
}

if (require('electron-squirrel-startup')) {
    process.exit(0);
}

const { spawn } = require('child_process');
const { getX11Relaunch } = require('./utils/window-behavior');

// On a Wayland desktop the overlay needs XWayland, which can only be chosen on the command line
const x11Relaunch = getX11Relaunch();
if (x11Relaunch) {
    spawn(x11Relaunch.command, x11Relaunch.args, { stdio: 'inherit' }).unref();
    process.exit(0);
}

const fs = require('fs');
const path = require('path');
const { app, clipboard, dialog, globalShortcut, nativeImage, shell, ipcMain, safeStorage } = require('electron');
const { createWindow, updateGlobalShortcuts } = require('./utils/window');
const { setupGeminiIpcHandlers, sendToRenderer, stopSystemAudio } = require('./utils/gemini');
const {
    loadContextFolder,
    summarizeContextBundle,
    copyFilesIntoContextFolder,
    clearContextCache,
    extractFileContent,
} = require('./utils/context-folder');
const { scriptFromFile } = require('./utils/teleprompter');
const { sanitizeApiContextLimit } = require('./utils/api-context');
const storage = require('./storage');
const { checkForUpdates } = require('./utils/update-check');
const { isSafeExternalUrl } = require('./utils/external-url');
const { formatBytes } = require('./utils/data-usage');
const { writeClipboardText, readClipboardImage } = require('./utils/clipboard');

const MAX_EXPORT_BYTES = 5 * 1024 * 1024;

const geminiSessionRef = { current: null };
let mainWindow = null;

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
    app.quit();
} else {
    app.on('second-instance', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            if (mainWindow.isMinimized()) {
                mainWindow.restore();
            }
            mainWindow.show();
            mainWindow.focus();
        }
    });
}

function createMainWindow() {
    mainWindow = createWindow(sendToRenderer, geminiSessionRef);
    return mainWindow;
}

if (hasSingleInstanceLock) {
    app.whenReady().then(async () => {
        // API keys are encrypted with the operating system (must be set up before storage is used)
        storage.setSecretStore(safeStorage);

        // Initialize storage (checks version, resets if needed)
        storage.initializeStorage();

        // Apply the history retention setting (does nothing when retention is off)
        try {
            const removed = storage.pruneHistory();
            if (removed > 0) {
                console.log(`Removed ${removed} saved session(s) older than the retention period`);
            }
        } catch (error) {
            console.warn('History pruning failed:', error.message);
        }

        createMainWindow();
        setupGeminiIpcHandlers(geminiSessionRef);
        setupStorageIpcHandlers();
        setupGeneralIpcHandlers();
        setupContextFolderIpcHandlers();
        setupTeleprompterIpcHandlers();
    });
}

app.on('window-all-closed', () => {
    app.quit();
});

app.on('before-quit', () => {
    stopSystemAudio();
    require('./utils/localai').closeLocalSession();
    require('./utils/cliai').closeCliSession();
});

app.on('will-quit', () => {
    globalShortcut.unregisterAll();
});

function setupStorageIpcHandlers() {
    // ============ CONFIG ============
    ipcMain.handle('storage:get-config', async () => {
        try {
            return { success: true, data: storage.getConfig() };
        } catch (error) {
            console.error('Error getting config:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('storage:set-config', async (event, config) => {
        try {
            storage.setConfig(config);
            return { success: true };
        } catch (error) {
            console.error('Error setting config:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('storage:update-config', async (event, key, value) => {
        try {
            storage.updateConfig(key, value);
            return { success: true };
        } catch (error) {
            console.error('Error updating config:', error);
            return { success: false, error: error.message };
        }
    });

    // ============ CREDENTIALS ============
    ipcMain.handle('storage:get-credentials', async () => {
        try {
            return { success: true, data: storage.getCredentials() };
        } catch (error) {
            console.error('Error getting credentials:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('storage:set-credentials', async (event, credentials) => {
        try {
            storage.setCredentials(credentials);
            return { success: true };
        } catch (error) {
            console.error('Error setting credentials:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('storage:are-keys-protected', async () => {
        try {
            return { success: true, data: storage.areKeysProtected() };
        } catch (error) {
            console.error('Error checking the key protection:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('storage:get-api-key', async () => {
        try {
            return { success: true, data: storage.getApiKey() };
        } catch (error) {
            console.error('Error getting API key:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('storage:set-api-key', async (event, apiKey) => {
        try {
            storage.setApiKey(apiKey);
            return { success: true };
        } catch (error) {
            console.error('Error setting API key:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('storage:get-groq-api-key', async () => {
        try {
            return { success: true, data: storage.getGroqApiKey() };
        } catch (error) {
            console.error('Error getting Groq API key:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('storage:set-groq-api-key', async (event, groqApiKey) => {
        try {
            storage.setGroqApiKey(groqApiKey);
            return { success: true };
        } catch (error) {
            console.error('Error setting Groq API key:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('storage:get-backup-keys', async (event, provider) => {
        if (provider !== 'gemini' && provider !== 'groq') {
            return { success: false, error: 'Invalid provider' };
        }
        try {
            return { success: true, data: storage.getBackupKeys(provider) };
        } catch (error) {
            console.error('Error getting backup keys:', error.message);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('storage:set-backup-keys', async (event, provider, keys) => {
        if ((provider !== 'gemini' && provider !== 'groq') || !Array.isArray(keys)) {
            return { success: false, error: 'Invalid backup keys' };
        }
        try {
            return { success: storage.setBackupKeys(provider, keys) };
        } catch (error) {
            console.error('Error saving backup keys:', error.message);
            return { success: false, error: error.message };
        }
    });

    // ============ PREFERENCES ============
    ipcMain.handle('storage:get-preferences', async () => {
        try {
            return { success: true, data: storage.getPreferences() };
        } catch (error) {
            console.error('Error getting preferences:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('storage:set-preferences', async (event, preferences) => {
        try {
            storage.setPreferences(preferences);
            return { success: true };
        } catch (error) {
            console.error('Error setting preferences:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('storage:update-preference', async (event, key, value) => {
        try {
            storage.updatePreference(key, value);
            return { success: true };
        } catch (error) {
            console.error('Error updating preference:', error);
            return { success: false, error: error.message };
        }
    });

    // ============ KEYBINDS ============
    ipcMain.handle('storage:get-keybinds', async () => {
        try {
            return { success: true, data: storage.getKeybinds() };
        } catch (error) {
            console.error('Error getting keybinds:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('storage:set-keybinds', async (event, keybinds) => {
        try {
            storage.setKeybinds(keybinds);
            return { success: true };
        } catch (error) {
            console.error('Error setting keybinds:', error);
            return { success: false, error: error.message };
        }
    });

    // ============ HISTORY ============
    ipcMain.handle('storage:get-all-sessions', async () => {
        try {
            return { success: true, data: storage.getAllSessions() };
        } catch (error) {
            console.error('Error getting sessions:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('storage:get-session', async (event, sessionId) => {
        try {
            return { success: true, data: storage.getSession(sessionId) };
        } catch (error) {
            console.error('Error getting session:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('storage:save-session', async (event, sessionId, data) => {
        try {
            storage.saveSession(sessionId, data);
            return { success: true };
        } catch (error) {
            console.error('Error saving session:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('storage:delete-session', async (event, sessionId) => {
        try {
            storage.deleteSession(sessionId);
            return { success: true };
        } catch (error) {
            console.error('Error deleting session:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('storage:delete-all-sessions', async () => {
        try {
            storage.deleteAllSessions();
            return { success: true };
        } catch (error) {
            console.error('Error deleting all sessions:', error);
            return { success: false, error: error.message };
        }
    });

    // ============ LIMITS ============
    ipcMain.handle('storage:get-today-limits', async () => {
        try {
            return { success: true, data: storage.getTodayLimits() };
        } catch (error) {
            console.error('Error getting today limits:', error);
            return { success: false, error: error.message };
        }
    });

    // ============ DATA MANAGEMENT ============
    ipcMain.handle('data:get-usage', async () => {
        try {
            const usage = storage.getDataUsage().map(item => ({ ...item, size: formatBytes(item.bytes) }));
            return { success: true, data: usage };
        } catch (error) {
            console.error('Error reading data usage:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('data:clear-category', async (event, categoryId) => {
        if (typeof categoryId !== 'string') {
            return { success: false, error: 'Invalid category' };
        }
        try {
            return storage.clearDataCategory(categoryId);
        } catch (error) {
            console.error('Error clearing data category:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('data:prune-history', async () => {
        try {
            return { success: true, removed: storage.pruneHistory() };
        } catch (error) {
            console.error('Error pruning history:', error);
            return { success: false, error: error.message };
        }
    });

    // ============ CLEAR ALL ============
    ipcMain.handle('storage:clear-all', async () => {
        try {
            storage.clearAllData();
            return { success: true };
        } catch (error) {
            console.error('Error clearing all data:', error);
            return { success: false, error: error.message };
        }
    });
}

const TELEPROMPTER_EXTENSIONS = ['txt', 'md', 'docx', 'pdf', 'pptx', 'odt', 'odp', 'rtf', 'html', 'htm'];

function setupTeleprompterIpcHandlers() {
    ipcMain.handle('teleprompter:get', async () => {
        try {
            return { success: true, data: storage.getTeleprompter() };
        } catch (error) {
            console.error('Error reading the teleprompter scripts:', error);
            return { success: false, error: error.message };
        }
    });

    // storage cleans every value before it is written
    ipcMain.handle('teleprompter:save', async (event, changes) => {
        if (!changes || typeof changes !== 'object') {
            return { success: false, error: 'Invalid data' };
        }
        try {
            return storage.saveTeleprompter(changes) ? { success: true } : { success: false, error: 'Could not save' };
        } catch (error) {
            console.error('Error saving the teleprompter scripts:', error);
            return { success: false, error: error.message };
        }
    });

    // The file is chosen in the system dialog, so the renderer cannot ask for a path of its own
    ipcMain.handle('teleprompter:import', async () => {
        try {
            const dialogParent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
            const result = await dialog.showOpenDialog(dialogParent, {
                title: 'Import a Script',
                properties: ['openFile'],
                filters: [{ name: 'Text, documents and presentations', extensions: TELEPROMPTER_EXTENSIONS }],
            });
            const filePath = result.filePaths?.[0];
            if (result.canceled || !filePath) {
                return { success: true, canceled: true };
            }
            const file = await extractFileContent(filePath);
            if (file.status !== 'loaded') {
                return { success: false, error: file.reason || 'No text was found in this file' };
            }
            const extension = path.extname(filePath);
            return { success: true, title: path.basename(filePath, extension), ...scriptFromFile(extension, file) };
        } catch (error) {
            console.error('Error importing a script:', error);
            return { success: false, error: error.message };
        }
    });
}

function setupGeneralIpcHandlers() {
    ipcMain.handle('get-app-version', async () => {
        return app.getVersion();
    });

    ipcMain.handle('quit-application', async event => {
        try {
            app.quit();
            return { success: true };
        } catch (error) {
            console.error('Error quitting application:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('open-external', async (event, url) => {
        if (!isSafeExternalUrl(url)) {
            return { success: false, error: 'Only http and https links can be opened' };
        }
        try {
            await shell.openExternal(url);
            return { success: true };
        } catch (error) {
            console.error('Error opening external URL:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('check-for-updates', async () => {
        return checkForUpdates({ currentVersion: app.getVersion() });
    });

    ipcMain.handle('export:save-markdown', async (event, payload = {}) => {
        try {
            const content = typeof payload.content === 'string' ? payload.content : '';
            if (!content || Buffer.byteLength(content, 'utf8') > MAX_EXPORT_BYTES) {
                return { success: false, error: 'Nothing to export or the export is too large' };
            }

            const rawName = typeof payload.fileName === 'string' ? payload.fileName : 'cheating-daddy-session.md';
            const safeName = path.basename(rawName).replace(/[^\w.\- ]+/g, '_') || 'cheating-daddy-session.md';
            const dialogParent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
            const result = await dialog.showSaveDialog(dialogParent, {
                title: 'Export session',
                defaultPath: path.join(app.getPath('documents'), safeName),
                filters: [{ name: 'Markdown', extensions: ['md'] }],
            });
            if (result.canceled || !result.filePath) {
                return { success: true, canceled: true };
            }

            await fs.promises.writeFile(result.filePath, content, 'utf8');
            return { success: true, canceled: false, path: result.filePath };
        } catch (error) {
            console.error('Error exporting session:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('clipboard:write-text', async (event, text) => {
        try {
            return { success: await writeClipboardText(clipboard, text) };
        } catch (error) {
            console.warn('Clipboard write failed:', error.message);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('clipboard:read-image', async () => {
        try {
            return { success: true, data: await readClipboardImage(clipboard, nativeImage) };
        } catch (error) {
            console.warn('Clipboard image read failed:', error.message);
            return { success: false, data: null, error: error.message };
        }
    });

    // Debug logging from renderer
    ipcMain.on('log-message', (event, msg) => {
        console.log(msg);
    });
}

function resolveActiveContextFolder() {
    const prefs = storage.getPreferences() || {};
    const customPath = typeof prefs.contextFolderPath === 'string' ? prefs.contextFolderPath.trim() : '';
    const isDefault = !customPath;
    const folderPath = isDefault ? storage.getDefaultContextDir() : path.resolve(customPath);
    const enabled = prefs.contextFolderEnabled !== false;
    return { folderPath, isDefault, enabled };
}

/** The folder as the chosen mode will use it, so that "Full" and "Smart search" are shown correctly. */
function loadSummaryBundle(folderPath) {
    const prefs = storage.getPreferences() || {};
    // With a Groq key, Groq answers in API mode and keeps the default limit
    const largeLimit = prefs.providerMode === 'byok' && !storage.getGroqApiKey();
    return loadContextFolder(folderPath, { inlineCharLimit: sanitizeApiContextLimit(largeLimit ? prefs.apiContextLimit : 0) });
}

function setupContextFolderIpcHandlers() {
    ipcMain.handle('context-folder:get-summary', async (event, opts = {}) => {
        try {
            const { folderPath, isDefault, enabled } = resolveActiveContextFolder();
            if (isDefault && !fs.existsSync(folderPath)) {
                fs.mkdirSync(folderPath, { recursive: true });
            }
            if (opts && opts.refresh) {
                clearContextCache();
            }
            const bundle = await loadSummaryBundle(folderPath);
            return {
                success: true,
                data: summarizeContextBundle(bundle, { isDefault, enabled }),
            };
        } catch (error) {
            console.error('Error getting context folder summary:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('context-folder:choose', async () => {
        try {
            const { folderPath: currentFolder } = resolveActiveContextFolder();
            const dialogParent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
            const result = await dialog.showOpenDialog(dialogParent, {
                title: 'Select Context Folder',
                defaultPath: fs.existsSync(currentFolder) ? currentFolder : undefined,
                properties: ['openDirectory', 'createDirectory'],
            });
            if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
                return { success: true, canceled: true };
            }

            const chosenPath = path.resolve(result.filePaths[0]);
            if (!fs.existsSync(chosenPath) || !fs.statSync(chosenPath).isDirectory()) {
                return { success: false, error: 'Selected path is not a directory' };
            }

            storage.updatePreference('contextFolderPath', chosenPath);
            storage.updatePreference('contextFolderEnabled', true);
            clearContextCache();

            const bundle = await loadSummaryBundle(chosenPath);
            return {
                success: true,
                canceled: false,
                data: summarizeContextBundle(bundle, { isDefault: false, enabled: true }),
            };
        } catch (error) {
            console.error('Error choosing context folder:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('context-folder:open', async () => {
        try {
            const { folderPath, isDefault } = resolveActiveContextFolder();
            if (isDefault && !fs.existsSync(folderPath)) {
                fs.mkdirSync(folderPath, { recursive: true });
            }
            if (!fs.existsSync(folderPath) || !fs.statSync(folderPath).isDirectory()) {
                return { success: false, error: 'Context folder does not exist' };
            }
            const errMsg = await shell.openPath(folderPath);
            if (errMsg) {
                return { success: false, error: errMsg };
            }
            return { success: true, path: folderPath };
        } catch (error) {
            console.error('Error opening context folder:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('context-folder:add-files', async () => {
        try {
            const { folderPath, isDefault, enabled } = resolveActiveContextFolder();
            const dialogParent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
            const result = await dialog.showOpenDialog(dialogParent, {
                title: 'Add Reference Files to Context Folder',
                properties: ['openFile', 'multiSelections'],
                filters: [
                    {
                        name: 'Documents & Presentations',
                        extensions: ['pdf', 'pptx', 'docx', 'xlsx', 'odt', 'odp', 'rtf', 'md', 'txt', 'html', 'csv', 'json', 'yaml', 'yml'],
                    },
                    { name: 'All Files', extensions: ['*'] },
                ],
            });
            if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
                return { success: true, canceled: true };
            }

            if (isDefault && !fs.existsSync(folderPath)) {
                fs.mkdirSync(folderPath, { recursive: true });
            }
            const { copied, skipped } = copyFilesIntoContextFolder(folderPath, result.filePaths);
            const bundle = await loadSummaryBundle(folderPath);
            return {
                success: true,
                canceled: false,
                copied,
                skipped,
                data: summarizeContextBundle(bundle, { isDefault, enabled }),
            };
        } catch (error) {
            console.error('Error adding files to context folder:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('context-folder:reset-default', async () => {
        try {
            storage.updatePreference('contextFolderPath', '');
            const defaultDir = storage.getDefaultContextDir();
            if (!fs.existsSync(defaultDir)) {
                fs.mkdirSync(defaultDir, { recursive: true });
            }
            clearContextCache();
            const prefs = storage.getPreferences() || {};
            const bundle = await loadSummaryBundle(defaultDir);
            return {
                success: true,
                data: summarizeContextBundle(bundle, { isDefault: true, enabled: prefs.contextFolderEnabled !== false }),
            };
        } catch (error) {
            console.error('Error resetting context folder:', error);
            return { success: false, error: error.message };
        }
    });
}
