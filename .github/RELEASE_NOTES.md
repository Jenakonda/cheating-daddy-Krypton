## Cheating Daddy Krypton 0.16.0 — Linux and a new name

### New name and icon

The app is now **Cheating Daddy Krypton**, with the krypton cell of the periodic table as its icon. Your settings, keys and history stay as they are. On Windows the installer replaces the old `Cheating Daddy` shortcuts with new ones; a copy pinned to the taskbar has to be pinned again.

### Added

**Linux (x64)**, as a `.deb` package and an AppImage.

- The computer's sound is recorded with `parec` (PulseAudio or PipeWire); the `.deb` installs it.
- Local mode downloads and runs its speech recognition and language model on Linux too.
- On a Wayland desktop the app restarts itself under XWayland, so that the window can be moved and kept on top.
- `claude`, `agy` and `gemini` are also found in Node versions installed with nvm, and **Sign In** opens your terminal program.
- Without a system keyring the app warns that API keys are saved without protection.

Linux support is new and has been tried on Ubuntu 26.04 only. Some things differ there:

- Screen sharing and screenshots **do** show the window.
- Global shortcuts work only while the app has the keyboard.
- Ubuntu 23.10 and newer block the sandbox an AppImage needs: use the `.deb`.

### Changed

- Electron is updated from 30 to 45.
- macOS is no longer supported.

### Fixed

- Saving one API key no longer erases other saved keys that cannot be opened at that moment.
- Windows: Local mode unpacks its downloads also when the app was started from PowerShell 7.

### Install

**Windows:** download **`Cheating-Daddy-Krypton-Setup.exe`** (installer) or the **portable ZIP** below. On an unsigned build, click **More info → Run anyway** in Windows SmartScreen once.

**Ubuntu, Debian:** download the `.deb` and run `sudo apt install ./cheating-daddy_*_amd64.deb` in its folder.

**Other distributions:** download the AppImage, allow it to run (`chmod +x Cheating*.AppImage`) and start it. Install `parec` and the OpenMP library (`libgomp`) yourself.
