<div align="center">

<img src="src/assets/logo.png" alt="Cheating Daddy Krypton logo" width="96" height="96" />

# Cheating Daddy Krypton

**An open-source AI companion for meetings, study and speeches**

It listens, looks at your screen when you ask, and answers with the AI **you** choose:<br />
your Claude or Google AI Pro subscription, your own API keys, or a model running entirely on your PC.

[**Download**](https://github.com/Jenakonda/cheating-daddy-Krypton/releases/latest) ·
[**Modes**](#four-ways-to-think) ·
[**Teleprompter**](#teleprompter) ·
[**Themes**](#nine-looks) ·
[**Quick start**](#quick-start) ·
[**Shortcuts**](#keyboard-shortcuts) ·
[**Privacy**](#privacy-and-local-data)

[![Release](https://img.shields.io/github/v/release/Jenakonda/cheating-daddy-Krypton?style=flat-square&color=8b9cff&label=release)](https://github.com/Jenakonda/cheating-daddy-Krypton/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/Jenakonda/cheating-daddy-Krypton/ci.yml?branch=master&style=flat-square&label=tests)](https://github.com/Jenakonda/cheating-daddy-Krypton/actions)
![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Linux-1e293b?style=flat-square)
![Electron](https://img.shields.io/badge/Electron-45-1e293b?style=flat-square&logo=electron&logoColor=white)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-2563eb?style=flat-square)](LICENSE)

<img src="docs/media/hero.svg" width="100%" alt="The app in motion: choosing a provider, an answer arriving during a session, and the teleprompter scrolling" />

<sub>Animated from real screens of the app. Everything shown is invented sample data.</sub>

</div>

<br />

<img src="docs/media/highlights.svg" width="100%" alt="Highlights: answers as you listen, bring your own AI, context folder, teleprompter, local speech to text, no telemetry" />

<br />

## Four ways to think

<img src="docs/media/modes.svg" width="100%" alt="Voice, screen and typed questions go through your preset and context to a CLI subscription, API keys or a local model" />

| Mode                | Needs                       | Good for                                                                   |
| ------------------- | --------------------------- | -------------------------------------------------------------------------- |
| **CLI** _(default)_ | Claude Pro / Google AI Pro  | No API keys. Claude models + effort, all live `agy` models, auto-fallback. |
| **API**             | Gemini Live / Groq API keys | The fastest voice answers, with your own keys and the models you choose.   |
| **Local AI**        | Nothing, runs on your PC    | Fully offline: `llama.cpp` language model + `whisper.cpp` transcription.   |
| **Mixed**           | A CLI and API keys          | A different provider for voice questions, screen analysis and typed input. |

Switch modes with the tabs at the top of **Home**.

<details>
<summary><b>Details of the API and Mixed modes</b></summary>

<br />

- **Models.** The defaults are `gemini-3.8-live` (voice) and `gemini-3.8-flash` (screen analysis). Google retires models from time to time: choose another one on Home. A busy screen analysis model is retried and then replaced by a backup model, and the answer says so.
- **Speech recognition.** Gemini Live receives the **Speech Language** from Settings and your **Vocabulary hints** (**Home → Gemini**, separated by commas). Google treats them as hints, so a phrase, especially a short one, can still be written in another language. **Auto-detect** sends no language.
- **Backup keys.** Press **+ Add backup key** under Gemini or Groq. Google counts Gemini limits per project, so keys from the same project share one quota.
- **Long sessions.** A dropped Gemini Live connection is reconnected and the conversation resumed.
- **Mixed mode context.** The CLI receives what the API answered. Gemini Live does not hear about CLI answers to spoken questions, and learns a screen analysis answer only with your next typed message.

</details>

<br />

## Teleprompter

<table>
<tr>
<td width="58%">
<img src="docs/media/teleprompter.svg" width="100%" alt="A speech scrolling past the reading line" />
</td>
<td width="42%">

**Write it once, read it calmly.**

Open **Teleprompter** in the sidebar, write or paste a speech, and press **Start**.

- Scrolls at **60–220 words per minute**, after an optional 3-2-1
- Or move **line by line**, with the wheel, arrows or a clicker
- Reads `.txt` `.md` `.docx` `.pdf` and more
- From `.pptx` it takes your **speaker notes**
- `[Notes in brackets]` are highlighted, not counted

</td>
</tr>
</table>

<details>
<summary><b>Everything about the teleprompter, and its keys</b></summary>

<br />

- **Scripts** are saved as you type. **Import file** reads `.txt`, `.md`, `.docx`, `.pdf`, `.odt`, `.odp`, `.rtf`, `.html` and `.pptx`; from a presentation it takes the speaker notes, one part per slide.
- A line in `[square brackets]` is a note to yourself: it is highlighted and not counted in the reading time.
- **Auto** scrolls by itself; a click on the text starts and pauses it. **Manual** moves line by line. The mouse wheel works in both.
- Text size, column width and speed are remembered. The remaining time and a progress bar show where you are; click the bar to jump.

| In the teleprompter      | Keys                                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Play / pause (Auto)      | <kbd>Space</kbd>, <kbd>Ctrl</kbd> + <kbd>Enter</kbd>, <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd>                                     |
| Previous / next line     | <kbd>↑</kbd> / <kbd>↓</kbd>, <kbd>PageUp</kbd> / <kbd>PageDown</kbd> (presentation clickers), <kbd>Ctrl</kbd> + <kbd>[</kbd> / <kbd>]</kbd> |
| Scroll a little          | <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>↑</kbd> / <kbd>↓</kbd>                                                                            |
| Slower / faster          | <kbd>←</kbd> / <kbd>→</kbd>                                                                                                                 |
| From the start / go back | <kbd>Home</kbd> / <kbd>Esc</kbd>                                                                                                            |

The keys with <kbd>Ctrl</kbd> also work while another app is in front; the others need the window to be focused.

</details>

<br />

## Your material in the answers

Drop files into the **context folder** from **Home** or **AI Customization**, and answers are grounded in your own slides, documents and notes.

`.pptx` slides and speaker notes · `.odp` · `.pdf` per page · `.docx` · `.odt` · `.rtf` · `.xlsx` · `.html` · `.md` · `.txt` · `.csv` · `.json` · `.yaml` · source code

<details>
<summary><b>Full text or smart search: how a large folder is handled</b></summary>

<br />

- **Full** (up to 24,000 chars): everything is loaded into the session context, in CLI and API modes. For Gemini over the API you can raise the limit to 60,000 or 100,000 under **Home → Gemini**; a larger context uses more of your quota. With a Groq key, Groq answers and the limit stays at 24,000.
- **Smart search** (over the limit): a compact catalog goes into the prompt, and the best matching chunks (`[Context: file · Slide/Page]`) are attached to typed and spoken questions in CLI mode, to typed questions over the API, and to everything you ask Groq by text or voice. For spoken questions **Gemini Live** searches the folder itself with a function call. Screen analysis gets only the catalog. The search matches words rather than meaning, so use the terms of your files.
- **Local mode** switches to the catalog above 10,000 chars.
- **Not a limit.** The files and the preset help the AI but do not restrict its topics: a question they do not cover is answered from general knowledge. Instructions you write inside a file or in AI Customization are followed, so they can restrict the answers.

</details>

<br />

## Nine looks

Change the whole mood in **Settings → Appearance**: pick a theme and set how see-through the window is.

<img src="docs/media/styles.svg" width="100%" alt="Nine theme cards spread into a fan, close into a deck, and are dealt one after another" />

<div align="center">

**Dark** · **Light** · **Midnight Blue** · **Sepia** · **Catppuccin Mocha** · **Gruvbox Dark** · **Rosé Pine** · **Solarized Dark** · **Tokyo Night**

</div>

**Presets** shape the answers: job interview, exam, meeting, sales call, presentation or negotiation, plus your own with saved instructions.

<br />

## Quick start

### Windows: installer or portable ZIP

1. Download **`Cheating-Daddy-Krypton-Setup.exe`** or **`Cheating.Daddy.Krypton-win32-x64-*.zip`** from the [**latest release**](https://github.com/Jenakonda/cheating-daddy-Krypton/releases/latest). No Node.js needed.
2. Run the installer, or extract the ZIP and start `Cheating Daddy Krypton.exe`.
    > First launch on an unsigned build: Windows SmartScreen → **More info** → **Run anyway**.

### Linux: `.deb` or AppImage (x64)

Linux packages are available from version 0.16.0. macOS is not supported.

- **Ubuntu, Debian:** download the `.deb` and run `sudo apt install ./cheating-daddy_*_amd64.deb` in its folder. This also installs what sound recording and Local mode need.
- **Other distributions:** download the AppImage, allow it to run (`chmod +x Cheating*.AppImage`) and start it. Install `parec` (`pulseaudio-utils` or `libpulse`) and the OpenMP library (`libgomp`) yourself. Ubuntu 23.10 and newer block the sandbox an AppImage needs, so use the `.deb` there.

<details>
<summary><b>What is different on Linux</b></summary>

<br />

- API keys need a keyring (GNOME Keyring or KWallet) to be protected. Without one the app says so beside the key fields.
- `claude`, `agy` and `gemini` are found on the `PATH`, in their usual folders and in Node versions installed with nvm, also when the app is started from the desktop menu. A CLI somewhere else can be set under **Custom CLI Executable Paths**. **Sign In** opens your terminal program.
- On a Wayland desktop the app restarts itself under XWayland, because a native Wayland window cannot be moved or kept on top. Start it with `--ozone-platform=wayland` to turn this off.
- Global shortcuts work only while the app has the keyboard. **Hide** minimizes the window, so bring it back from the dock.
- Screen sharing and screenshots **do** show the window: Linux has no content protection.

</details>

### First start

On **Home**, pick a mode with the tabs at the top:

- **CLI:** under **CLI Availability**, click **Install & Sign In** on the **Claude CLI** or **Gemini (`agy`)** card. The CLI is installed and you sign in with your subscription in one click.
- **API:** open the **Gemini** section and paste your [API key](https://aistudio.google.com/apikey).

<details>
<summary><b>Run from source</b></summary>

<br />

The app runs from source on Windows and Linux (x64).

**Prerequisites:** [Node.js](https://nodejs.org/) v22.12+ and, for CLI mode, at least one subscription CLI:

| CLI                                   | Install                                                                                                     |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Claude Code** (Claude Pro / Max)    | `irm https://claude.ai/install.ps1 \| iex` or `npm install -g @anthropic-ai/claude-code`, then run `claude` |
| **Antigravity `agy`** (Google AI Pro) | `irm https://antigravity.google/cli/install.ps1 \| iex`, then run `agy` (Linux: `install.sh`)               |

```bash
git clone https://github.com/Jenakonda/cheating-daddy-Krypton.git
cd cheating-daddy-Krypton
npm install
npm start
```

> Electron is downloaded on the first launch. If launching fails with `Electron binary not found`, run `node node_modules/electron/install.js` once.

**On Linux** (tried on Ubuntu 26.04) running from source needs a few more things:

- `npm install` needs npm 10 or newer. With an older one, run `npx --yes npm@11 install` and then `node node_modules/electron/install.js`.
- Install the sound recorder and the library of the local programs: `sudo apt install pulseaudio-utils libgomp1`.
- If launching fails with `SUID sandbox helper binary was found, but is not configured correctly` (Ubuntu 23.10 and newer), run this in the project folder, and again after Electron is updated:

    ```bash
    sudo chown root:root node_modules/electron/dist/chrome-sandbox
    sudo chmod 4755 node_modules/electron/dist/chrome-sandbox
    ```

- Because of the restart under XWayland, `npm run start:dev` gives the terminal back while the app is still running. To keep it attached, so that <kbd>Ctrl</kbd> + <kbd>C</kbd> stops the app, run `npm run start:dev -- -- --ozone-platform=x11`.

| Command             | What it does                                             |
| ------------------- | -------------------------------------------------------- |
| `npm start`         | Console-less launch (or double-click `Start-Silent.vbs`) |
| `npm run start:dev` | Development launch with terminal logs                    |
| `npm test`          | Run the automated test suite                             |
| `npm run make`      | Build the downloads for this system into `out/make/`     |

On Windows `npm run make` builds the installer and the portable ZIP. On Linux it builds the `.deb` and the AppImage, which needs `fakeroot` and `squashfs-tools`; the AppImage runtime is downloaded and its checksum checked.

</details>

<br />

## During a session

- **Speaking during an answer.** In **CLI** and **Local** modes, what is said while an answer is being generated is sent to the model as one message right after it.
- **Pause.** **Listen** in the top bar (or <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd>) switches to **Paused**: no audio goes to transcription or to the AI until you resume. The audio devices stay open. Typing, **Analyze Screen** and paste keep working.
- **Paste a screenshot.** Copy a region (on Windows <kbd>Win</kbd> + <kbd>Shift</kbd> + <kbd>S</kbd>), then press <kbd>Ctrl</kbd> + <kbd>V</kbd> in the session. A preview appears: <kbd>Enter</kbd> analyzes it, typed text is added as your question, **×** removes it.
- **Choose the monitor.** With two or more monitors, a selector appears on Home and in the top bar. Switching does not restart audio.
- **Refine an answer.** The follow-up buttons ask in your response language. They work on the latest answer, including a screen analysis or a pasted screenshot: when typed input goes to the API, that answer is sent along with your next typed message.

<details>
<summary><b>All the other features</b></summary>

<br />

| Feature                  | What it does                                                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| **Transparent overlay**  | Always-on-top window with content protection — hidden from screen shares and screenshots on Windows.                            |
| **Live transcript**      | See what was heard (You / Speaker) in CLI (with Whisper) and Local sessions. Fix a word with **Edit**, or send it with **Ask**. |
| **Live provider switch** | Swap between Claude and Gemini mid-session with context preserved, plus auto-fallback on rate limits.                           |
| **Subscription status**  | A status dot on the provider pill shows whether Claude or Gemini is working, rate-limited or needs sign-in.                     |
| **Copy and export**      | Copy any answer or a single code block, or export a whole session from History as a Markdown file.                              |
| **Multilingual**         | Auto-detect speech language; pick the response language (including Ukrainian).                                                  |
| **Better recognition**   | Switch to the Large v3 Turbo model for non-English speech and add vocabulary hints for names and terms.                         |
| **Data control**         | See what is stored and how big it is, clear it by category, and auto-delete old history and logs after 7, 30 or 90 days.        |
| **Keyboard-first**       | Global shortcuts you can rebind in Settings.                                                                                    |

</details>

<br />

## Offline voice transcription

Verified `whisper.cpp` binaries and quantized models (`small-q5_1`, `base-q5_1`, `large-v3-turbo-q5_0`, …) are downloaded automatically when you start your first session. Vulkan GPU acceleration is enabled on supported Windows GPUs and falls back to CPU (`-ng`) if GPU initialization fails. On Linux the local programs need the system library `libgomp1` (usually already installed) and speech recognition runs on the CPU; the language model of Local mode uses the GPU when the Vulkan loader (`libvulkan.so.1`) is installed.

On Linux the system audio is recorded from the default output with `parec` (package `pulseaudio-utils`; it works with PulseAudio and with PipeWire's PulseAudio service).

| Audio input mode        | Captures                                                                                                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **System audio only**   | Remote speakers (Zoom, Meet, browser output).                                                                                                                             |
| **Microphone only**     | Your own voice.                                                                                                                                                           |
| **Microphone + system** | Both. Your speech is buffered quietly as _silent microphone context_ and attached when the other side replies — or press **Continue** to get a 1–2 sentence continuation. |

<br />

## Keyboard shortcuts

All shortcuts are global. To change one, click its field in **Settings** and press the new combination (<kbd>Esc</kbd> cancels). Duplicates, and combinations taken by the system or another app, are flagged under the field. Letters and punctuation are recorded by key position, so recording also works with the Ukrainian layout.

| Action                             | Keys                                                             |
| ---------------------------------- | ---------------------------------------------------------------- |
| Start session / **Analyze screen** | <kbd>Ctrl</kbd> + <kbd>Enter</kbd>                               |
| Pause / resume listening           | <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd>                |
| Toggle click-through               | <kbd>Ctrl</kbd> + <kbd>M</kbd>                                   |
| Show / hide window                 | <kbd>Ctrl</kbd> + <kbd>\\</kbd>                                  |
| Previous / next response           | <kbd>Ctrl</kbd> + <kbd>[</kbd> / <kbd>]</kbd>                    |
| Scroll response                    | <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>↑</kbd> / <kbd>↓</kbd> |
| Move overlay                       | <kbd>Ctrl</kbd> + <kbd>←↑↓→</kbd>                                |
| Hide & quit at once                | <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>E</kbd>                |

**Hide & quit** closes the session and the app and deletes nothing. To remove your data, use **Delete all data** in Settings.

<br />

## Privacy and local data

Preferences, credentials, session history, teleprompter scripts, downloaded binaries and models, and the default context folder live **outside the repository**, on your machine only:

| OS          | Location                          |
| ----------- | --------------------------------- |
| **Windows** | `%APPDATA%\cheating-daddy-config` |
| **Linux**   | `~/.config/cheating-daddy-config` |

API keys, including backup keys, are stored encrypted with your operating system (Windows DPAPI, Linux keyring) when it is available. Without it they can be read by anybody who can read your files, and the app warns beside the key fields. If a settings file is damaged, it is kept with `.damaged-<time>` added to its name and replaced with defaults; nothing else is deleted. History and diagnostic logs are **not** encrypted. Diagnostic logs are **off** unless you turn them on under **Settings → Data and storage**; they contain recognised speech and answers, without audio, and can be cleared there. Logs written by earlier versions stay until you clear them or automatic deletion, which applies to history and logs, removes them. Nothing personal is ever committed to this repository. Local mode keeps transcription and the language model entirely on-device.

<br />

## Gallery

<details>
<summary><b>Screenshots of every screen</b></summary>

<br />

<div align="center">
<img src="docs/screenshots/home.png" alt="Home screen" width="49%" />
<img src="docs/screenshots/mixed.png" alt="Mixed mode: choose a provider per task" width="49%" />
<img src="docs/screenshots/keys.png" alt="Backup API keys and Gemini model choice" width="49%" />
<img src="docs/screenshots/live.png" alt="Live session with transcript" width="49%" />
<img src="docs/screenshots/teleprompter-editor.png" alt="Teleprompter scripts and editor" width="49%" />
<img src="docs/screenshots/teleprompter.png" alt="Teleprompter reading screen" width="49%" />
<img src="docs/screenshots/ai-context.png" alt="Custom presets" width="49%" />
<img src="docs/screenshots/settings.png" alt="Settings" width="49%" />
<img src="docs/screenshots/data.png" alt="Data and storage" width="49%" />
</div>

</details>

<br />

## Development

The UI is built with [Lit](https://lit.dev/) web components on [Electron](https://www.electronjs.org/) and packaged with Electron Forge.

```text
src/
├── index.html            design tokens and window shell
├── index.js              Electron main process
├── components/
│   ├── app/              app shell: sidebar, window controls, live bar
│   └── views/            Home, Assistant, AI Customization, Teleprompter, History, Settings, Help, Onboarding
├── renderer/             capture, provider start-up, storage bridge, themes
└── utils/                CLI runners, Gemini and Groq, mode routing, Whisper STT, context folder, teleprompter
```

Run `npm test` (and `npm run test:ui` for screen changes) before committing, and format only the files you touched with `npx prettier@3 --write <files>`. Releases are built by GitHub Actions when a `v*` tag is pushed.

<br />

## Credits and license

A fork of [**sohzm/cheating-daddy**](https://github.com/sohzm/cheating-daddy), extended with CLI Pro mode, GPU Whisper, the context folder, a teleprompter and a redesigned interface. Released under the [GPL-3.0 license](LICENSE).

> Use responsibly and follow the rules of your school, employer and the platforms you use it on.
