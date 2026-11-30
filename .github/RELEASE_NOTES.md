## Cheating Daddy 0.14.0 — Larger context folder and reliability fixes

### Context folder

- Gemini over the API can load up to **60,000** or **100,000** characters of the folder in full (**Home → Gemini**). The default stays 24,000. With a Groq key, Groq answers and the limit stays 24,000.
- Over the limit, matching passages are now attached to typed questions over the API and to Groq requests, and **Gemini Live** searches the folder itself for spoken questions.
- Fixed a crash in the folder search when two or more passages matched, which also affected **CLI** mode.

### Fixed

- A damaged settings file no longer wipes your data: it is kept as `…damaged-<time>`, and the other files stay.
- **Delete all data** and **Restore all settings** ask for a second click. Restore sets the speech language back to Auto.
- **CLI** and **Local**: speech is recognised while an answer is generated and sent as one message right after it (the newest 12 phrases).
- A session can only be started once at a time, and <kbd>Ctrl</kbd> + <kbd>Enter</kbd> on Home runs the same checks as **Start**.
- A restarted Claude or Antigravity process receives the conversation again.
- An API request that stays silent for 60 seconds ends with a message; Gemini screen analysis tries a backup model.
- **Local** mode answers one request at a time, each in its own block.
- **Gemini Live** (without a Groq key): typed questions, and questions spoken before the previous turn ended, are saved to History.
- macOS: **Microphone only** no longer captures system audio.

### Changed

- The **Transcript** button is shown only where it fills: **CLI** with Whisper and **Local** sessions (in Mixed mode, when voice goes to the CLI).

### Install

Download **`Cheating-Daddy-Setup.exe`** (installer) or the **portable ZIP** below. On an unsigned build, click **More info → Run anyway** in Windows SmartScreen once.
