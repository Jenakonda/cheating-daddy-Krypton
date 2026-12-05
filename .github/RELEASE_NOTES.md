## Cheating Daddy Krypton 0.16.2 — updated libraries

### Changed

- The Google library the app talks to Gemini with (`@google/genai`) is updated from 1.2.0 to 1.52.0. It brings in far fewer other packages: the app now ships 45 instead of 126.
- `npm audit` reports no known vulnerabilities in what the app ships (before: 13, two of them critical). Whether any of them could be used against the app was not checked.

### Coming from an older version

- [0.16.1](https://github.com/Jenakonda/cheating-daddy-Krypton/releases/tag/v0.16.1) fixed **Install** for the CLIs and the unpacking of Local mode downloads when the app was started from PowerShell 7.
- [0.16.0](https://github.com/Jenakonda/cheating-daddy-Krypton/releases/tag/v0.16.0) renamed the app to **Cheating Daddy Krypton**, added Linux and removed macOS. Your settings, keys and history stay as they are. On Windows the installer replaces the old `Cheating Daddy` shortcuts; a copy pinned to the taskbar has to be pinned again.

Linux support is new and has been tried on Ubuntu 26.04 only. Some things differ there:

- Screen sharing and screenshots **do** show the window.
- Global shortcuts work only while the app has the keyboard.
- Ubuntu 23.10 and newer block the sandbox an AppImage needs: use the `.deb`.

### Install

**Windows:** download **`Cheating-Daddy-Krypton-Setup.exe`** (installer) or the **portable ZIP** below. On an unsigned build, click **More info → Run anyway** in Windows SmartScreen once.

**Ubuntu, Debian:** download the `.deb` and run `sudo apt install ./cheating-daddy_*_amd64.deb` in its folder.

**Other distributions:** download the AppImage, allow it to run (`chmod +x Cheating*.AppImage`) and start it. Install `parec` and the OpenMP library (`libgomp`) yourself.
