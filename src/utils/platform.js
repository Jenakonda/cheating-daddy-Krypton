// What the app does differently on Windows and on Linux. No Electron imports, so it can be tested in Node.
// Differences that are only data stay with their feature: binary downloads, CLI install paths, the config folder.

function getPlatformTraits(platform = process.platform) {
    const windows = platform === 'win32';
    return {
        // Windows keeps the overlay above everything all the time, Linux only while a session is running
        alwaysOnTopAlways: windows,
        hideFromTaskbar: windows,
        // System sound can be unavailable on Linux: the session then goes on without it.
        // Windows always has a loopback device, so a failure there is a real error.
        continueWithoutSystemAudio: !windows,
        // The program that finds an executable on PATH
        commandLocator: windows ? 'where.exe' : 'which',
    };
}

module.exports = { getPlatformTraits };
