// Renderer-side bridge to the main process storage, plus a small preferences cache for hot paths.
const { ipcRenderer } = require('electron');

/**
 * A write that may fail, for example on a full disk or a file that cannot be read. The caller gets the result as it
 * is; the app is told as well, so that the user does not think something was saved when it was not.
 */
async function write(kind, channel, ...args) {
    const result = await ipcRenderer.invoke(channel, ...args);
    if (!result?.success) {
        window.dispatchEvent(new CustomEvent('storage-write-failed', { detail: { kind } }));
    }
    return result;
}

// ============ STORAGE API ============
// Wrapper for IPC-based storage access
const storage = {
    // Config
    async getConfig() {
        const result = await ipcRenderer.invoke('storage:get-config');
        return result.success ? result.data : {};
    },
    async setConfig(config) {
        return write('settings', 'storage:set-config', config);
    },
    async updateConfig(key, value) {
        return write('settings', 'storage:update-config', key, value);
    },

    // Credentials
    async getCredentials() {
        const result = await ipcRenderer.invoke('storage:get-credentials');
        return result.success ? result.data : {};
    },
    async setCredentials(credentials) {
        return write('settings', 'storage:set-credentials', credentials);
    },
    async areKeysProtected() {
        const result = await ipcRenderer.invoke('storage:are-keys-protected');
        return result.success ? result.data : true;
    },
    async getApiKey() {
        const result = await ipcRenderer.invoke('storage:get-api-key');
        return result.success ? result.data : '';
    },
    async setApiKey(apiKey) {
        return write('settings', 'storage:set-api-key', apiKey);
    },
    async getGroqApiKey() {
        const result = await ipcRenderer.invoke('storage:get-groq-api-key');
        return result.success ? result.data : '';
    },
    async setGroqApiKey(groqApiKey) {
        return write('settings', 'storage:set-groq-api-key', groqApiKey);
    },

    // Preferences
    async getBackupKeys(provider) {
        const result = await ipcRenderer.invoke('storage:get-backup-keys', provider);
        return result.success ? result.data : [];
    },
    async setBackupKeys(provider, keys) {
        return write('settings', 'storage:set-backup-keys', provider, keys);
    },
    async getPreferences() {
        const result = await ipcRenderer.invoke('storage:get-preferences');
        return result.success ? result.data : {};
    },
    async setPreferences(preferences) {
        return write('settings', 'storage:set-preferences', preferences);
    },
    async updatePreference(key, value) {
        return write('settings', 'storage:update-preference', key, value);
    },

    // Keybinds
    async getKeybinds() {
        const result = await ipcRenderer.invoke('storage:get-keybinds');
        return result.success ? result.data : null;
    },
    async setKeybinds(keybinds) {
        return write('settings', 'storage:set-keybinds', keybinds);
    },

    // Sessions (History)
    async getAllSessions() {
        const result = await ipcRenderer.invoke('storage:get-all-sessions');
        return result.success ? result.data : [];
    },
    async getSession(sessionId) {
        const result = await ipcRenderer.invoke('storage:get-session', sessionId);
        return result.success ? result.data : null;
    },
    async saveSession(sessionId, data) {
        return write('history', 'storage:save-session', sessionId, data);
    },
    async deleteSession(sessionId) {
        return ipcRenderer.invoke('storage:delete-session', sessionId);
    },
    async deleteAllSessions() {
        return ipcRenderer.invoke('storage:delete-all-sessions');
    },

    // Clear all
    async clearAll() {
        return ipcRenderer.invoke('storage:clear-all');
    },

    // Limits
    async getTodayLimits() {
        const result = await ipcRenderer.invoke('storage:get-today-limits');
        return result.success ? result.data : { flash: { count: 0 }, flashLite: { count: 0 } };
    },
};

// Cache for preferences to avoid async calls in hot paths
let preferencesCache = null;

async function loadPreferencesCache() {
    preferencesCache = await storage.getPreferences();
    return preferencesCache;
}

// Initialize preferences cache
loadPreferencesCache();

function getPreferencesCache() {
    return preferencesCache;
}

module.exports = { storage, loadPreferencesCache, getPreferencesCache };
