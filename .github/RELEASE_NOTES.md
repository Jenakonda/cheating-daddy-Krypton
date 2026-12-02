## Cheating Daddy 0.14.2 — Fewer refusals outside the context

### Fixed

- The AI could refuse a question that your role or context files did not cover, for example "I specialize in exam questions". The prompt now says that the role and the files are help, not a limit: such a question is answered from general knowledge, and when the AI is not sure of a fact it says so instead of guessing. Your own instructions still take precedence and can restrict the AI.

Instructions written inside a context file count as your own instructions, so a line such as "Do not name philosophers" is still followed. Remove it from the file if you want names.

### Install

Download **`Cheating-Daddy-Setup.exe`** (installer) or the **portable ZIP** below. On an unsigned build, click **More info → Run anyway** in Windows SmartScreen once.
