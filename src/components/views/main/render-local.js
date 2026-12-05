// The Home screen in Local mode.
// Each function draws into the shadow root of MainView, which is passed in as `view`.
import { html } from '../../../assets/lit-core-2.7.4.min.js';
import { LOCAL_LLM_PRESETS } from './options.js';
import { renderStartButton, renderConfigChevron, renderWhisperSelect } from './render-common.js';

export function renderLocalMode(view) {
    return html`
        ${renderStartButton(view)}

        <details class="config-section">
            <summary class="config-summary">
                <span class="config-summary-text">
                    <span class="config-summary-title">Language model</span>
                    <span class="config-summary-description">Local GGUF model</span>
                </span>
                ${renderConfigChevron(view)}
            </summary>
            <div class="config-content">
                <div class="form-group">
                    <label class="form-label">Model</label>
                    <select
                        .value=${view._useCustomLocalLlmModel ? 'custom' : view._localLlmModel}
                        @change=${event => view._selectLocalLlmModel(event.target.value)}
                    >
                        ${LOCAL_LLM_PRESETS.map(preset => html`<option value=${preset.value}>${preset.label}</option>`)}
                        <option value="custom">Custom Hugging Face model or local GGUF…</option>
                    </select>
                    ${
                        view._useCustomLocalLlmModel
                            ? html`
                                  <input
                                      type="text"
                                      placeholder="owner/repository:quant or /absolute/model.gguf"
                                      .value=${view._localLlmModel}
                                      @input=${event => view._saveLocalLlmModel(event.target.value)}
                                  />
                              `
                            : ''
                    }
                    <div class="form-hint">Sizes include the vision model. Q4 uses less memory; Q8 preserves more quality.</div>
                </div>
            </div>
        </details>

        <details class="config-section">
            <summary class="config-summary">
                <span class="config-summary-text">
                    <span class="config-summary-title">Transcription</span>
                    <span class="config-summary-description">Whisper speech-to-text model</span>
                </span>
                ${renderConfigChevron(view)}
            </summary>
            <div class="config-content">${renderWhisperSelect(view)}</div>
        </details>
    `;
}
