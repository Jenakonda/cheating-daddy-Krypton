## Cheating Daddy Krypton 0.16.1 — PowerShell 7 fixes

### Fixed

On Windows, when the app was started from **PowerShell 7** (for example with `npm start`), the Windows PowerShell it uses picked up modules it cannot run:

- the window of **Install** for the Claude and Antigravity CLIs did not find `Get-FileHash`, which their install scripts use;
- a download that could not be unpacked was treated as unpacked.

The app now starts Windows PowerShell with its own modules only, and reports an unpacking that fails.

### Coming from 0.15.0 or earlier

[0.16.0](https://github.com/Jenakonda/cheating-daddy-Krypton/releases/tag/v0.16.0) renamed the app to **Cheating Daddy Krypton**, added Linux and removed macOS. Your settings, keys and history stay as they are. On Windows the installer replaces the old `Cheating Daddy` shortcuts; a copy pinned to the taskbar has to be pinned again.

Linux support is new and has been tried on Ubuntu 26.04 only. Some things differ there:

- Screen sharing and screenshots **do** show the window.
- Global shortcuts work only while the app has the keyboard.
- Ubuntu 23.10 and newer block the sandbox an AppImage needs: use the `.deb`.

### Install

**Windows:** download **`Cheating-Daddy-Krypton-Setup.exe`** (installer) or the **portable ZIP** below. On an unsigned build, click **More info → Run anyway** in Windows SmartScreen once.

**Ubuntu, Debian:** download the `.deb` and run `sudo apt install ./cheating-daddy_*_amd64.deb` in its folder.

**Other distributions:** download the AppImage, allow it to run (`chmod +x Cheating*.AppImage`) and start it. Install `parec` and the OpenMP library (`libgomp`) yourself.
