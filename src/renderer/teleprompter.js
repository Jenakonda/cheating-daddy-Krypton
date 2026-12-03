// The teleprompter's storage, file import and shared logic, as the UI sees them.
const { ipcRenderer } = require('electron');
const lib = require('../utils/teleprompter.js');

const teleprompter = {
    lib,
    // null when the scripts cannot be read: an empty list would then be saved over them
    async get() {
        const result = await ipcRenderer.invoke('teleprompter:get');
        return result.success ? result.data : null;
    },
    async save(changes) {
        return ipcRenderer.invoke('teleprompter:save', changes);
    },
    async importFile() {
        return ipcRenderer.invoke('teleprompter:import');
    },
};

module.exports = { teleprompter };
