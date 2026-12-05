// What every mode shows above its own settings: preset, language, display and the context folder.
// Each function draws into the shadow root of MainView, which is passed in as `view`.
import { html } from '../../../assets/lit-core-2.7.4.min.js';
import { RESPONSE_LANGUAGE_OPTIONS } from './options.js';

export function renderSessionQuickSettings(view) {
    const activeProfile = view.selectedProfile || 'interview';
    const activeResponseLanguage = view._responseLanguage || 'auto';

    return html`
        <div class="quick-settings-card">
            <div class="quick-settings-grid">
                <div class="form-group">
                    <label class="form-label">Preset</label>
                    <select .value=${activeProfile} @change=${e => view._saveProfile(e.target.value)}>
                        ${view._presetOptions.map(
                            option => html`<option value=${option.value} ?selected=${activeProfile === option.value}>${option.label}</option>`
                        )}
                    </select>
                </div>
                <div class="form-group">
                    <label class="form-label">Response Language</label>
                    <select .value=${activeResponseLanguage} @change=${e => view._saveResponseLanguage(e.target.value)}>
                        ${RESPONSE_LANGUAGE_OPTIONS.map(
                            option =>
                                html`<option value=${option.value} ?selected=${activeResponseLanguage === option.value}>${option.label}</option>`
                        )}
                    </select>
                </div>
            </div>
            <div class="form-hint">AI replies in this language unless the task explicitly asks for another.</div>
            ${
                view._displays.length > 1
                    ? html`
                          <div class="form-group" style="margin-top: 4px;">
                              <label class="form-label">Screen Display (Analyze Screen)</label>
                              <select .value=${view._selectedDisplayId} @change=${e => view._selectDisplay(e.target.value)}>
                                  ${view._displays.map(
                                      display =>
                                          html`<option value=${display.id} ?selected=${view._selectedDisplayId === display.id}>
                                              ${display.label}
                                          </option>`
                                  )}
                              </select>
                          </div>
                      `
                    : ''
            }
        </div>
    `;
}

export function formatCompactChars(view, chars) {
    const count = Number(chars) || 0;
    if (count >= 1000) {
        return `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}k chars`;
    }
    return `${count} chars`;
}

export function renderContextFolderCard(view) {
    const summary = view._contextFolderSummary;
    const enabled = view._contextFolderEnabled;
    const files = Array.isArray(summary?.files) ? summary.files : [];
    const visibleFiles = files.slice(0, 6);
    const hiddenCount = Math.max(0, files.length - visibleFiles.length);
    const isRag = enabled && summary?.mode === 'rag';
    const isInline = enabled && summary?.mode === 'inline';

    let pillText = 'Empty';
    let pillClass = '';
    if (!enabled) {
        pillText = 'Off';
    } else if (isRag) {
        pillText = `${summary.loadedFileCount} files · ${formatCompactChars(view, summary.totalChars)} · Smart search`;
        pillClass = 'rag';
    } else if (isInline) {
        pillText = `${summary.loadedFileCount} ${summary.loadedFileCount === 1 ? 'file' : 'files'} · ${formatCompactChars(view, summary.totalChars)} · Full`;
        pillClass = 'active';
    } else if (summary?.totalFileCount > 0) {
        pillText = `${summary.totalFileCount} file(s) unreadable`;
    }

    return html`
        <div class="context-folder-card">
            <div class="context-folder-header">
                <label class="context-folder-toggle">
                    <input type="checkbox" .checked=${view._contextFolderEnabled} @change=${e => view._toggleContextFolder(e.target.checked)} />
                    Context Folder
                </label>
                <span class="context-status-pill ${pillClass}">${view._loadingContextFolder ? 'Scanning...' : pillText}</span>
            </div>

            ${
                summary?.folderPath
                    ? html`
                          <div class="context-folder-path-row">
                              <span class="context-folder-path" title=${summary.folderPath}>${summary.folderPath}</span>
                              ${summary.isDefault ? html`<span class="context-default-tag">Default folder</span>` : ''}
                          </div>
                      `
                    : ''
            }

            <div class="context-folder-actions">
                <button type="button" class="context-action-btn" @click=${() => view._addContextFiles()}>+ Add Files</button>
                <button type="button" class="context-action-btn" @click=${() => view._openContextFolder()}>Open Folder</button>
                <button type="button" class="context-action-btn" @click=${() => view._chooseContextFolder()}>Choose Folder</button>
                <button
                    type="button"
                    class="context-action-btn"
                    ?disabled=${view._loadingContextFolder}
                    @click=${() => view._refreshContextFolder(true)}
                >
                    Refresh
                </button>
                ${
                    summary && !summary.isDefault
                        ? html`<button type="button" class="context-action-btn" @click=${() => view._resetDefaultContextFolder()}>Default</button>`
                        : ''
                }
            </div>

            ${
                visibleFiles.length > 0
                    ? html`
                          <div class="context-file-chips">
                              ${visibleFiles.map(file => {
                                  const isWarn = file.status !== 'loaded';
                                  const metaText = isWarn ? file.status : file.unitsLabel || formatCompactChars(view, file.charCount);
                                  return html`
                                      <span class="context-file-chip ${isWarn ? 'warn' : ''}" title=${file.reason || file.relativePath}>
                                          <span class="context-file-chip-name">${file.name}</span>
                                          <span class="context-file-chip-meta">${metaText}</span>
                                      </span>
                                  `;
                              })}
                              ${hiddenCount > 0 ? html`<span class="context-file-chip">+${hiddenCount} more</span>` : ''}
                          </div>
                      `
                    : html`<div class="form-hint">Drop PDF, PPTX, DOCX, MD, TXT — slides, docs, exam tickets.</div>`
            }
            ${view._contextFolderNotice ? html`<div class="context-folder-notice">${view._contextFolderNotice}</div>` : ''}
        </div>
    `;
}
