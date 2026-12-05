const fs = require('fs');
const path = require('path');
const { getConfigDir, getPreferences } = require('../storage');

let logStream = null;
let isFirstEvent = true;
let currentLogPath = null;

/** The reply audio is bulky and says nothing that the transcript beside it does not. */
function withoutAudio(key, value) {
    if (typeof value?.data === 'string' && String(value.mimeType).startsWith('audio/')) {
        return { ...value, data: `[${value.data.length} characters of audio]` };
    }
    return value;
}

function startTransportLog(sessionId) {
    closeTransportLog();
    if (getPreferences().diagnosticLogsEnabled !== true) return;

    const logsDirectory = path.join(getConfigDir(), 'logs');
    fs.mkdirSync(logsDirectory, { recursive: true });

    currentLogPath = path.join(logsDirectory, `${sessionId}.json`);
    logStream = fs.createWriteStream(currentLogPath, { flags: 'w' });
    logStream.on('error', function (error) {
        console.error('Transport log stream error:', error.message);
    });
    isFirstEvent = true;
    logStream.write('[\n');

    logTransportEvent('session.started', { sessionId });
    console.log('Transport log:', currentLogPath);
}

function logTransportEvent(type, data) {
    if (!logStream) {
        return;
    }

    try {
        const event = {
            timestamp: Date.now(),
            type,
            data,
        };
        const prefix = isFirstEvent ? '' : ',\n';
        logStream.write(prefix + JSON.stringify(event, withoutAudio));
        isFirstEvent = false;
    } catch (error) {
        console.error('Failed to write transport log event:', error.message);
    }
}

function closeTransportLog() {
    if (!logStream) {
        return;
    }

    logTransportEvent('session.closed', {});
    logStream.end('\n]\n');
    logStream = null;
    currentLogPath = null;
    isFirstEvent = true;
}

module.exports = {
    startTransportLog,
    logTransportEvent,
    closeTransportLog,
};
