// The Home screen in API and mixed mode.
// Each function draws into the shadow root of MainView, which is passed in as `view`.
import { html } from '../../../assets/lit-core-2.7.4.min.js';
import { GEMINI_MODEL_PRESETS, GEMINI_LIVE_MODEL_PRESETS, geminiModelChoices, API_CONTEXT_LIMIT_OPTIONS, MIXED_ROUTE_FIELDS } from './options.js';
import { renderStartButton, renderConfigChevron, renderStartError, renderVocabularyField } from './render-common.js';
import {
    renderCliStatusBar,
    renderCliModelsSection,
    renderCliError,
    renderCliProviderSection,
    renderCliVoiceSection,
    renderCliPathsSection,
} from './render-cli.js';

export function renderGeminiModelSelect(view, { field, label, value, choices, save }) {
    const custom = view._geminiCustomFields[field] || !choices.includes(value);
    return html`
        <div class="form-group" data-field=${field}>
            <label class="form-label">${label}</label>
            <select
                @change=${e => {
                    const next = e.target.value;
                    view._geminiCustomFields = { ...view._geminiCustomFields, [field]: next === '__custom__' };
                    if (next !== '__custom__') save(next);
                }}
            >
                ${choices.map(id => html`<option value=${id} .selected=${!custom && id === value}>${id}</option>`)}
                <option value="__custom__" .selected=${custom}>Custom model ID...</option>
            </select>
            ${custom ? html`<input type="text" placeholder="e.g. ${choices[0]}" .value=${value} @input=${e => save(e.target.value)} />` : ''}
        </div>
    `;
}

export function renderKeyBackups(view, provider, label) {
    const keys = view._backupKeys[provider];
    return html`
        <div class="form-group" data-backups=${provider}>
            <label class="form-label">Backup ${label} keys</label>
            ${keys.map(
                (key, index) => html`
                    <div class="key-row">
                        <input
                            type="password"
                            placeholder="Backup key ${index + 1}"
                            .value=${key}
                            @input=${e =>
                                view._saveBackupKeys(
                                    provider,
                                    view._backupKeys[provider].map((existing, position) => (position === index ? e.target.value : existing))
                                )}
                        />
                        <button
                            type="button"
                            class="context-action-btn key-remove"
                            aria-label="Remove backup key ${index + 1}"
                            @click=${() =>
                                view._saveBackupKeys(
                                    provider,
                                    view._backupKeys[provider].filter((_, position) => position !== index)
                                )}
                        >
                            Remove
                        </button>
                    </div>
                `
            )}
            <div>
                <button
                    type="button"
                    class="context-action-btn key-add"
                    @click=${() => view._saveBackupKeys(provider, [...view._backupKeys[provider], ''])}
                >
                    + Add backup key
                </button>
            </div>
            <div class="form-hint">Used automatically when the key above hits its limit or is rejected.</div>
        </div>
    `;
}

export function renderByokMode(view) {
    return html` ${renderStartError(view)} ${renderStartButton(view)} ${renderApiSections(view)} `;
}

export function renderKeyProtectionWarning(view) {
    if (view._keysProtected) return '';
    return html`<div class="config-note" role="alert" data-field="key-protection">
        No system keyring is available, so API keys are saved without protection: whoever can read your files can read them. Set up or unlock GNOME
        Keyring or KWallet, restart the app and enter the keys again.
    </div>`;
}

export function renderApiSections(view) {
    return html`
        ${renderKeyProtectionWarning(view)}
        <details class="config-section">
            <summary class="config-summary">
                <span class="config-summary-text">
                    <span class="config-summary-title">Gemini</span>
                    <span class="config-summary-description">API key and models</span>
                </span>
                ${renderConfigChevron(view)}
            </summary>
            <div class="config-content">
                <div class="form-group">
                    <label class="form-label">Gemini API Key</label>
                    <input
                        type="password"
                        placeholder="Required"
                        .value=${view._geminiKey}
                        @input=${e => view._saveGeminiKey(e.target.value)}
                        class=${view._keyError ? 'error' : ''}
                    />
                    <div class="form-hint">
                        <span class="link" @click=${() => view.onExternalLink('https://aistudio.google.com/apikey')}>Get Gemini key</span>
                    </div>
                </div>

                ${renderKeyBackups(view, 'gemini', 'Gemini')}
                ${renderGeminiModelSelect(view, {
                    field: 'live',
                    label: 'Gemini Live Model',
                    value: view._geminiLiveModel,
                    choices: geminiModelChoices(GEMINI_LIVE_MODEL_PRESETS, view._geminiModelLists?.live),
                    save: val => view._saveGeminiLiveModel(val),
                })}
                ${renderGeminiModelSelect(view, {
                    field: 'screen',
                    label: 'Gemini Model for screen analysis',
                    value: view._geminiModel,
                    choices: geminiModelChoices(GEMINI_MODEL_PRESETS, view._geminiModelLists?.generate),
                    save: val => view._saveGeminiModel(val),
                })}

                <div class="form-hint">
                    <span class="link" @click=${() => view._loadGeminiModels()}>Load models available to my key</span>
                    ${view._geminiModelStatus ? html`<div>${view._geminiModelStatus}</div>` : ''}
                </div>
                <div class="config-note">The screen analysis model is used when no Groq API key is set.</div>

                <div class="form-group" data-field="context-limit">
                    <label class="form-label">Context folder sent in full, up to</label>
                    <select @change=${e => view._saveApiContextLimit(e.target.value)}>
                        ${API_CONTEXT_LIMIT_OPTIONS.map(
                            option => html`<option value=${option.value} .selected=${option.value === view._apiContextLimit}>${option.label}</option>`
                        )}
                    </select>
                    <div class="form-hint">
                        A larger folder is searched for matching excerpts. A higher limit uses more of your Gemini quota. With a Groq key, Groq
                        answers and the limit stays at 24,000.
                    </div>
                </div>

                ${
                    view._mode === 'byok' || view._mixedRoutes.voice === 'byok'
                        ? renderVocabularyField(
                              view,
                              'Separate words with commas. Gemini Live receives them and the Speech Language from Settings as recognition hints.'
                          )
                        : ''
                }
            </div>
        </details>

        <details class="config-section">
            <summary class="config-summary">
                <span class="config-summary-text">
                    <span class="config-summary-title">AI responses</span>
                    <span class="config-summary-description">Groq key and response model</span>
                </span>
                ${renderConfigChevron(view)}
            </summary>
            <div class="config-content">
                <div class="form-group">
                    <label class="form-label">Groq API Key</label>
                    <input type="password" placeholder="Optional" .value=${view._groqKey} @input=${e => view._saveGroqKey(e.target.value)} />
                    <div class="form-hint">
                        <span class="link" @click=${() => view.onExternalLink('https://console.groq.com/keys')}>Get Groq key</span>
                    </div>
                </div>

                ${renderKeyBackups(view, 'groq', 'Groq')}

                <div class="form-group">
                    <label class="form-label">Groq Model</label>
                    <input type="text" .value=${view._groqModel} @input=${e => view._saveGroqModel(e.target.value)} />
                </div>

                <div class="form-group">
                    <label class="form-label">Groq Image Model</label>
                    <input type="text" .value=${view._groqImageModel} @input=${e => view._saveGroqImageModel(e.target.value)} />
                </div>

                <label class="config-checkbox">
                    <input type="checkbox" .checked=${view._disableGroqThinking} @change=${e => view._saveDisableGroqThinking(e.target.checked)} />
                    <span class="config-checkbox-text">
                        <span class="config-summary-title">Disable thinking</span>
                        <span class="config-summary-description">Faster responses with less internal reasoning</span>
                    </span>
                </label>

                <div class="config-note">If the Groq API key is empty, Gemini Live is used for answers instead. Its answer quality may be lower.</div>
            </div>
        </details>
    `;
}

export function renderMixedRoutes(view) {
    return html`
        <div class="quick-settings-card">
            ${MIXED_ROUTE_FIELDS.map(
                field => html`
                    <div class="form-group route-row" data-route=${field.task}>
                        <label class="form-label">${field.label}</label>
                        <select @change=${e => view._saveMixedRoute(field.task, e.target.value)}>
                            ${field.options.map(
                                option =>
                                    html`<option value=${option.value} .selected=${view._mixedRoutes[field.task] === option.value}>
                                        ${option.label}
                                    </option>`
                            )}
                        </select>
                    </div>
                `
            )}
            <div class="form-hint">The CLI also receives what the API answered. Gemini Live does not see the CLI answers.</div>
        </div>
    `;
}

export function renderMixedMode(view) {
    return html`
        ${view._usesCli() ? html`${renderCliStatusBar(view)} ${renderCliError(view)}` : ''} ${renderStartError(view)} ${renderStartButton(view)}
        ${
            view._usesCli()
                ? html`${renderCliProviderSection(view)} ${renderCliModelsSection(view)}
                  ${view._mixedRoutes.voice === 'cli' ? renderCliVoiceSection(view, { optional: false }) : ''} ${renderCliPathsSection(view)}`
                : ''
        }
        ${view._usesApi() ? renderApiSections(view) : ''}
    `;
}
