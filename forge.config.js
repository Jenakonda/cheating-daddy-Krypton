const { FusesPlugin } = require('@electron-forge/plugin-fuses');
const { FuseV1Options, FuseVersion } = require('@electron/fuses');
const { RUNTIME_PATH, fetchAppImageRuntime } = require('./scripts/appimage-runtime');

// Linux packages are built on Linux. Their program has the package's name, without spaces;
// Windows keeps "Cheating Daddy.exe", which the shortcuts of earlier installs point to.
const LINUX_NAME = 'cheating-daddy';
const LINUX_DESKTOP = {
    name: LINUX_NAME,
    bin: LINUX_NAME,
    productName: 'Cheating Daddy',
    genericName: 'AI Assistant',
    description: 'AI assistant for interviews and learning',
    categories: ['Development', 'Education'],
    icon: 'src/assets/logo.png',
};

module.exports = {
    packagerConfig: {
        asar: true,
        // docs holds the README pictures and animations, which the app does not use
        ignore: [/^\/docs(\/|$)/, /^\/test(-ui|-native)?(\/|$)/, /^\/scripts(\/|$)/, /^\/\.github(\/|$)/, /^\/Start-Silent\.vbs$/],
        name: 'Cheating Daddy',
        icon: 'src/assets/logo',
        ...(process.platform === 'linux' ? { executableName: LINUX_NAME } : {}),
    },
    hooks: {
        preMake: async () => {
            if (process.platform === 'linux') await fetchAppImageRuntime();
        },
    },
    rebuildConfig: {},
    makers: [
        {
            name: '@electron-forge/maker-squirrel',
            config: {
                name: 'cheating_daddy',
                productName: 'Cheating Daddy',
                shortcutName: 'Cheating Daddy',
                setupExe: 'Cheating-Daddy-Setup.exe',
                setupIcon: 'src/assets/logo.ico',
                createDesktopShortcut: true,
                createStartMenuShortcut: true,
            },
        },
        {
            name: '@electron-forge/maker-zip',
            platforms: ['win32'],
        },
        {
            name: '@electron-forge/maker-deb',
            platforms: ['linux'],
            config: {
                options: {
                    ...LINUX_DESKTOP,
                    section: 'devel',
                    maintainer: 'cheating-daddy-Modify',
                    homepage: 'https://github.com/Jenakonda/cheating-daddy-Modify',
                    // The library of the local programs and the recorder of the system sound
                    depends: ['libgomp1', 'pulseaudio-utils'],
                },
            },
        },
        {
            name: '@reforged/maker-appimage',
            platforms: ['linux'],
            config: {
                options: { ...LINUX_DESKTOP, runtime: RUNTIME_PATH },
            },
        },
    ],
    plugins: [
        {
            name: '@electron-forge/plugin-auto-unpack-natives',
            config: {},
        },
        // Fuses are used to enable/disable various Electron functionality
        // at package time, before code signing the application
        new FusesPlugin({
            version: FuseVersion.V1,
            [FuseV1Options.RunAsNode]: false,
            [FuseV1Options.EnableCookieEncryption]: true,
            [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
            [FuseV1Options.EnableNodeCliInspectArguments]: false,
            [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
            [FuseV1Options.OnlyLoadAppFromAsar]: true,
        }),
    ],
};
