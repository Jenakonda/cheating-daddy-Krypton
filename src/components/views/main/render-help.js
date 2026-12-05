// The help dialogs of the Home screen.
// Each function draws into the shadow root of MainView, which is passed in as `view`.
import { html } from '../../../assets/lit-core-2.7.4.min.js';

export function renderCliHelp(view, closeIcon) {
    return html`
        <div class="help-dialog-backdrop" @click=${view._closeCliHelp}>
            <section class="help-dialog" role="dialog" aria-modal="true" aria-labelledby="cli-help-title" @click=${view._handleHelpDialogClick}>
                <div class="help-dialog-header">
                    <div id="cli-help-title" class="help-dialog-title">CLI Subscription Setup</div>
                    <button class="help-btn" @click=${view._closeCliHelp} aria-label="Close CLI setup help">${closeIcon}</button>
                </div>

                <div class="help-content">
                    <div class="help-section">
                        <div class="help-section-title">1. Claude Code CLI (Claude Pro / Max)</div>
                        <div class="help-section-text">Install automatically with the button below (or via PowerShell / npm) and sign in:</div>
                        <code class="help-code">irm https://claude.ai/install.ps1 | iex</code>
                        <code class="help-code">npm install -g @anthropic-ai/claude-code && claude</code>
                        <div class="help-actions-row">
                            <button
                                type="button"
                                class="cli-setup-btn primary"
                                ?disabled=${view._launchingCliSetup === 'claude'}
                                @click=${() => view._launchCliSetup('claude', 'install')}
                            >
                                ${view._launchingCliSetup === 'claude' ? 'Opening...' : 'Install & Sign In (Claude)'}
                            </button>
                        </div>
                    </div>

                    <div class="help-section">
                        <div class="help-section-title">2. Google Antigravity CLI — agy (Google AI Pro)</div>
                        <div class="help-section-text">
                            Install automatically with the button below (or via PowerShell), then sign in with your Google AI Pro account:
                        </div>
                        <code class="help-code">irm https://antigravity.google/cli/install.ps1 | iex</code>
                        <code class="help-code">agy</code>
                        <div class="help-actions-row">
                            <button
                                type="button"
                                class="cli-setup-btn primary"
                                ?disabled=${view._launchingCliSetup === 'gemini'}
                                @click=${() => view._launchCliSetup('gemini', 'install')}
                            >
                                ${view._launchingCliSetup === 'gemini' ? 'Opening...' : 'Install & Sign In (agy)'}
                            </button>
                        </div>
                    </div>

                    <div class="help-section">
                        <div class="help-section-title">3. Live Switching & Auto-Fallback</div>
                        <div class="help-section-text">
                            During a session, click the <strong>[Claude ⇄]</strong> / <strong>[Gemini ⇄]</strong> badge in the top bar to switch
                            providers at any time. If one CLI hits a subscription quota limit, the other takes over automatically with conversation
                            context preserved.
                        </div>
                    </div>

                    <div class="help-section">
                        <div class="help-section-title">4. Local Whisper Voice Transcription</div>
                        <div class="help-section-text">
                            Speech is transcribed locally with whisper.cpp (no external STT API keys required). Choose a multilingual model (e.g.
                            <strong>Base Multilingual</strong>) and select <strong>Ukrainian</strong> or <strong>Auto-detect</strong> in Settings.
                        </div>
                    </div>
                </div>
            </section>
        </div>
    `;
}

export function renderLocalHelp(view, closeIcon) {
    return html`
        <div class="help-dialog-backdrop" @click=${view._closeLocalHelp}>
            <section class="help-dialog" role="dialog" aria-modal="true" aria-labelledby="local-help-title" @click=${view._handleHelpDialogClick}>
                <div class="help-dialog-header">
                    <div id="local-help-title" class="help-dialog-title">Local AI setup</div>
                    <button class="help-btn" @click=${view._closeLocalHelp} aria-label="Close Local AI help">${closeIcon}</button>
                </div>

                <div class="help-content">
                    <div class="help-section">
                        <div class="help-section-title">Native local AI</div>
                        <div class="help-section-text">
                            Cheating Daddy Krypton runs llama.cpp and whisper.cpp directly. Everything stays on your computer — no external AI service
                            or Ollama installation is required.
                        </div>
                    </div>

                    <div class="help-section">
                        <div class="help-section-title">Automatic setup</div>
                        <div class="help-section-text">
                            The correct native runners, selected Whisper model, and language model are downloaded and checksum-verified on first use.
                            They are stored in the app's config directory.
                        </div>
                    </div>

                    <div class="help-section">
                        <div class="help-section-title">Default model</div>
                        <div class="help-models">
                            <div class="help-model">
                                <span class="help-model-name">Qwen3.5 4B Q4_K_M</span><span>About 2.7 GB — balanced local quality and speed</span>
                            </div>
                        </div>
                    </div>

                    <div class="help-section">
                        <div class="help-section-title">Whisper</div>
                        <div class="help-section-text">
                            The selected whisper.cpp model is downloaded automatically once and kept in the config directory.
                        </div>
                    </div>

                    <hr class="help-divider" />

                    <div class="help-section">
                        <div class="help-section-title">Computer hanging or slow?</div>
                        <div class="help-section-text">
                            Running models locally uses a lot of RAM and CPU. If your computer slows down or freezes, it's likely the LLM. Switch back
                            to API mode if you want to use a hosted provider instead.
                        </div>
                    </div>

                    <button
                        class="help-cloud-btn"
                        @click=${() => {
                            view._closeLocalHelp();
                            view._saveMode('byok');
                        }}
                    >
                        Switch to API
                    </button>
                </div>
            </section>
        </div>
    `;
}
