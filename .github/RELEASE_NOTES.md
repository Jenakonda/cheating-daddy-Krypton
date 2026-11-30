## Cheating Daddy 0.14.1 — Speech language for Gemini Live

### Fixed

- In **API** mode, and in **Mixed** mode with voice on the API, Gemini Live was not told the **Speech Language** and guessed it for every phrase, so short phrases were often written down in another language. The chosen language is now sent as a hint. **Auto-detect** sends none.

### Added

- Your **Vocabulary hints** are sent to Gemini Live too, and can be edited under **Home → Gemini** (separate the words with commas).

Google treats both as hints, so a phrase can still be recognised wrongly. If Gemini refuses them, the app connects without them.

### Install

Download **`Cheating-Daddy-Setup.exe`** (installer) or the **portable ZIP** below. On an unsigned build, click **More info → Run anyway** in Windows SmartScreen once.
