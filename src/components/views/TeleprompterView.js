// Teleprompter: the saved scripts and their editor. TeleprompterPlayer shows the chosen one.
import { html, css, LitElement } from '../../assets/lit-core-2.7.4.min.js';
import { unifiedPageStyles } from './sharedPageStyles.js';

const SAVE_DELAY_MS = 400;
const icon = path =>
    html`<svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
    >
        <path d=${path} />
    </svg>`;
const ICONS = {
    plus: 'M12 5v14M5 12h14',
    upload: 'M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M7 9l5-5l5 5m-5-5v12',
    play: 'M7 5v14l11-7z',
    screen: 'M4 5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM8 21h8m-4-4v4M8 8h8m-8 4h5',
};

const IMPORT_NOTICES = {
    notes: 'Imported the speaker notes, one part per slide.',
    slides: 'This presentation has no speaker notes, so the text of the slides was imported.',
    text: 'Imported.',
};

export class TeleprompterView extends LitElement {
    static styles = [
        unifiedPageStyles,
        css`
            .unified-wrap {
                height: 100%;
                min-height: 0;
            }

            .layout {
                display: grid;
                grid-template-columns: 200px minmax(0, 1fr);
                grid-template-rows: minmax(0, 1fr);
                gap: var(--space-md);
                flex: 1;
                min-height: 0;
            }

            .scripts {
                display: flex;
                flex-direction: column;
                gap: var(--space-xs);
                min-width: 0;
                overflow-y: auto;
            }

            .script-item {
                display: block;
                width: 100%;
                flex-shrink: 0;
                text-align: left;
                border: 1px solid transparent;
                border-radius: var(--radius-md);
                background: none;
                color: var(--text-secondary);
                padding: 8px 10px;
                cursor: pointer;
                font-size: var(--font-size-sm);
                transition:
                    background var(--transition),
                    border-color var(--transition);
            }

            .script-item:hover {
                background: var(--bg-hover);
            }

            .script-item.active {
                background: var(--bg-elevated);
                border-color: var(--border);
                box-shadow: inset 3px 0 0 var(--accent);
                color: var(--text-primary);
            }

            .script-title {
                display: block;
                overflow: hidden;
                white-space: nowrap;
                text-overflow: ellipsis;
                cursor: pointer;
            }

            .script-meta {
                display: block;
                margin-top: 2px;
                color: var(--text-muted);
                font-size: var(--font-size-xs);
                cursor: pointer;
            }

            .editor {
                display: flex;
                flex-direction: column;
                min-width: 0;
                min-height: 0;
                border: 1px solid var(--border);
                border-radius: var(--radius-lg);
                background: var(--bg-surface);
                overflow: hidden;
            }

            .editor:focus-within {
                border-color: var(--border-strong);
            }

            .editor input.title,
            .editor textarea.text {
                width: 100%;
                border: none;
                outline: none;
                background: transparent;
                color: var(--text-primary);
                user-select: text;
                cursor: text;
            }

            .editor input.title {
                padding: 14px 18px 12px;
                font-size: var(--font-size-lg);
                font-weight: var(--font-weight-medium);
                border-bottom: 1px solid var(--border);
            }

            .editor textarea.text {
                flex: 1;
                min-height: 140px;
                resize: none;
                padding: 14px 18px;
                font-size: 15px;
                line-height: 1.7;
            }

            .editor input::placeholder,
            .editor textarea::placeholder {
                color: var(--text-muted);
            }

            .footer {
                padding: 10px 12px;
                border-top: 1px solid var(--border);
            }

            .row {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                gap: var(--space-sm);
            }

            .row .spacer {
                flex: 1;
            }

            .btn {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                border: 1px solid var(--border);
                border-radius: var(--radius-md);
                background: var(--bg-elevated);
                color: var(--text-primary);
                padding: 7px 12px;
                font-size: var(--font-size-sm);
                cursor: pointer;
                transition:
                    background var(--transition),
                    border-color var(--transition),
                    color var(--transition);
            }

            .btn:hover {
                border-color: var(--border-strong);
                background: var(--bg-hover);
            }

            .btn svg {
                width: 15px;
                height: 15px;
                pointer-events: none;
            }

            .btn.start,
            .btn.primary {
                padding: 9px 22px;
                border-color: transparent;
                background: var(--btn-primary-bg, var(--text-primary));
                color: var(--btn-primary-text, var(--bg-app));
                font-weight: var(--font-weight-medium);
            }

            .btn.start:hover,
            .btn.primary:hover {
                background: var(--btn-primary-hover, var(--text-primary));
            }

            .btn.start kbd {
                font-family: var(--font-mono);
                font-size: var(--font-size-xs);
                opacity: 0.6;
                cursor: pointer;
            }

            .btn.ghost {
                border-color: transparent;
                background: transparent;
                color: var(--text-muted);
            }

            .btn.ghost:hover {
                color: var(--text-primary);
            }

            .btn.delete:hover,
            .btn.warn,
            .btn.warn:hover {
                color: var(--danger);
            }

            .btn.warn {
                border-color: var(--danger);
            }

            .chip {
                gap: 4px;
                white-space: nowrap;
            }

            .saved {
                color: var(--text-muted);
                font-size: var(--font-size-xs);
            }

            .empty {
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: var(--space-md);
                flex: 1;
                min-height: 220px;
                padding: var(--space-lg);
                border: 1px dashed var(--border-strong);
                border-radius: var(--radius-lg);
                text-align: center;
                color: var(--text-muted);
                font-size: var(--font-size-sm);
                line-height: 1.6;
            }

            .empty > svg {
                width: 40px;
                height: 40px;
                color: var(--accent);
            }

            .empty strong {
                color: var(--text-primary);
                font-size: var(--font-size-lg);
                font-weight: var(--font-weight-medium);
            }

            .empty p {
                max-width: 420px;
                margin: 0;
            }

            @media (max-width: 760px) {
                .layout {
                    grid-template-columns: 150px minmax(0, 1fr);
                }

                .words {
                    display: none;
                }
            }

            /* A low window: Start must stay in sight, so the text area gives up its height */
            @media (max-height: 520px) {
                .unified-page {
                    padding-top: 32px;
                    padding-bottom: var(--space-sm);
                }

                .unified-wrap {
                    gap: var(--space-sm);
                }

                .editor textarea.text {
                    min-height: 0;
                    padding-block: 8px;
                }

                .editor input.title {
                    padding-block: 6px;
                }

                .footer {
                    padding-block: 6px;
                }

                .btn.start {
                    padding-block: 6px;
                }
            }
        `,
    ];

    static properties = {
        selectedId: { type: String },
        onSelect: { type: Function },
        onPlay: { type: Function },
        _scripts: { state: true },
        _settings: { state: true },
        _notice: { state: true },
        _confirmDelete: { state: true },
        _loaded: { state: true },
        _saving: { state: true },
    };

    constructor() {
        super();
        this.selectedId = '';
        this.onSelect = () => {};
        this.onPlay = () => {};
        this._scripts = [];
        this._settings = { ...cheatingDaddy.teleprompter.lib.DEFAULT_SETTINGS };
        this._notice = '';
        this._confirmDelete = false;
        this._loaded = false;
        this._saving = false;
        this._saveTimer = null;
    }

    connectedCallback() {
        super.connectedCallback();
        this._load();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this._flush();
    }

    async _load() {
        const data = await cheatingDaddy.teleprompter.get();
        if (!data) {
            this._notice = 'Could not read your scripts. Open this screen again.';
            return;
        }
        this._scripts = data.scripts;
        this._settings = data.settings;
        if (!this._scripts.some(script => script.id === this.selectedId)) {
            this._select(this._scripts[0]?.id || '');
        }
        this._loaded = true;
    }

    get _selected() {
        return this._scripts.find(script => script.id === this.selectedId) || null;
    }

    _select(id) {
        this.selectedId = id;
        this._confirmDelete = false;
        this.onSelect(id);
    }

    _scheduleSave() {
        this._saving = true;
        clearTimeout(this._saveTimer);
        this._saveTimer = setTimeout(() => this._flush(), SAVE_DELAY_MS);
    }

    async _flush() {
        if (this._saveTimer === null) return;
        clearTimeout(this._saveTimer);
        this._saveTimer = null;
        const result = await cheatingDaddy.teleprompter.save({ scripts: this._scripts });
        // A newer change may have been made while this one was being written
        if (this._saveTimer === null) this._saving = !result?.success;
        if (!result?.success) {
            this._notice = `Could not save: ${result?.error || 'unknown error'}`;
        }
    }

    _change(field, value) {
        const id = this.selectedId;
        this._scripts = this._scripts.map(script => (script.id === id ? { ...script, [field]: value, updatedAt: Date.now() } : script));
        this._notice = '';
        this._scheduleSave();
    }

    _add(title = '', text = '') {
        // Before the saved list is here, saving a new script would replace all of them
        if (!this._loaded) return false;
        const { MAX_SCRIPTS, MAX_TITLE_LENGTH } = cheatingDaddy.teleprompter.lib;
        if (this._scripts.length >= MAX_SCRIPTS) {
            this._notice = `You can keep up to ${MAX_SCRIPTS} scripts. Delete one first.`;
            return false;
        }
        const id = `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        this._scripts = [{ id, title: title.slice(0, MAX_TITLE_LENGTH), text, updatedAt: Date.now() }, ...this._scripts];
        this._select(id);
        this._scheduleSave();
        return true;
    }

    async _import() {
        const result = await cheatingDaddy.teleprompter.importFile();
        if (result?.canceled) return;
        if (!result?.success) {
            this._notice = `Could not import: ${result?.error || 'unknown error'}`;
            return;
        }
        if (this._add(result.title, result.text)) {
            this._notice = IMPORT_NOTICES[result.source] || IMPORT_NOTICES.text;
        }
    }

    _delete() {
        if (!this._confirmDelete) {
            this._confirmDelete = true;
            return;
        }
        this._scripts = this._scripts.filter(script => script.id !== this.selectedId);
        this._select(this._scripts[0]?.id || '');
        this._scheduleSave();
    }

    /** Also called by the Ctrl+Enter shortcut. */
    async start() {
        const script = this._selected;
        if (!script || cheatingDaddy.teleprompter.lib.spokenWords(script.text) === 0) {
            this._notice = 'Write or import some text first.';
            return;
        }
        await this._flush();
        this.onPlay({ ...script }, { ...this._settings });
    }

    _describe(text) {
        const { spokenWords, readingSeconds, formatClock } = cheatingDaddy.teleprompter.lib;
        const words = spokenWords(text);
        return `${words} ${words === 1 ? 'word' : 'words'} · ${formatClock(readingSeconds(words, this._settings.wpm))}`;
    }

    _renderEmpty() {
        return html`
            <div class="empty">
                ${icon(ICONS.screen)}
                <strong>Your speech, one line at a time</strong>
                <p>
                    Write a script or import a text file, a document or a presentation (its speaker notes). A line in [square brackets] is a note to
                    yourself and is not read aloud.
                </p>
                <div class="row">
                    <button class="btn primary new" @click=${() => this._add()}>${icon(ICONS.plus)} Write a script</button>
                    <button class="btn import" @click=${() => this._import()}>${icon(ICONS.upload)} Import a file</button>
                </div>
            </div>
        `;
    }

    _renderEditor(script) {
        const { MAX_TITLE_LENGTH, MAX_TEXT_LENGTH, spokenWords, readingSeconds, formatClock } = cheatingDaddy.teleprompter.lib;
        const words = spokenWords(script.text);
        const shortcut = window.cheatingDaddy.isMacOS ? '⌘↵' : 'Ctrl+↵';
        return html`
            <div class="editor">
                <input
                    class="title"
                    type="text"
                    maxlength=${MAX_TITLE_LENGTH}
                    placeholder="Title"
                    aria-label="Script title"
                    .value=${script.title}
                    @input=${e => this._change('title', e.target.value)}
                />
                <textarea
                    class="text"
                    maxlength=${MAX_TEXT_LENGTH}
                    placeholder="Paste or type your speech here. One sentence per line reads best."
                    aria-label="Script text"
                    .value=${script.text}
                    @input=${e => this._change('text', e.target.value)}
                ></textarea>
                <div class="footer row">
                    <button class="btn start" @click=${() => this.start()}>${icon(ICONS.play)} Start <kbd>${shortcut}</kbd></button>
                    <span class="chip words">${words} ${words === 1 ? 'word' : 'words'}</span>
                    <span class="chip" title=${`At ${this._settings.wpm} words per minute`}>
                        ≈ ${formatClock(readingSeconds(words, this._settings.wpm))} at ${this._settings.wpm} wpm
                    </span>
                    <span class="spacer"></span>
                    <span class="saved" role="status">${this._saving ? 'Saving…' : 'Saved'}</span>
                    ${this._confirmDelete ? html`<button class="btn ghost" @click=${() => (this._confirmDelete = false)}>Cancel</button>` : ''}
                    <button class="btn ghost delete ${this._confirmDelete ? 'warn' : ''}" @click=${() => this._delete()}>
                        ${this._confirmDelete ? 'Click again to delete' : 'Delete'}
                    </button>
                </div>
            </div>
        `;
    }

    _renderScripts() {
        return html`
            <div class="layout">
                <div class="scripts">
                    ${this._scripts.map(
                        script => html`
                            <button class="script-item ${script.id === this.selectedId ? 'active' : ''}" @click=${() => this._select(script.id)}>
                                <span class="script-title">${script.title || 'Untitled'}</span>
                                <span class="script-meta">${this._describe(script.text)}</span>
                            </button>
                        `
                    )}
                </div>
                ${this._selected ? this._renderEditor(this._selected) : ''}
            </div>
        `;
    }

    render() {
        // The empty screen has its own two buttons
        const empty = this._loaded && this._scripts.length === 0;
        return html`
            <div class="unified-page">
                <div class="unified-wrap">
                    <div class="row">
                        <div class="page-title">Teleprompter</div>
                        <span class="spacer"></span>
                        ${
                            empty
                                ? ''
                                : html`<button class="btn new" @click=${() => this._add()}>${icon(ICONS.plus)} New script</button>
                                      <button class="btn import" @click=${() => this._import()}>${icon(ICONS.upload)} Import file</button>`
                        }
                    </div>
                    ${this._notice ? html`<div class="form-help notice" role="status">${this._notice}</div>` : ''}
                    ${empty ? this._renderEmpty() : this._loaded ? this._renderScripts() : ''}
                </div>
            </div>
        `;
    }
}

customElements.define('teleprompter-view', TeleprompterView);
