## Cheating Daddy Krypton 0.16.3 — the quit shortcut no longer erases your data

**Update if you use 0.16.2 or earlier:** there <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>E</kbd> quits the app **and deletes all your data**.

### Changed

- <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>E</kbd> is now **Hide & Quit**: it hides the window, closes the session and the app and deletes nothing. The combination can be changed in **Settings**. To remove your data, use **Delete all data** there.
- Diagnostic logs are **off** unless you turn them on under **Settings → Data and storage**, and no longer contain audio.
- Automatic deletion applies to diagnostic logs as well as history. If you have it turned on, older logs are removed too.

### Fixed

- A setting, key or conversation that could not be saved is now reported, and **Delete all data** no longer reports success when it failed.
- A settings, key or history file that cannot be read for the moment is left as it is instead of being overwritten.
- A microphone or system sound recording that starts after the session has ended is released at once.
- A request to the local model is cancelled when the session ends, and gives up after 5 minutes of silence.
- Groq answers one question at a time.
- Cancelling a CLI start works while the context folder is still being read.
- Gemini Live: part of an old answer no longer appears at the start of the next session's first answer, and after a reconnect in the middle of an answer the next question reaches Groq again.

### Coming from an older version

- Logs written by earlier versions stay until you clear them or automatic deletion removes them.
- [0.16.0](https://github.com/Jenakonda/cheating-daddy-Krypton/releases/tag/v0.16.0) renamed the app to **Cheating Daddy Krypton**, added Linux and removed macOS. Your settings, keys and history stay as they are. On Windows the installer replaces the old `Cheating Daddy` shortcuts; a copy pinned to the taskbar has to be pinned again.

Linux support is new and has been tried by hand on Ubuntu 26.04 only. Some things differ there:

- Screen sharing and screenshots **do** show the window.
- Global shortcuts, **Hide & Quit** among them, work only while the app has the keyboard.
- Ubuntu 23.10 and newer block the sandbox an AppImage needs: use the `.deb`.

### Install

**Windows:** download **`Cheating-Daddy-Krypton-Setup.exe`** (installer) or the **portable ZIP** below. On an unsigned build, click **More info → Run anyway** in Windows SmartScreen once.

**Ubuntu, Debian:** download the `.deb` and run `sudo apt install ./cheating-daddy_*_amd64.deb` in its folder.

**Other distributions:** download the AppImage, allow it to run (`chmod +x Cheating*.AppImage`) and start it. Install `parec` and the OpenMP library (`libgomp`) yourself.
