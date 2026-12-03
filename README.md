<div align="center">

<img src="src/assets/logo.png" alt="Cheating Daddy logo" width="96" height="96" />

# Cheating Daddy

**CLI & Offline Whisper Edition**

An open-source desktop AI assistant for meetings and study. It transcribes speech, analyzes your screen when you ask,
and answers using your own **Claude Pro** or **Google AI Pro** subscription, your own **API keys**, a mix of both — or fully offline. A built-in teleprompter scrolls your own speeches while you talk.

[![Release](https://img.shields.io/github/v/release/Jenakonda/cheating-daddy-Modify?style=flat-square&color=8b9cff)](https://github.com/Jenakonda/cheating-daddy-Modify/releases)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-8b9cff?style=flat-square)](LICENSE)
![Platform](https://img.shields.io/badge/platform-Windows-2c2c32?style=flat-square)
![Electron](https://img.shields.io/badge/Electron-30-2c2c32?style=flat-square&logo=electron&logoColor=white)

[**Download**](https://github.com/Jenakonda/cheating-daddy-Modify/releases) ·
[Quick start](#-quick-start) ·
[Features](#-features) ·
[Shortcuts](#-keyboard-shortcuts) ·
[Privacy](#-privacy--local-data)

<br />

<img src="docs/screenshots/home.png" alt="Home screen" width="760" />

</div>

<br />

## ✨ Features

|                             |                                                                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 🖥️ **Transparent overlay**  | Always-on-top window with content protection — hidden from screen shares and screenshots on Windows.                            |
| 🎙️ **Local voice-to-text**  | `whisper.cpp` with Vulkan GPU acceleration and a safe CPU fallback. No STT API keys.                                            |
| 🧠 **Bring your own AI**    | Claude Code CLI, Google Antigravity CLI (`agy`), Gemini / Groq keys, or a local GGUF model.                                     |
| 🔀 **Mixed mode**           | Choose per task: for example voice over Gemini Live and screen analysis through your CLI subscription.                          |
| 🔑 **Backup API keys**      | Add any number of Gemini and Groq keys; the next one takes over when a key is rate-limited or rejected.                         |
| 🎛️ **Model choice**         | Pick the Gemini models yourself, type any model ID, or load the list your key can use.                                          |
| 🔁 **Live provider switch** | Swap between Claude and Gemini mid-session with context preserved, plus auto-fallback on rate limits.                           |
| 📂 **Context folder**       | Drop slides, PDFs, docs and notes — answers are grounded in your own material.                                                  |
| 🎯 **Presets**              | Job interview, exam, meeting, sales call, presentation, negotiation — plus your own custom presets with saved instructions.     |
| 📜 **Teleprompter**         | Keep your speeches and read them while they scroll by themselves or by hand.                                                    |
| 📝 **Live transcript**      | See what was heard (You / Speaker) in CLI (with Whisper) and Local sessions. Fix a word with **Edit**, or send it with **Ask**. |
| 📋 **Copy & export**        | Copy any answer or a single code block, or export a whole session from History as a Markdown file.                              |
| ✂️ **Quick follow-ups**     | **Shorter**, **More detail** and **Code example** buttons refine the latest answer without typing.                              |
| 🖼️ **Paste a screenshot**   | `Ctrl+V` attaches a picture from the clipboard; press Enter, or add a question first.                                           |
| 🖥️ **Monitor choice**       | With two or more monitors, choose which one **Analyze Screen** sees, even during a session.                                     |
| ⏸️ **Pause listening**      | Stop sending audio with one button or shortcut; a small level meter shows that sound is coming in.                              |
| 🟢 **Subscription status**  | A status dot on the provider pill shows whether Claude or Gemini is working, rate-limited or needs sign-in.                     |
| 🗂️ **Data control**         | See what is stored and how big it is, clear it by category, and auto-delete old history after 7, 30 or 90 days.                 |
| 🌍 **Multilingual**         | Auto-detect speech language; pick the response language (including Ukrainian).                                                  |
| 🎤 **Better recognition**   | Switch to the Large v3 Turbo model for non-English speech and add vocabulary hints for names and terms.                         |
| ⌨️ **Keyboard-first**       | Global shortcuts you can rebind in Settings.                                                                                    |

<br />

<div align="center">
<img src="docs/screenshots/mixed.png" alt="Mixed mode: choose a provider per task" width="49%" />
<img src="docs/screenshots/keys.png" alt="Backup API keys and Gemini model choice" width="49%" />
<img src="docs/screenshots/live.png" alt="Live session with transcript" width="49%" />
<img src="docs/screenshots/ai-context.png" alt="Custom presets" width="49%" />
<img src="docs/screenshots/settings.png" alt="Settings" width="49%" />
<img src="docs/screenshots/data.png" alt="Data and storage" width="49%" />
</div>

<br />

## 🚀 Quick start

### Option 1 — Windows installer or portable ZIP (no Node.js needed)

1. Download **`Cheating-Daddy-Setup.exe`** (installer) or **`Cheating.Daddy-win32-x64-*.zip`** (portable) from the [**Releases**](https://github.com/Jenakonda/cheating-daddy-Modify/releases) page.
2. Run the installer, or extract the ZIP and start `Cheating Daddy.exe`.
    > First launch on an unsigned build: Windows SmartScreen → **More info** → **Run anyway**.
3. On **Home**, pick a mode with the tabs at the top:
    - **CLI:** under **CLI Availability**, click **Install & Sign In** on the **Claude CLI** or **Gemini (`agy`)** card. The CLI is installed and you sign in with your subscription in one click.
    - **API:** open the **Gemini** section and paste your [API key](https://aistudio.google.com/apikey).

### Option 2 — Run from source

<details>
<summary><b>Show developer setup</b></summary>

<br />

Ready-made downloads are built for Windows only. macOS can run from source but is not tested in this fork.

**Prerequisites:** [Node.js](https://nodejs.org/) v22+ and, for CLI mode, at least one subscription CLI:

| CLI                                   | Install                                                                                                     |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Claude Code** (Claude Pro / Max)    | `irm https://claude.ai/install.ps1 \| iex` or `npm install -g @anthropic-ai/claude-code`, then run `claude` |
| **Antigravity `agy`** (Google AI Pro) | `irm https://antigravity.google/cli/install.ps1 \| iex`, then run `agy` (macOS: `install.sh`)               |

```bash
git clone https://github.com/Jenakonda/cheating-daddy-Modify.git
cd cheating-daddy-Modify
npm install
npm start
```

> **npm 11+:** if launching fails with `Electron binary not found`, run `node node_modules/electron/install.js` once.

| Command             | What it does                                                  |
| ------------------- | ------------------------------------------------------------- |
| `npm start`         | Console-less launch (or double-click `Start-Silent.vbs`)      |
| `npm run start:dev` | Development launch with terminal logs                         |
| `npm test`          | Run the automated test suite                                  |
| `npm run make`      | Build the Windows installer and portable ZIP into `out/make/` |

</details>

<br />

## 🤖 AI provider modes

| Mode                | Needs                       | Good for                                                                   |
| ------------------- | --------------------------- | -------------------------------------------------------------------------- |
| **CLI** _(default)_ | Claude Pro / Google AI Pro  | No API keys. Claude models + effort, all live `agy` models, auto-fallback. |
| **API**             | Gemini Live / Groq API keys | The fastest voice answers, with your own keys and the models you choose.   |
| **Local AI**        | Nothing — runs on your PC   | Fully offline: `llama.cpp` language model + `whisper.cpp` transcription.   |
| **Mixed**           | A CLI and API keys          | A different provider for voice questions, screen analysis and typed input. |

Switch modes with the tabs at the top of **Home**.

**API and Mixed modes**

- **Models.** The defaults are `gemini-3.8-live` (voice) and `gemini-3.8-flash` (screen analysis). Google retires models from time to time: choose another one on Home. A busy screen analysis model is retried and then replaced by a backup model, and the answer says so.
- **Speech recognition.** Gemini Live receives the **Speech Language** from Settings and your **Vocabulary hints** (**Home → Gemini**, separated by commas). Google treats them as hints, so a phrase, especially a short one, can still be written in another language. **Auto-detect** sends no language.
- **Backup keys.** Press **+ Add backup key** under Gemini or Groq. Google counts Gemini limits per project, so keys from the same project share one quota.
- **Long sessions.** A dropped Gemini Live connection is reconnected and the conversation resumed.
- **Mixed mode context.** The CLI receives what the API answered. Gemini Live does not hear about CLI answers to spoken questions, and learns a screen analysis answer only with your next typed message.

<br />

## 🧰 During a session

- **Speaking during an answer.** In **CLI** and **Local** modes, what is said while an answer is being generated is sent to the model as one message right after it.
- **Pause.** **Listen** in the top bar (or <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd>) switches to **Paused**: no audio goes to transcription or to the AI until you resume. The audio devices stay open. Typing, **Analyze Screen** and paste keep working.
- **Paste a screenshot.** Copy a region (on Windows <kbd>Win</kbd> + <kbd>Shift</kbd> + <kbd>S</kbd>), then press <kbd>Ctrl</kbd> + <kbd>V</kbd> in the session. A preview appears: <kbd>Enter</kbd> analyzes it, typed text is added as your question, **×** removes it.
- **Choose the monitor.** With two or more monitors, a selector appears on Home and in the top bar. Switching does not restart audio.
- **Refine an answer.** The follow-up buttons ask in your response language. They work on the latest answer, including a screen analysis or a pasted screenshot: when typed input goes to the API, that answer is sent along with your next typed message.

<br />

## 📜 Teleprompter

Open **Teleprompter** in the sidebar, write or paste a speech, and press **Start**.

<div align="center">
<img src="docs/screenshots/teleprompter-editor.png" alt="Teleprompter scripts and editor" width="49%" />
<img src="docs/screenshots/teleprompter.png" alt="Teleprompter reading screen with the reading line and controls" width="49%" />
</div>

- **Scripts** are saved as you type. **Import file** reads `.txt`, `.md`, `.docx`, `.pdf`, `.odt`, `.odp`, `.rtf`, `.html` and `.pptx`; from a presentation it takes the **speaker notes**, one part per slide.
- A line in `[square brackets]` is a note to yourself: it is highlighted and not counted in the reading time.
- **Auto** scrolls at 60–220 words per minute, after an optional 3-2-1 countdown; a click on the text starts and pauses it. **Manual** moves line by line. The mouse wheel works in both.
- Text size, column width and speed are remembered. The remaining time and a progress bar show where you are; click the bar to jump.

| In the teleprompter      | Keys                                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Play / pause (Auto)      | <kbd>Space</kbd>, <kbd>Ctrl</kbd> + <kbd>Enter</kbd>, <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd>                                     |
| Previous / next line     | <kbd>↑</kbd> / <kbd>↓</kbd>, <kbd>PageUp</kbd> / <kbd>PageDown</kbd> (presentation clickers), <kbd>Ctrl</kbd> + <kbd>[</kbd> / <kbd>]</kbd> |
| Scroll a little          | <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>↑</kbd> / <kbd>↓</kbd>                                                                            |
| Slower / faster          | <kbd>←</kbd> / <kbd>→</kbd>                                                                                                                 |
| From the start / go back | <kbd>Home</kbd> / <kbd>Esc</kbd>                                                                                                            |

The keys with <kbd>Ctrl</kbd> also work while another app is in front; the others need the window to be focused. On macOS use <kbd>⌘</kbd> instead of <kbd>Ctrl</kbd>.

<br />

## 🎙️ Offline voice transcription

Verified `whisper.cpp` binaries and quantized models (`small-q5_1`, `base-q5_1`, `large-v3-turbo-q5_0`, …) are downloaded automatically when you start your first session. Vulkan GPU acceleration is enabled on supported Windows GPUs and falls back to CPU (`-ng`) if GPU initialization fails.

| Audio input mode        | Captures                                                                                                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **System audio only**   | Remote speakers (Zoom, Meet, browser output).                                                                                                                             |
| **Microphone only**     | Your own voice.                                                                                                                                                           |
| **Microphone + system** | Both. Your speech is buffered quietly as _silent microphone context_ and attached when the other side replies — or press **Continue** to get a 1–2 sentence continuation. |

<br />

## 📂 Context folder

Drop files into the context folder right from **Home** or **AI Customization**.

- **Formats:** `.pptx` (slides + speaker notes), `.odp`, `.pdf` (per page, Unicode-safe), `.docx`, `.odt`, `.rtf`, `.xlsx`, `.html`, `.md`, `.txt`, `.csv`, `.json`, `.yaml` and source code.
- **Full** (up to 24,000 chars): everything is loaded into the session context, in CLI and API modes. For Gemini over the API you can raise the limit to 60,000 or 100,000 under **Home → Gemini**; a larger context uses more of your quota. With a Groq key, Groq answers and the limit stays at 24,000.
- **Smart search** (over the limit): a compact catalog goes into the prompt, and the best matching chunks (`[Context: file · Slide/Page]`) are attached to typed and spoken questions in CLI mode, to typed questions over the API, and to everything you ask Groq by text or voice. For spoken questions **Gemini Live** searches the folder itself with a function call. Screen analysis gets only the catalog. The search matches words rather than meaning, so use the terms of your files.
- **Local mode** switches to the catalog above 10,000 chars.
- **Not a limit.** The files and the preset help the AI but do not restrict its topics: a question they do not cover is answered from general knowledge. Instructions you write inside a file or in AI Customization are followed, so they can restrict the answers.

<br />

## ⌨️ Keyboard shortcuts

All shortcuts are global. To change one, click its field in **Settings** and press the new combination (<kbd>Esc</kbd> cancels). Duplicates, and combinations taken by the system or another app, are flagged under the field. Letters and punctuation are recorded by key position, so recording also works with the Ukrainian layout.

| Action                             | Windows                                                          | macOS                                                         |
| ---------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------- |
| Start session / **Analyze screen** | <kbd>Ctrl</kbd> + <kbd>Enter</kbd>                               | <kbd>⌘</kbd> + <kbd>Enter</kbd>                               |
| Pause / resume listening           | <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd>                | <kbd>⌘</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd>                |
| Toggle click-through               | <kbd>Ctrl</kbd> + <kbd>M</kbd>                                   | <kbd>⌘</kbd> + <kbd>M</kbd>                                   |
| Show / hide window                 | <kbd>Ctrl</kbd> + <kbd>\\</kbd>                                  | <kbd>⌘</kbd> + <kbd>\\</kbd>                                  |
| Previous / next response           | <kbd>Ctrl</kbd> + <kbd>[</kbd> / <kbd>]</kbd>                    | <kbd>⌘</kbd> + <kbd>[</kbd> / <kbd>]</kbd>                    |
| Scroll response                    | <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>↑</kbd> / <kbd>↓</kbd> | <kbd>⌘</kbd> + <kbd>Shift</kbd> + <kbd>↑</kbd> / <kbd>↓</kbd> |
| Move overlay                       | <kbd>Ctrl</kbd> + <kbd>←↑↓→</kbd>                                | <kbd>⌥</kbd> + <kbd>←↑↓→</kbd>                                |
| Emergency erase & quit             | <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>E</kbd>                | <kbd>⌘</kbd> + <kbd>Shift</kbd> + <kbd>E</kbd>                |

<br />

## 🔒 Privacy & local data

Preferences, credentials, session history, teleprompter scripts, downloaded binaries and models, and the default context folder live **outside the repository**, on your machine only:

| OS          | Location                                              |
| ----------- | ----------------------------------------------------- |
| **Windows** | `%APPDATA%\cheating-daddy-config`                     |
| **macOS**   | `~/Library/Application Support/cheating-daddy-config` |

API keys, including backup keys, are stored encrypted with your operating system (Windows DPAPI, macOS Keychain) when it is available. If a settings file is damaged, it is kept with `.damaged-<time>` added to its name and replaced with defaults; nothing else is deleted. History and diagnostic logs are **not** encrypted. The logs contain recognised speech and answers (for Gemini Live also the received messages with reply audio); clear them under **Settings → Data and storage**. Automatic deletion applies to history only. Nothing personal is ever committed to this repository. Local mode keeps transcription and the language model entirely on-device.

<br />

## 🛠️ Development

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

## 🙏 Credits & license

A fork of [**sohzm/cheating-daddy**](https://github.com/sohzm/cheating-daddy), extended with CLI Pro mode, GPU Whisper, the context folder and a redesigned interface. Released under the [GPL-3.0 license](LICENSE).

> Use responsibly and follow the rules of your school, employer and the platforms you use it on.
