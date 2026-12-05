// Parts of the Home screen that several modes share: the mode switch, the Start button and small pieces.
// Each function draws into the shadow root of MainView, which is passed in as `view`.
import { html } from '../../../assets/lit-core-2.7.4.min.js';
import { WHISPER_MODEL_OPTIONS, SPEECH_VOCABULARY_MAX_LENGTH, suggestWhisperUpgrade, MODE_OPTIONS } from './options.js';

export function renderStartButton(view) {
    const isDownloading = (view._mode === 'local' || view._usesCli()) && view.downloadProgress.active;
    const percentage = view.downloadProgress.percentage;
    const hasPercentage = Number.isFinite(percentage);

    const ctrlIcon = html`<svg
        xmlns="http://www.w3.org/2000/svg"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="3"
        stroke-linecap="round"
        stroke-linejoin="round"
    >
        <path d="M6 15l6-6 6 6" />
    </svg>`;
    const enterIcon = html`<svg
        xmlns="http://www.w3.org/2000/svg"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="3"
        stroke-linecap="round"
        stroke-linejoin="round"
    >
        <path d="M9 10l-5 5 5 5" />
        <path d="M20 4v7a4 4 0 0 1-4 4H4" />
    </svg>`;

    return html`
        <button
            class="start-button ${view.isInitializing || isDownloading ? 'disabled' : ''}"
            ?disabled=${view.isInitializing || isDownloading}
            @click=${() => view._handleStart()}
        >
            ${
                isDownloading
                    ? html`<span
                          class="download-progress-fill ${hasPercentage ? '' : 'indeterminate'}"
                          style=${hasPercentage ? `width: ${percentage}%` : ''}
                      ></span>`
                    : ''
            }
            <span class="btn-label">
                ${isDownloading ? (hasPercentage ? `${percentage}%` : 'Preparing...') : 'Start Session'}
                ${isDownloading ? '' : html`<span class="shortcut-hint">${ctrlIcon}${enterIcon}</span>`}
            </span>
        </button>
        ${
            isDownloading
                ? html`
                      <div class="download-controls">
                          <span>Downloading: ${view.downloadProgress.label || 'Local AI files'}</span>
                          <button class="download-cancel" @click=${() => view.onCancelDownload()}>Cancel</button>
                      </div>
                  `
                : ''
        }
    `;
}

export function renderModeSwitch(view) {
    return html`
        <div class="mode-switch" role="radiogroup" aria-label="AI provider mode">
            ${MODE_OPTIONS.map(
                option => html`
                    <button
                        type="button"
                        role="radio"
                        aria-checked=${view._mode === option.value ? 'true' : 'false'}
                        class="mode-tab ${view._mode === option.value ? 'active' : ''}"
                        data-mode=${option.value}
                        @click=${() => view._saveMode(option.value)}
                    >
                        <span class="mode-tab-title">${option.label}</span>
                        <span class="mode-tab-hint">${option.hint}</span>
                    </button>
                `
            )}
        </div>
    `;
}

export function renderConfigChevron(view) {
    return html`
        <svg class="config-chevron" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="m5 7.5 5 5 5-5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
    `;
}

export function renderStartError(view) {
    return view._startError ? html`<div class="config-note" role="alert">${view._startError}</div>` : '';
}

// One saved list, used by Whisper and by Gemini Live
export function renderVocabularyField(view, hint) {
    return html`
        <div class="form-group" data-field="speech-vocabulary">
            <label class="form-label">Vocabulary hints (optional)</label>
            <textarea
                rows="2"
                maxlength=${SPEECH_VOCABULARY_MAX_LENGTH}
                placeholder="Words you expect to hear, for example: terabyte, SQL, Kubernetes"
                .value=${view._speechVocabulary}
                @input=${e => view._saveSpeechVocabulary(e.target.value)}
            ></textarea>
            <div class="form-hint">${hint}</div>
        </div>
    `;
}

export function renderWhisperSelect(view) {
    const language = view._selectedLanguage || view.selectedLanguage || 'auto';
    const suggestedModel = suggestWhisperUpgrade(view._whisperModel, language);
    return html`
        <div class="form-group">
            <div class="whisper-label-row">
                <label class="form-label">Whisper Model</label>
                ${view.whisperDownloading ? html`<div class="whisper-spinner"></div>` : ''}
            </div>
            <select .value=${view._whisperModel} @change=${e => view._saveWhisperModel(e.target.value)}>
                ${WHISPER_MODEL_OPTIONS.map(
                    option => html`<option value=${option.value} ?selected=${view._whisperModel === option.value}>${option.label}</option>`
                )}
            </select>
            <div class="form-hint">${view.whisperDownloading ? 'Downloading model...' : 'Downloaded automatically on first use'}</div>
        </div>
        ${
            suggestedModel
                ? html`
                      <div class="whisper-suggest">
                          Words are misheard sometimes ("terabyte" can become "you spend"). Large v3 Turbo understands Ukrainian and other non-English
                          speech noticeably better (about 1 s per phrase with a GPU, around 6 s on CPU only).
                          <div>
                              <button class="whisper-fix-btn" @click=${() => view._saveWhisperModel(suggestedModel)}>Switch to Large v3 Turbo</button>
                          </div>
                      </div>
                  `
                : ''
        }
        ${renderVocabularyField(view, 'Helps Whisper spell names and terms correctly. Keep it short and use only words you really expect.')}
    `;
}
