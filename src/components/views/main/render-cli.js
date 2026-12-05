// The Home screen in CLI mode. Mixed mode uses these sections too.
// Each function draws into the shadow root of MainView, which is passed in as `view`.
import { html } from '../../../assets/lit-core-2.7.4.min.js';
import {
    AUDIO_INPUT_OPTIONS,
    SPEECH_LANGUAGE_OPTIONS,
    CLAUDE_MODEL_PRESETS,
    CLAUDE_EFFORT_OPTIONS,
    EFFORT_TIER_LABELS,
    DEFAULT_AGY_MODELS,
    AGY_GROUP_ORDER,
    resolveAgyModelSelection,
} from './options.js';
import { renderStartButton, renderConfigChevron, renderWhisperSelect } from './render-common.js';

export function getWhisperModelShortLabel(view) {
    if (view._whisperModel === 'small-q5_1') return 'Small Q5';
    if (view._whisperModel === 'base-q5_1') return 'Base Q5';
    if (view._whisperModel === 'large-v3-turbo-q5_0') return 'Large v3 Turbo';
    return view._whisperModel;
}

export function getAudioModeShortLabel(view) {
    if (view._audioMode === 'mic_only') return 'Mic only';
    if (view._audioMode === 'both') return 'Mic + System';
    return 'System audio';
}

export function renderCliAudioControls(view) {
    const activeLanguage = view._selectedLanguage || view.selectedLanguage || 'auto';
    const hasPresetLanguage = SPEECH_LANGUAGE_OPTIONS.some(option => option.value === activeLanguage);
    const isEnglishOnlyModel = String(view._whisperModel || '').endsWith('.en');
    const isNonEnglishOrAuto = !String(activeLanguage).toLowerCase().startsWith('en');
    const isWeakMultilingualModel =
        (view._whisperModel === 'tiny' || view._whisperModel === 'base' || view._whisperModel === 'base-q5_1') && isNonEnglishOrAuto;
    const showWhisperWarning = (isEnglishOnlyModel || isWeakMultilingualModel) && isNonEnglishOrAuto;
    const isHeavyTurboModel = view._whisperModel === 'large-v3-turbo-q5_0';

    return html`
        <div class="form-group">
            <label class="form-label">Audio Input</label>
            <select .value=${view._audioMode} @change=${e => view._saveAudioMode(e.target.value)}>
                ${AUDIO_INPUT_OPTIONS.map(
                    option => html`<option value=${option.value} ?selected=${view._audioMode === option.value}>${option.label}</option>`
                )}
            </select>
            <div class="form-hint">Choose Microphone Only or Both if you are speaking; System Audio Only captures Zoom/Meet output.</div>
        </div>

        ${
            view._audioMode === 'both'
                ? html`
                      <label class="config-checkbox">
                          <input type="checkbox" .checked=${view._cliMicContextOnly} @change=${e => view._saveCliMicContextOnly(e.target.checked)} />
                          <span class="config-checkbox-text">
                              <span class="config-summary-title">Silent microphone context (recommended for 1-on-1 calls)</span>
                              <span class="config-summary-description"
                                  >Buffers your speech for context without changing the screen; click "Continue" during a session if you get
                                  stuck</span
                              >
                          </span>
                      </label>
                  `
                : ''
        }

        <div class="form-group">
            <label class="form-label">Speech Language</label>
            <select .value=${activeLanguage} @change=${e => view._saveSelectedLanguage(e.target.value)}>
                ${SPEECH_LANGUAGE_OPTIONS.map(
                    option => html`<option value=${option.value} ?selected=${activeLanguage === option.value}>${option.label}</option>`
                )}
                ${!hasPresetLanguage && activeLanguage ? html`<option value=${activeLanguage} selected>Custom (${activeLanguage})</option>` : ''}
            </select>
            <div class="form-hint">Pick Ukrainian (uk-UA) for best Ukrainian accuracy, or Auto-detect for mixed speech.</div>
        </div>

        ${renderWhisperSelect(view)}
        ${
            showWhisperWarning
                ? html`
                      <div class="whisper-warning">
                          ${
                              isEnglishOnlyModel
                                  ? `English-only Whisper model (${view._whisperModel}) cannot transcribe ${activeLanguage === 'auto' ? 'multilingual / Ukrainian' : activeLanguage} speech accurately.`
                                  : `Model "${view._whisperModel}" can misclassify Ukrainian${activeLanguage === 'auto' ? ' (especially with Auto-detect)' : ''}. Switch to Small Q5 + Ukrainian (uk-UA) for fast, accurate recognition.`
                          }
                          <div>
                              <button class="whisper-fix-btn" @click=${() => view._applyUkrainianWhisperPreset()}>
                                  Use Small Q5 + Ukrainian (uk-UA)
                              </button>
                          </div>
                      </div>
                  `
                : ''
        }
        ${isHeavyTurboModel ? html` <div class="form-hint">Best Ukrainian accuracy (~1.1s on Vulkan GPU, ~6s on CPU-only).</div> ` : ''}
    `;
}

export function getCliStatusBadge(view, status) {
    if (!status) {
        return { dotClass: 'warn', label: 'Checking...' };
    }
    if (!status.installed) {
        return { dotClass: 'missing', label: 'Not installed' };
    }
    if (status.authStatus === 'authenticated') {
        return { dotClass: 'ok', label: status.version ? `Ready · ${status.version}` : 'Ready' };
    }
    if (status.authStatus === 'unauthenticated') {
        return { dotClass: 'warn', label: 'Login required' };
    }
    return { dotClass: 'ok', label: status.version ? `Installed · ${status.version}` : 'Installed' };
}

export function renderCliCardAction(view, provider, status) {
    if (!status) {
        return '';
    }
    const busy = view._launchingCliSetup === provider;
    if (!status.installed) {
        return html`
            <div class="cli-card-actions">
                <button type="button" class="cli-setup-btn primary" ?disabled=${busy} @click=${() => view._launchCliSetup(provider, 'install')}>
                    ${busy ? 'Opening...' : 'Install & Sign In'}
                </button>
            </div>
        `;
    }
    if (status.authStatus === 'unauthenticated') {
        return html`
            <div class="cli-card-actions">
                <button type="button" class="cli-setup-btn warn" ?disabled=${busy} @click=${() => view._launchCliSetup(provider, 'login')}>
                    ${busy ? 'Opening...' : 'Sign In'}
                </button>
            </div>
        `;
    }
    return html`
        <div class="cli-card-actions">
            <button type="button" class="cli-setup-btn subtle" ?disabled=${busy} @click=${() => view._launchCliSetup(provider, 'login')}>
                ${busy ? 'Opening...' : 'Re-login'}
            </button>
        </div>
    `;
}

export function renderCliStatusBar(view) {
    const claudeStatus = view._cliStatus?.claude || null;
    const geminiStatus = view._cliStatus?.gemini || null;
    const claudeBadge = getCliStatusBadge(view, claudeStatus);
    const geminiBadge = getCliStatusBadge(view, geminiStatus);

    return html`
        <div class="cli-status-bar">
            <div class="cli-status-header">
                <span class="form-label">CLI Availability</span>
                <button class="cli-refresh-btn" ?disabled=${view._checkingCliStatus} @click=${() => view._refreshCliStatus()}>
                    ${view._checkingCliStatus ? 'Checking...' : 'Refresh'}
                </button>
            </div>
            <div class="cli-status-cards">
                <div class="cli-status-card ${view._cliPrimaryProvider === 'claude' ? 'active-primary' : ''}">
                    <div class="cli-status-title-row">
                        <span class="cli-status-dot ${claudeBadge.dotClass}"></span>
                        <span class="cli-status-name">Claude CLI</span>
                    </div>
                    <div class="cli-status-meta" title=${claudeStatus?.resolvedPath || claudeBadge.label}>${claudeBadge.label}</div>
                    ${renderCliCardAction(view, 'claude', claudeStatus)}
                </div>
                <div class="cli-status-card ${view._cliPrimaryProvider === 'gemini' ? 'active-primary' : ''}">
                    <div class="cli-status-title-row">
                        <span class="cli-status-dot ${geminiBadge.dotClass}"></span>
                        <span class="cli-status-name">${geminiStatus?.engine === 'agy' ? 'Gemini (agy)' : 'Gemini CLI'}</span>
                    </div>
                    <div class="cli-status-meta" title=${geminiStatus?.resolvedPath || geminiBadge.label}>${geminiBadge.label}</div>
                    ${renderCliCardAction(view, 'gemini', geminiStatus)}
                </div>
            </div>
            ${
                view._cliSetupNotice
                    ? html`
                          <div class="cli-setup-notice">
                              <span>${view._cliSetupNotice}</span>
                              <button
                                  type="button"
                                  class="cli-setup-btn subtle"
                                  ?disabled=${view._checkingCliStatus}
                                  @click=${() => view._checkCliSetupStatus()}
                              >
                                  Check status
                              </button>
                          </div>
                      `
                    : ''
            }
        </div>
    `;
}

export function renderCliModelsSection(view) {
    const families = view._getAgyFamilies();
    const selection = resolveAgyModelSelection(view._cliGeminiModel, families);
    const agySelectValue = view._useCustomGeminiModel
        ? 'custom'
        : selection.mode === 'auto'
          ? 'auto'
          : selection.mode === 'family'
            ? selection.family.baseId
            : 'custom';
    const isGeminiPrimary = view._cliPrimaryProvider === 'gemini';
    const isClaudePrimary = view._cliPrimaryProvider === 'claude';
    const totalLiveModels = view._agyLiveModels.length;

    return html`
        <details class="config-section">
            <summary class="config-summary">
                <span class="config-summary-text">
                    <span class="config-summary-title">AI Models &amp; Effort</span>
                    <span class="config-summary-description"
                        >Google: ${view._cliGeminiModel} · Claude:
                        ${view._cliClaudeModel}${view._cliClaudeEffort !== 'auto' ? ` (${view._cliClaudeEffort})` : ''}</span
                    >
                </span>
                ${renderConfigChevron(view)}
            </summary>
            <div class="config-content">
                <div class="models-toolbar">
                    <span class="models-sync-meta"
                        >${
                            totalLiveModels > 0
                                ? `Synced live: ${totalLiveModels} Google/agy models`
                                : `${DEFAULT_AGY_MODELS.length} Google/agy presets loaded`
                        }</span
                    >
                    <button class="cli-refresh-btn" ?disabled=${view._loadingCliModels} @click=${() => view._refreshCliModels()}>
                        ${view._loadingCliModels ? 'Refreshing...' : 'Refresh models'}
                    </button>
                </div>

                <div class="model-card ${isGeminiPrimary ? 'primary' : ''}">
                    <div class="model-card-header">
                        <div class="model-card-title-row">
                            <span class="model-card-title">Google AI Pro (agy)</span>
                            <span class="model-role-badge ${isGeminiPrimary ? 'primary' : ''}">${isGeminiPrimary ? 'Primary' : 'Fallback'}</span>
                        </div>
                        <span class="model-id-badge" title=${view._cliGeminiModel}>${view._cliGeminiModel}</span>
                    </div>

                    <div class="form-group">
                        <label class="form-label">Model Family</label>
                        <select .value=${agySelectValue} @change=${e => view._selectAgyFamily(e.target.value)}>
                            ${AGY_GROUP_ORDER.map(groupName => {
                                const groupFamilies = families.filter(f => f.group === groupName);
                                if (groupFamilies.length === 0) return '';
                                return html`
                                    <optgroup label=${groupName}>
                                        ${groupFamilies.map(
                                            family =>
                                                html`<option
                                                    value=${family.baseId}
                                                    ?selected=${
                                                        !view._useCustomGeminiModel &&
                                                        selection.mode === 'family' &&
                                                        selection.family?.baseId === family.baseId
                                                    }
                                                >
                                                    ${family.baseId === 'gemini-4-hydrogen' ? `${family.label} · Recommended` : family.label}
                                                </option>`
                                        )}
                                    </optgroup>
                                `;
                            })}
                            <option value="auto" ?selected=${!view._useCustomGeminiModel && selection.mode === 'auto'}>Auto (CLI default)</option>
                            <option value="custom" ?selected=${view._useCustomGeminiModel}>Custom model ID…</option>
                        </select>
                    </div>

                    ${
                        !view._useCustomGeminiModel && selection.mode === 'family' && selection.family.tiers.length > 0
                            ? html`
                                  <div class="effort-row">
                                      <span class="form-label">Reasoning Strength</span>
                                      <div class="effort-pills">
                                          ${selection.family.tiers.map(
                                              t =>
                                                  html`<button
                                                      type="button"
                                                      class="effort-pill ${selection.tier === t.tier ? 'active' : ''}"
                                                      @click=${() => view._selectAgyTier(selection.family, t.tier)}
                                                  >
                                                      ${EFFORT_TIER_LABELS[t.tier] || t.tier}
                                                  </button>`
                                          )}
                                      </div>
                                      <div class="form-hint">Low = fastest · Medium = balanced · High/XHigh = deeper reasoning</div>
                                  </div>
                              `
                            : !view._useCustomGeminiModel && selection.mode === 'family' && selection.family.fixedId
                              ? html`<div class="form-hint">Fixed-tier model preset (${selection.family.fixedId}).</div>`
                              : ''
                    }
                    ${
                        view._useCustomGeminiModel
                            ? html`
                                  <input
                                      type="text"
                                      placeholder="e.g. gemini-4-hydrogen-medium"
                                      .value=${view._cliGeminiModel}
                                      @input=${e => view._saveCliGeminiModel(e.target.value)}
                                  />
                              `
                            : ''
                    }
                </div>

                <div class="model-card ${isClaudePrimary ? 'primary' : ''}">
                    <div class="model-card-header">
                        <div class="model-card-title-row">
                            <span class="model-card-title">Claude Code CLI</span>
                            <span class="model-role-badge ${isClaudePrimary ? 'primary' : ''}">${isClaudePrimary ? 'Primary' : 'Fallback'}</span>
                        </div>
                        <span class="model-id-badge" title=${view._cliClaudeModel}
                            >${view._cliClaudeModel}${view._cliClaudeEffort !== 'auto' ? ` · ${view._cliClaudeEffort}` : ''}</span
                        >
                    </div>

                    <div class="form-group">
                        <label class="form-label">Model</label>
                        <select
                            .value=${view._useCustomClaudeModel ? 'custom' : view._cliClaudeModel}
                            @change=${e => view._selectCliClaudeModel(e.target.value)}
                        >
                            ${CLAUDE_MODEL_PRESETS.map(
                                preset =>
                                    html`<option
                                        value=${preset.value}
                                        ?selected=${!view._useCustomClaudeModel && view._cliClaudeModel === preset.value}
                                    >
                                        ${preset.label}
                                    </option>`
                            )}
                            <option value="custom" ?selected=${view._useCustomClaudeModel}>Custom Claude model…</option>
                        </select>
                        ${
                            view._useCustomClaudeModel
                                ? html`
                                      <input
                                          type="text"
                                          placeholder="e.g. claude-sonnet-4-6"
                                          .value=${view._cliClaudeModel}
                                          @input=${e => view._saveCliClaudeModel(e.target.value)}
                                      />
                                  `
                                : ''
                        }
                    </div>

                    <div class="effort-row">
                        <span class="form-label">Thinking Effort (--effort)</span>
                        <div class="effort-pills">
                            ${CLAUDE_EFFORT_OPTIONS.map(
                                opt =>
                                    html`<button
                                        type="button"
                                        class="effort-pill ${view._cliClaudeEffort === opt.value ? 'active' : ''}"
                                        @click=${() => view._saveCliClaudeEffort(opt.value)}
                                    >
                                        ${opt.label}
                                    </button>`
                            )}
                        </div>
                        <div class="form-hint">Auto = CLI default · Low = fastest · Medium = balanced · High/XHigh/Max = deepest reasoning</div>
                    </div>
                </div>
            </div>
        </details>
    `;
}

export function renderCliMode(view) {
    return html`
        ${renderCliStatusBar(view)} ${renderCliError(view)} ${renderStartButton(view)} ${renderCliProviderSection(view)}
        ${renderCliModelsSection(view)} ${renderCliVoiceSection(view, { optional: true })} ${renderCliPathsSection(view)}
    `;
}

export function renderCliError(view) {
    if (!view._cliError) return '';
    return html`
        <div class="cli-error-banner">
            ${view._cliError}
            <span class="link" @click=${view._openCliHelp}> Setup guide</span>
        </div>
    `;
}

export function renderCliProviderSection(view) {
    return html`
        <details class="config-section">
            <summary class="config-summary">
                <span class="config-summary-text">
                    <span class="config-summary-title">CLI Provider</span>
                    <span class="config-summary-description">Primary subscription & auto-fallback</span>
                </span>
                ${renderConfigChevron(view)}
            </summary>
            <div class="config-content">
                <div class="form-group">
                    <label class="form-label">Primary CLI</label>
                    <select .value=${view._cliPrimaryProvider} @change=${e => view._saveCliPrimaryProvider(e.target.value)}>
                        <option value="claude" ?selected=${view._cliPrimaryProvider === 'claude'}>Claude Code CLI (Claude Pro)</option>
                        <option value="gemini" ?selected=${view._cliPrimaryProvider === 'gemini'}>Google AI Pro (Antigravity CLI / agy)</option>
                    </select>
                </div>

                <label class="config-checkbox">
                    <input type="checkbox" .checked=${view._cliFallbackEnabled} @change=${e => view._saveCliFallbackEnabled(e.target.checked)} />
                    <span class="config-checkbox-text">
                        <span class="config-summary-title">Auto-fallback to secondary CLI</span>
                        <span class="config-summary-description">Switch automatically on rate limits or errors</span>
                    </span>
                </label>

                <label class="config-checkbox">
                    <input
                        type="checkbox"
                        .checked=${view._cliUseSubscriptionAuth}
                        @change=${e => view._saveCliUseSubscriptionAuth(e.target.checked)}
                    />
                    <span class="config-checkbox-text">
                        <span class="config-summary-title">Use subscription login (OAuth)</span>
                        <span class="config-summary-description">Ignore ANTHROPIC_API_KEY / GEMINI_API_KEY env vars</span>
                    </span>
                </label>
            </div>
        </details>
    `;
}

// In mixed mode with voice on the CLI, Whisper is always on, so there is nothing to switch
export function renderCliVoiceSection(view, { optional }) {
    const enabled = !optional || view._cliWhisperEnabled;
    return html`
        <details class="config-section">
            <summary class="config-summary">
                <span class="config-summary-text">
                    <span class="config-summary-title">Voice Transcription</span>
                    <span class="config-summary-description"
                        >${
                            enabled
                                ? `Whisper (${getWhisperModelShortLabel(view)}) · ${getAudioModeShortLabel(view)} · ${view._selectedLanguage || view.selectedLanguage || 'auto'}`
                                : 'Disabled (text & screen only)'
                        }</span
                    >
                </span>
                ${renderConfigChevron(view)}
            </summary>
            <div class="config-content">
                ${
                    optional
                        ? html`<label class="config-checkbox">
                              <input
                                  type="checkbox"
                                  .checked=${view._cliWhisperEnabled}
                                  @change=${e => view._saveCliWhisperEnabled(e.target.checked)}
                              />
                              <span class="config-checkbox-text">
                                  <span class="config-summary-title">Enable local Whisper voice transcription</span>
                                  <span class="config-summary-description">Offline speech-to-text via whisper.cpp (supports Ukrainian)</span>
                              </span>
                          </label>`
                        : ''
                }
                ${enabled ? renderCliAudioControls(view) : ''}
            </div>
        </details>
    `;
}

export function renderCliPathsSection(view) {
    return html`
        <details class="config-section">
            <summary class="config-summary">
                <span class="config-summary-text">
                    <span class="config-summary-title">Custom CLI Executable Paths</span>
                    <span class="config-summary-description">Optional manual overrides for claude / agy binaries</span>
                </span>
                ${renderConfigChevron(view)}
            </summary>
            <div class="config-content">
                <div class="form-group">
                    <label class="form-label">Claude Executable Path (optional)</label>
                    <input
                        type="text"
                        placeholder="Auto-detected from PATH"
                        .value=${view._cliClaudePath}
                        @input=${e => view._saveCliClaudePath(e.target.value)}
                        @blur=${() => view._refreshCliStatus()}
                    />
                </div>

                <div class="form-group">
                    <label class="form-label">Google / agy Executable Path (optional)</label>
                    <input
                        type="text"
                        placeholder="Auto-detected from PATH"
                        .value=${view._cliGeminiPath}
                        @input=${e => view._saveCliGeminiPath(e.target.value)}
                        @blur=${() => {
                            view._refreshCliStatus();
                            view._refreshCliModels();
                        }}
                    />
                </div>
            </div>
        </details>
    `;
}
