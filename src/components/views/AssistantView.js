import { html, css, LitElement } from '../../assets/lit-core-2.7.4.min.js';

export class AssistantView extends LitElement {
    static styles = css`
        :host {
            flex: 1;
            height: 100%;
            min-height: 0;
            overflow: hidden;
            display: flex;
            flex-direction: column;
        }

        * {
            font-family: var(--font);
            cursor: default;
        }

        /* ── Response area ── */

        .response-container {
            flex: 1;
            min-height: 0;
            overflow-y: auto;
            font-size: var(--response-font-size, 15px);
            line-height: var(--line-height);
            background: var(--bg-app);
            padding: var(--space-md) var(--space-lg);
            user-select: text;
            cursor: text;
            color: var(--text-primary);
        }

        .response-container * {
            user-select: text;
            cursor: text;
        }

        .response-container a {
            cursor: pointer;
        }

        .response-container [data-word] {
            display: inline-block;
        }

        /* ── Markdown ── */

        .response-container h1,
        .response-container h2,
        .response-container h3,
        .response-container h4,
        .response-container h5,
        .response-container h6 {
            margin: 1em 0 0.5em 0;
            color: var(--text-primary);
            font-weight: var(--font-weight-semibold);
        }

        .response-container h1 {
            font-size: 1.5em;
        }
        .response-container h2 {
            font-size: 1.3em;
        }
        .response-container h3 {
            font-size: 1.15em;
        }
        .response-container h4 {
            font-size: 1.05em;
        }
        .response-container h5,
        .response-container h6 {
            font-size: 1em;
        }

        .response-container p {
            margin: 0.6em 0;
            color: var(--text-primary);
        }

        .response-container ul,
        .response-container ol {
            margin: 0.6em 0;
            padding-left: 1.5em;
            color: var(--text-primary);
        }

        .response-container li {
            margin: 0.3em 0;
        }

        .response-container blockquote {
            margin: 0.8em 0;
            padding: 0.5em 1em;
            border-left: 2px solid var(--border-strong);
            background: var(--bg-surface);
            border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
        }

        .response-container code {
            background: var(--bg-elevated);
            padding: 0.15em 0.4em;
            border-radius: var(--radius-sm);
            font-family: var(--font-mono);
            font-size: 0.85em;
        }

        .response-container pre {
            position: relative;
            background: var(--bg-surface);
            border: 1px solid var(--border);
            border-radius: var(--radius-md);
            padding: var(--space-md);
            padding-top: 28px;
            overflow-x: auto;
            margin: 0.8em 0;
        }

        .response-container pre code {
            background: none;
            padding: 0;
        }

        .response-container .code-copy-btn {
            position: absolute;
            top: 6px;
            right: 8px;
            padding: 2px 8px;
            border-radius: var(--radius-sm);
            border: 1px solid var(--border);
            background: var(--bg-elevated);
            color: var(--text-secondary);
            font-family: var(--font-mono);
            font-size: 11px;
            line-height: 1.4;
            cursor: pointer;
            user-select: none;
            opacity: 0.72;
            transition:
                opacity var(--transition),
                border-color var(--transition),
                color var(--transition),
                background var(--transition);
        }

        .response-container pre:hover .code-copy-btn,
        .response-container .code-copy-btn:focus-visible,
        .response-container .code-copy-btn.copied {
            opacity: 1;
        }

        .response-container .code-copy-btn:hover {
            border-color: var(--accent);
            color: var(--text-primary);
            background: var(--bg-hover);
        }

        .response-container .code-copy-btn.copied {
            border-color: rgba(74, 222, 128, 0.5);
            color: var(--success);
        }

        .response-container a {
            color: var(--accent);
            text-decoration: underline;
            text-underline-offset: 2px;
        }

        .response-container strong,
        .response-container b {
            font-weight: var(--font-weight-semibold);
        }

        .response-container hr {
            border: none;
            border-top: 1px solid var(--border);
            margin: 1.5em 0;
        }

        .response-container table {
            border-collapse: collapse;
            width: 100%;
            margin: 0.8em 0;
        }

        .response-container th,
        .response-container td {
            border: 1px solid var(--border);
            padding: var(--space-sm);
            text-align: left;
        }

        .response-container th {
            background: var(--bg-surface);
            font-weight: var(--font-weight-semibold);
        }

        .response-container::-webkit-scrollbar {
            width: 6px;
        }

        .response-container::-webkit-scrollbar-track {
            background: transparent;
        }

        .response-container::-webkit-scrollbar-thumb {
            background: var(--border-strong);
            border-radius: 3px;
        }

        .response-container::-webkit-scrollbar-thumb:hover {
            background: var(--scrollbar-thumb-hover, #4a4a54);
        }

        /* ── Transcript panel ── */

        .transcript-panel {
            flex-shrink: 0;
            max-height: 190px;
            overflow-y: auto;
            padding: var(--space-sm) var(--space-md);
            border-top: 1px solid var(--border);
            background: var(--bg-surface);
            display: flex;
            flex-direction: column;
            gap: 6px;
        }

        .transcript-empty {
            color: var(--text-muted);
            font-size: var(--font-size-xs);
        }

        .transcript-line {
            display: flex;
            align-items: baseline;
            gap: var(--space-sm);
            font-size: var(--font-size-sm);
            line-height: 1.45;
        }

        .transcript-who {
            flex-shrink: 0;
            min-width: 54px;
            font-size: var(--font-size-xs);
            font-weight: var(--font-weight-medium);
            color: var(--text-muted);
        }

        .transcript-who.you {
            color: var(--accent);
        }

        .transcript-text {
            flex: 1;
            color: var(--text-primary);
            user-select: text;
            cursor: text;
        }

        .transcript-actions {
            flex-shrink: 0;
            display: flex;
            gap: 6px;
        }

        .transcript-ask {
            flex-shrink: 0;
            padding: 1px 8px;
            border: 1px solid var(--border);
            border-radius: 999px;
            background: transparent;
            color: var(--text-secondary);
            font-size: var(--font-size-xs);
            cursor: pointer;
            transition:
                color var(--transition),
                border-color var(--transition);
        }

        .transcript-ask:hover {
            color: var(--text-primary);
            border-color: var(--accent);
        }

        /* ── Response navigation strip ── */

        .nav-side {
            flex: 1;
            display: flex;
            align-items: center;
            min-width: 0;
        }

        .nav-side.right {
            justify-content: flex-end;
        }

        .nav-center {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: var(--space-sm);
            min-width: 120px;
        }

        .tool-btn {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 2px 10px;
            border: 1px solid transparent;
            border-radius: 999px;
            background: transparent;
            color: var(--text-muted);
            font-size: var(--font-size-xs);
            cursor: pointer;
            transition:
                color var(--transition),
                background var(--transition),
                border-color var(--transition);
        }

        .tool-btn:hover:not(:disabled) {
            color: var(--text-primary);
            background: var(--bg-hover);
        }

        .tool-btn.active {
            color: var(--text-primary);
            border-color: var(--border);
            background: var(--bg-surface);
        }

        .tool-btn:disabled {
            opacity: 0.35;
            cursor: default;
        }

        .tool-count {
            font-family: var(--font-mono);
            color: var(--text-secondary);
        }

        .response-nav {
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-shrink: 0;
            gap: var(--space-sm);
            padding: var(--space-sm) var(--space-md);
            border-top: 1px solid var(--border);
            background: var(--bg-app);
        }

        .nav-btn {
            background: none;
            border: none;
            color: var(--text-muted);
            cursor: pointer;
            padding: var(--space-xs);
            border-radius: var(--radius-sm);
            display: flex;
            align-items: center;
            justify-content: center;
            transition: color var(--transition);
        }

        .nav-btn:hover:not(:disabled) {
            color: var(--text-primary);
        }

        .nav-btn:disabled {
            opacity: 0.25;
            cursor: default;
        }

        .nav-btn svg {
            width: 14px;
            height: 14px;
        }

        .response-counter {
            font-size: var(--font-size-xs);
            color: var(--text-muted);
            font-family: var(--font-mono);
            min-width: 40px;
            text-align: center;
        }

        /* ── Quick follow-ups & pending clipboard image ── */

        .quick-followups {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            flex-shrink: 0;
            gap: 6px;
            padding: 6px var(--space-md);
            border-top: 1px solid var(--border);
            background: var(--bg-app);
        }

        .followup-btn {
            padding: 3px 10px;
            border-radius: 999px;
            border: 1px solid var(--border);
            background: var(--bg-surface);
            color: var(--text-secondary);
            font-size: var(--font-size-xs);
            cursor: pointer;
            transition:
                border-color var(--transition),
                color var(--transition),
                background var(--transition);
        }

        .followup-btn:hover:not(:disabled) {
            border-color: var(--accent);
            color: var(--text-primary);
            background: var(--bg-hover);
        }

        .followup-btn:disabled {
            opacity: 0.45;
            cursor: default;
        }

        .pending-image-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-shrink: 0;
            gap: var(--space-sm);
            padding: 6px var(--space-md);
            border-top: 1px solid var(--border);
            background: var(--bg-surface);
        }

        .pending-image-info {
            display: flex;
            align-items: center;
            gap: var(--space-sm);
            min-width: 0;
        }

        .pending-image-thumb {
            width: 48px;
            height: 30px;
            object-fit: cover;
            border-radius: var(--radius-sm);
            border: 1px solid var(--border-strong);
            flex-shrink: 0;
        }

        .pending-image-meta {
            font-size: var(--font-size-xs);
            font-family: var(--font-mono);
            color: var(--text-secondary);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .pending-image-clear {
            border: 1px solid var(--border);
            background: var(--bg-elevated);
            color: var(--text-secondary);
            border-radius: 999px;
            width: 22px;
            height: 22px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            font-size: 13px;
            line-height: 1;
        }

        .pending-image-clear:hover {
            border-color: var(--danger);
            color: var(--danger);
        }

        /* ── Bottom input bar ── */

        .input-bar {
            display: flex;
            align-items: center;
            flex-shrink: 0;
            gap: var(--space-sm);
            padding: 12px var(--space-md) var(--space-md);
            background: var(--bg-app);
            border-top: 1px solid var(--border);
        }

        .input-bar-inner {
            display: flex;
            align-items: center;
            flex: 1;
            background: var(--bg-elevated);
            border: 1px solid var(--border);
            border-radius: 100px;
            padding: 0 var(--space-md);
            height: 36px;
            transition: border-color var(--transition);
        }

        .input-bar-inner:focus-within {
            border-color: var(--accent);
        }

        .input-bar-inner input {
            flex: 1;
            background: none;
            color: var(--text-primary);
            border: none;
            padding: 0;
            font-size: var(--font-size-sm);
            font-family: var(--font);
            height: 100%;
            outline: none;
        }

        .input-bar-inner input::placeholder {
            color: var(--text-muted);
        }

        .analyze-btn {
            position: relative;
            background: var(--bg-elevated);
            border: 1px solid var(--border);
            color: var(--text-primary);
            cursor: pointer;
            font-size: var(--font-size-xs);
            font-family: var(--font-mono);
            white-space: nowrap;
            padding: var(--space-xs) var(--space-md);
            border-radius: 100px;
            height: 36px;
            display: flex;
            align-items: center;
            gap: 4px;
            transition:
                border-color 0.4s ease,
                background var(--transition);
            flex-shrink: 0;
            overflow: hidden;
        }

        .analyze-btn:hover:not(.analyzing) {
            border-color: var(--accent);
            background: var(--bg-surface);
        }

        .analyze-btn.analyzing {
            cursor: default;
            border-color: transparent;
        }

        .analyze-btn-content {
            display: flex;
            align-items: center;
            gap: 4px;
            transition: opacity 0.4s ease;
            z-index: 1;
            position: relative;
        }

        .analyze-btn.analyzing .analyze-btn-content {
            opacity: 0;
        }

        .analyze-shortcut {
            font-size: 10px;
            opacity: 0.7;
            padding: 1px 5px;
            border-radius: 4px;
            background: var(--bg-surface);
            border: 1px solid var(--border);
        }

        .analyze-canvas {
            position: absolute;
            inset: -1px;
            width: calc(100% + 2px);
            height: calc(100% + 2px);
            pointer-events: none;
        }
    `;

    static properties = {
        responses: { type: Array },
        currentResponseIndex: { type: Number },
        selectedProfile: { type: String },
        onSendText: { type: Function },
        shouldAnimateResponse: { type: Boolean },
        isAnalyzing: { type: Boolean, state: true },
        transcript: { type: Array },
        hasTranscript: { type: Boolean },
        _showTranscript: { state: true },
        _copied: { state: true },
        _presetNames: { state: true },
        _pendingImage: { state: true },
    };

    constructor() {
        super();
        this.responses = [];
        this.currentResponseIndex = -1;
        this.selectedProfile = 'interview';
        this.onSendText = () => {};
        this.isAnalyzing = false;
        this._animFrame = null;
        this.transcript = [];
        this.hasTranscript = true;
        this._showTranscript = false;
        this._copied = false;
        this._copiedTimer = null;
        this._presetNames = null;
        this._pendingImage = null;
        this._boundPresetsChanged = () => this._loadPresetNames();
        this._scrollTarget = null;
        this._scrollResetTimer = null;
        this._lastScrollTriggerTs = 0;
        this._lastIpcScrollTs = 0;
        this._keybinds = this._getDefaultScrollKeybinds();
        this._clearScrollTarget = () => {
            this._scrollTarget = null;
            if (this._scrollResetTimer) {
                clearTimeout(this._scrollResetTimer);
                this._scrollResetTimer = null;
            }
        };
        this._handleWindowKeydown = e => {
            if (this._matchesKeybind(e, this._keybinds.nextStep)) {
                e.preventDefault();
                this.handleScreenAnswer();
                return;
            }
            if (performance.now() - this._lastIpcScrollTs < 40) {
                return;
            }
            const upMatch = this._matchesKeybind(e, this._keybinds.scrollUp) || (e.code === 'PageUp' && !e.ctrlKey && !e.altKey && !e.metaKey);
            if (upMatch) {
                e.preventDefault();
                this._scrollResponseBy(-1);
                return;
            }
            const downMatch = this._matchesKeybind(e, this._keybinds.scrollDown) || (e.code === 'PageDown' && !e.ctrlKey && !e.altKey && !e.metaKey);
            if (downMatch) {
                e.preventDefault();
                this._scrollResponseBy(1);
            }
        };
        this._handleWindowPaste = e => {
            const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
            const textInput = this.shadowRoot?.querySelector('#textInput');
            if (textInput && path.includes(textInput)) {
                return;
            }
            const firstTarget = path[0] || e.target;
            if (firstTarget && (firstTarget.tagName === 'INPUT' || firstTarget.tagName === 'TEXTAREA') && !this.contains(firstTarget)) {
                return;
            }
            this._handlePasteEvent(e);
        };
    }

    _getDefaultScrollKeybinds() {
        const isMac = Boolean(window.cheatingDaddy?.isMacOS || navigator.platform.includes('Mac'));
        if (window.cheatingDaddy?.keybinds?.getDefaultKeybinds) {
            return window.cheatingDaddy.keybinds.getDefaultKeybinds(isMac);
        }
        return {
            nextStep: isMac ? 'Cmd+Enter' : 'Ctrl+Enter',
            scrollUp: isMac ? 'Cmd+Shift+Up' : 'Ctrl+Shift+Up',
            scrollDown: isMac ? 'Cmd+Shift+Down' : 'Ctrl+Shift+Down',
        };
    }

    async _loadScrollKeybinds() {
        try {
            const saved = await window.cheatingDaddy?.storage?.getKeybinds?.();
            if (saved && typeof saved === 'object') {
                this._keybinds = { ...this._getDefaultScrollKeybinds(), ...saved };
                this.requestUpdate();
            }
        } catch (error) {
            console.warn('Could not load scroll keybinds:', error);
        }
    }

    _matchesKeybind(e, accelerator) {
        if (window.cheatingDaddy?.keybinds?.keyEventMatchesAccelerator) {
            return window.cheatingDaddy.keybinds.keyEventMatchesAccelerator(e, accelerator);
        }
        return false;
    }

    getProfileNames() {
        if (this._presetNames) return this._presetNames;
        return Object.fromEntries(cheatingDaddy.presets.builtIn.map(preset => [preset.value, preset.label]));
    }

    async _loadPresetNames() {
        try {
            const list = await cheatingDaddy.presets.list();
            this._presetNames = Object.fromEntries(list.map(preset => [preset.value, preset.label]));
        } catch (error) {
            console.warn('Could not load preset names:', error);
        }
    }

    _copyCurrentResponse() {
        if (this.responses.length === 0 || this.currentResponseIndex < 0) return;
        const text = String(this.responses[this.currentResponseIndex] || '');
        if (!text.trim() || !cheatingDaddy.copyText(text)) return;
        this._copied = true;
        clearTimeout(this._copiedTimer);
        this._copiedTimer = setTimeout(() => {
            this._copied = false;
        }, 1500);
    }

    _toggleTranscript() {
        this._showTranscript = !this._showTranscript;
    }

    // Puts a transcript line into the message box so a misheard word can be fixed before it is sent
    _editLine(line) {
        const input = this.shadowRoot.querySelector('#textInput');
        if (!input || !line?.text) return;
        input.value = line.text;
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
    }

    _askAboutLine(line) {
        if (line?.text) {
            this.onSendText(line.text);
        }
    }

    getCurrentResponse() {
        const profileNames = this.getProfileNames();
        return this.responses.length > 0 && this.currentResponseIndex >= 0
            ? this.responses[this.currentResponseIndex]
            : `Listening to your ${profileNames[this.selectedProfile] || 'session'}...`;
    }

    renderMarkdown(content) {
        if (typeof window !== 'undefined' && window.marked) {
            try {
                window.marked.setOptions({
                    breaks: true,
                    gfm: true,
                    sanitize: false,
                });
                const rendered = cheatingDaddy.sanitizeHtml(window.marked.parse(content));
                return this.wrapWordsInSpans(rendered);
            } catch (error) {
                console.warn('Error parsing markdown:', error);
                return cheatingDaddy.escapeHtml(content);
            }
        }
        return cheatingDaddy.escapeHtml(content);
    }

    wrapWordsInSpans(html) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(html, 'text/html');
        const tagsToSkip = ['PRE'];

        function wrap(node) {
            if (node.nodeType === Node.TEXT_NODE && node.textContent.trim() && !tagsToSkip.includes(node.parentNode.tagName)) {
                const words = node.textContent.split(/(\s+)/);
                const frag = document.createDocumentFragment();
                words.forEach(word => {
                    if (word.trim()) {
                        const span = document.createElement('span');
                        span.setAttribute('data-word', '');
                        span.textContent = word;
                        frag.appendChild(span);
                    } else {
                        frag.appendChild(document.createTextNode(word));
                    }
                });
                node.parentNode.replaceChild(frag, node);
            } else if (node.nodeType === Node.ELEMENT_NODE && !tagsToSkip.includes(node.tagName)) {
                Array.from(node.childNodes).forEach(wrap);
            }
        }
        Array.from(doc.body.childNodes).forEach(wrap);
        return doc.body.innerHTML;
    }

    navigateToPreviousResponse() {
        if (this.currentResponseIndex > 0) {
            this.currentResponseIndex--;
            this.dispatchEvent(
                new CustomEvent('response-index-changed', {
                    detail: { index: this.currentResponseIndex },
                })
            );
            this.requestUpdate();
        }
    }

    navigateToNextResponse() {
        if (this.currentResponseIndex < this.responses.length - 1) {
            this.currentResponseIndex++;
            this.dispatchEvent(
                new CustomEvent('response-index-changed', {
                    detail: { index: this.currentResponseIndex },
                })
            );
            this.requestUpdate();
        }
    }

    _scrollResponseBy(direction, { fromIpc = false } = {}) {
        const container = this.shadowRoot?.querySelector('.response-container');
        if (!container) {
            return;
        }

        const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
        const step = Math.max(110, Math.round(container.clientHeight * 0.4));
        const now = performance.now();
        if (fromIpc) {
            this._lastIpcScrollTs = now;
        }
        const isRapid = now - this._lastScrollTriggerTs < 140;
        this._lastScrollTriggerTs = now;

        const base = this._scrollTarget !== null ? this._scrollTarget : container.scrollTop;
        const target = Math.max(0, Math.min(maxScroll, base + direction * step));
        this._scrollTarget = target;

        if (this._scrollResetTimer) {
            clearTimeout(this._scrollResetTimer);
        }
        this._scrollResetTimer = setTimeout(() => {
            this._scrollTarget = null;
            this._scrollResetTimer = null;
        }, 350);

        if (typeof container.scrollTo === 'function') {
            container.scrollTo({ top: target, behavior: isRapid ? 'auto' : 'smooth' });
        } else {
            container.scrollTop = target;
        }
    }

    scrollResponseUp() {
        this._scrollResponseBy(-1);
    }

    scrollResponseDown() {
        this._scrollResponseBy(1);
    }

    connectedCallback() {
        super.connectedCallback();
        this._loadScrollKeybinds();
        this._loadPresetNames();
        window.addEventListener('presets-changed', this._boundPresetsChanged);
        window.addEventListener('keydown', this._handleWindowKeydown);
        window.addEventListener('paste', this._handleWindowPaste);

        if (window.require) {
            const { ipcRenderer } = window.require('electron');

            this.handlePreviousResponse = () => this.navigateToPreviousResponse();
            this.handleNextResponse = () => this.navigateToNextResponse();
            this.handleScrollUp = () => this._scrollResponseBy(-1, { fromIpc: true });
            this.handleScrollDown = () => this._scrollResponseBy(1, { fromIpc: true });

            ipcRenderer.on('navigate-previous-response', this.handlePreviousResponse);
            ipcRenderer.on('navigate-next-response', this.handleNextResponse);
            ipcRenderer.on('scroll-response-up', this.handleScrollUp);
            ipcRenderer.on('scroll-response-down', this.handleScrollDown);
        }
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this._stopWaveformAnimation();
        this._clearScrollTarget();
        clearTimeout(this._copiedTimer);
        this._pendingImage = null;
        window.removeEventListener('presets-changed', this._boundPresetsChanged);
        window.removeEventListener('keydown', this._handleWindowKeydown);
        window.removeEventListener('paste', this._handleWindowPaste);

        if (window.require) {
            const { ipcRenderer } = window.require('electron');
            if (this.handlePreviousResponse) ipcRenderer.removeListener('navigate-previous-response', this.handlePreviousResponse);
            if (this.handleNextResponse) ipcRenderer.removeListener('navigate-next-response', this.handleNextResponse);
            if (this.handleScrollUp) ipcRenderer.removeListener('scroll-response-up', this.handleScrollUp);
            if (this.handleScrollDown) ipcRenderer.removeListener('scroll-response-down', this.handleScrollDown);
        }
    }

    _readImageBlobToJpeg(blob) {
        return new Promise((resolve, reject) => {
            const objectUrl = URL.createObjectURL(blob);
            const img = new Image();
            img.onload = () => {
                URL.revokeObjectURL(objectUrl);
                const maxWidth = 1280;
                const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
                const width = Math.max(1, Math.round(img.naturalWidth * scale));
                const height = Math.max(1, Math.round(img.naturalHeight * scale));
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                canvas.getContext('2d').drawImage(img, 0, 0, width, height);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
                const base64 = dataUrl.split(',')[1] || '';
                const sizeKb = Math.max(1, Math.round((base64.length * 3) / 4 / 1024));
                resolve({ dataUrl, base64, width, height, sizeKb });
            };
            img.onerror = () => {
                URL.revokeObjectURL(objectUrl);
                reject(new Error('Could not decode pasted image'));
            };
            img.src = objectUrl;
        });
    }

    async _handlePasteEvent(e) {
        const items = Array.from(e.clipboardData?.items || []);
        const imageItem = items.find(item => item.type && item.type.startsWith('image/'));
        if (imageItem) {
            e.preventDefault();
            e.stopPropagation();
            const blob = imageItem.getAsFile();
            if (!blob) return;
            try {
                this._pendingImage = await this._readImageBlobToJpeg(blob);
                await this._focusTextInput();
            } catch (err) {
                console.warn('Paste image conversion failed:', err);
            }
            return;
        }

        const plainText = e.clipboardData?.getData('text/plain') || '';
        if (!plainText && window.cheatingDaddy?.readClipboardImage) {
            const nativeImg = window.cheatingDaddy.readClipboardImage();
            if (nativeImg) {
                e.preventDefault();
                e.stopPropagation();
                this._pendingImage = nativeImg;
                await this._focusTextInput();
            }
        }
    }

    /** After a paste, Enter should send the picture wherever the focus was before. */
    async _focusTextInput() {
        this.requestUpdate();
        await this.updateComplete;
        this.shadowRoot?.querySelector('#textInput')?.focus();
    }

    async _sendQuickFollowup(actionId) {
        if (this.responses.length === 0) return;
        try {
            const prefs = await window.cheatingDaddy?.storage?.getPreferences?.();
            const prompt = window.cheatingDaddy?.quickFollowups?.buildPrompt?.(actionId, prefs?.responseLanguage || 'auto');
            if (prompt) {
                await this.onSendText(prompt);
            }
        } catch (err) {
            console.warn('Quick follow-up failed:', err);
        }
    }

    async handleSendText() {
        const textInput = this.shadowRoot.querySelector('#textInput');
        const message = textInput ? textInput.value.trim() : '';

        if (this._pendingImage) {
            const image = this._pendingImage;
            this._pendingImage = null;
            if (textInput) textInput.value = '';
            this.isAnalyzing = true;
            this._responseCountWhenStarted = this.responses.length;
            this.requestUpdate();
            const res = await window.cheatingDaddy?.sendImageMessage?.(image.base64, message);
            if (!res?.success) {
                this.isAnalyzing = false;
            }
            return;
        }

        if (message) {
            textInput.value = '';
            await this.onSendText(message);
        }
    }

    handleTextKeydown(e) {
        if (e.key === 'Escape' && this._pendingImage) {
            e.preventDefault();
            this._pendingImage = null;
            return;
        }
        if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            this.handleSendText();
        }
    }

    async handleScreenAnswer() {
        if (this.isAnalyzing) return;
        if (window.captureManualScreenshot) {
            this.isAnalyzing = true;
            this._responseCountWhenStarted = this.responses.length;
            window.captureManualScreenshot();
        }
    }

    _startWaveformAnimation() {
        const canvas = this.shadowRoot.querySelector('.analyze-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;

        const rect = canvas.getBoundingClientRect();
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        ctx.scale(dpr, dpr);

        const dangerColor = getComputedStyle(this).getPropertyValue('--danger').trim() || '#EF4444';
        const startTime = performance.now();
        const FADE_IN = 0.5; // seconds
        const PARTICLE_SPREAD = 4; // px inward from border
        const PARTICLE_COUNT = 250;

        // Pill perimeter helpers
        const w = rect.width;
        const h = rect.height;
        const r = h / 2; // pill radius = half height
        const straightLen = w - 2 * r;
        const arcLen = Math.PI * r;
        const perimeter = 2 * straightLen + 2 * arcLen;

        // Given a distance along the perimeter, return {x, y, nx, ny} (position + inward normal)
        const pointOnPerimeter = d => {
            d = ((d % perimeter) + perimeter) % perimeter;
            // Top straight: left to right
            if (d < straightLen) {
                return { x: r + d, y: 0, nx: 0, ny: 1 };
            }
            d -= straightLen;
            // Right arc
            if (d < arcLen) {
                const angle = -Math.PI / 2 + (d / arcLen) * Math.PI;
                return {
                    x: w - r + Math.cos(angle) * r,
                    y: r + Math.sin(angle) * r,
                    nx: -Math.cos(angle),
                    ny: -Math.sin(angle),
                };
            }
            d -= arcLen;
            // Bottom straight: right to left
            if (d < straightLen) {
                return { x: w - r - d, y: h, nx: 0, ny: -1 };
            }
            d -= straightLen;
            // Left arc
            const angle = Math.PI / 2 + (d / arcLen) * Math.PI;
            return {
                x: r + Math.cos(angle) * r,
                y: r + Math.sin(angle) * r,
                nx: -Math.cos(angle),
                ny: -Math.sin(angle),
            };
        };

        // Pre-seed random offsets for stable particles
        const seeds = [];
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            seeds.push({ pos: Math.random(), drift: Math.random(), depthSeed: Math.random() });
        }

        const draw = now => {
            const elapsed = (now - startTime) / 1000;
            const fade = Math.min(1, elapsed / FADE_IN);

            ctx.clearRect(0, 0, w, h);

            // ── Particle border ──
            ctx.fillStyle = dangerColor;
            for (let i = 0; i < PARTICLE_COUNT; i++) {
                const s = seeds[i];
                const along = (s.pos + s.drift * elapsed * 0.03) * perimeter;
                const depth = s.depthSeed * PARTICLE_SPREAD;
                const density = 1 - depth / PARTICLE_SPREAD;

                if (Math.random() > density) continue;

                const p = pointOnPerimeter(along);
                const px = p.x + p.nx * depth;
                const py = p.y + p.ny * depth;
                const size = 0.8 + density * 0.6;

                ctx.globalAlpha = fade * density * 0.85;
                ctx.beginPath();
                ctx.arc(px, py, size, 0, Math.PI * 2);
                ctx.fill();
            }

            // ── Waveform ──
            const midY = h / 2;
            const waves = [
                { freq: 3, amp: 0.35, speed: 2.5, opacity: 0.9, width: 1.8 },
                { freq: 5, amp: 0.2, speed: 3.5, opacity: 0.5, width: 1.2 },
                { freq: 7, amp: 0.12, speed: 5, opacity: 0.3, width: 0.8 },
            ];

            for (const wave of waves) {
                ctx.beginPath();
                ctx.strokeStyle = dangerColor;
                ctx.globalAlpha = wave.opacity * fade;
                ctx.lineWidth = wave.width;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';

                for (let x = 0; x <= w; x++) {
                    const norm = x / w;
                    const envelope = Math.sin(norm * Math.PI);
                    const y = midY + Math.sin(norm * Math.PI * 2 * wave.freq + elapsed * wave.speed) * (midY * wave.amp) * envelope;
                    if (x === 0) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                }
                ctx.stroke();
            }

            ctx.globalAlpha = 1;
            this._animFrame = requestAnimationFrame(draw);
        };

        this._animFrame = requestAnimationFrame(draw);
    }

    _stopWaveformAnimation() {
        if (this._animFrame) {
            cancelAnimationFrame(this._animFrame);
            this._animFrame = null;
        }
        const canvas = this.shadowRoot.querySelector('.analyze-canvas');
        if (canvas) {
            const ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
    }

    scrollToBottom() {
        setTimeout(() => {
            const container = this.shadowRoot.querySelector('.response-container');
            if (container) {
                container.scrollTop = container.scrollHeight;
            }
        }, 0);
    }

    firstUpdated() {
        super.firstUpdated();
        this.updateResponseContent();
    }

    updated(changedProperties) {
        super.updated(changedProperties);
        if (this._showTranscript && (changedProperties.has('transcript') || changedProperties.has('_showTranscript'))) {
            const panel = this.shadowRoot.querySelector('#transcriptPanel');
            if (panel) panel.scrollTop = panel.scrollHeight;
        }
        if (changedProperties.has('responses') || changedProperties.has('currentResponseIndex')) {
            this.updateResponseContent();
            if (changedProperties.has('currentResponseIndex')) {
                this._clearScrollTarget();
                const container = this.shadowRoot?.querySelector('.response-container');
                if (container) {
                    container.scrollTop = 0;
                }
            }
        }

        if (changedProperties.has('isAnalyzing')) {
            if (this.isAnalyzing) {
                this._startWaveformAnimation();
            } else {
                this._stopWaveformAnimation();
            }
        }

        if (changedProperties.has('responses') && this.isAnalyzing) {
            if (this.responses.length > this._responseCountWhenStarted) {
                this.isAnalyzing = false;
            }
        }
    }

    _attachCodeBlockCopyButtons(container) {
        for (const pre of container.querySelectorAll('pre')) {
            if (pre.querySelector('.code-copy-btn')) continue;
            const codeEl = pre.querySelector('code');
            const rawCode = codeEl ? codeEl.textContent : pre.textContent;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'code-copy-btn';
            btn.textContent = 'Copy';
            btn.title = 'Copy code block';
            let resetTimer = null;
            btn.addEventListener('click', event => {
                event.stopPropagation();
                const text = codeEl ? codeEl.textContent : rawCode;
                if (!cheatingDaddy.copyText(text)) return;
                btn.textContent = 'Copied';
                btn.classList.add('copied');
                clearTimeout(resetTimer);
                resetTimer = setTimeout(() => {
                    btn.textContent = 'Copy';
                    btn.classList.remove('copied');
                }, 1500);
            });
            pre.appendChild(btn);
        }
    }

    updateResponseContent() {
        const container = this.shadowRoot.querySelector('#responseContainer');
        if (container) {
            const currentResponse = this.getCurrentResponse();
            const renderedResponse = this.renderMarkdown(currentResponse);
            container.innerHTML = renderedResponse;
            this._attachCodeBlockCopyButtons(container);
            if (this.shouldAnimateResponse) {
                this.dispatchEvent(new CustomEvent('response-animation-complete', { bubbles: true, composed: true }));
            }
        }
    }

    _renderTranscriptPanel() {
        const lines = this.transcript || [];
        return html`
            <div class="transcript-panel" id="transcriptPanel">
                ${
                    lines.length === 0
                        ? html`<div class="transcript-empty">Nothing heard yet. Spoken text appears here as it is recognized.</div>`
                        : lines.map(
                              line => html`
                                  <div class="transcript-line">
                                      <span class="transcript-who ${line.source}">${line.source === 'you' ? 'You' : 'Speaker'}</span>
                                      <span
                                          class="transcript-text"
                                          title="Double-click to edit before sending"
                                          @dblclick=${() => this._editLine(line)}
                                          >${line.text}</span
                                      >
                                      <span class="transcript-actions">
                                          <button
                                              class="transcript-ask"
                                              @click=${() => this._editLine(line)}
                                              title="Put this line in the message box to fix it first"
                                          >
                                              Edit
                                          </button>
                                          <button
                                              class="transcript-ask"
                                              @click=${() => this._askAboutLine(line)}
                                              title="Send this line as a question"
                                          >
                                              Ask
                                          </button>
                                      </span>
                                  </div>
                              `
                          )
                }
            </div>
        `;
    }

    render() {
        const hasMultipleResponses = this.responses.length > 1;

        return html`
            <div class="response-container" id="responseContainer" @wheel=${this._clearScrollTarget} @pointerdown=${this._clearScrollTarget}></div>

            ${this.hasTranscript && this._showTranscript ? this._renderTranscriptPanel() : ''}
            ${
                this.responses.length > 0 && window.cheatingDaddy?.quickFollowups?.actions?.length
                    ? html`
                          <div class="quick-followups">
                              ${window.cheatingDaddy.quickFollowups.actions.map(
                                  action =>
                                      html`<button
                                          type="button"
                                          class="followup-btn"
                                          @click=${() => this._sendQuickFollowup(action.id)}
                                          title=${action.instruction}
                                      >
                                          ${action.label}
                                      </button>`
                              )}
                          </div>
                      `
                    : ''
            }

            <div class="response-nav">
                <div class="nav-side">
                    ${
                        this.hasTranscript
                            ? html`<button
                                  class="tool-btn ${this._showTranscript ? 'active' : ''}"
                                  @click=${this._toggleTranscript}
                                  title="Show what was heard"
                              >
                                  Transcript${this.transcript.length > 0 ? html` <span class="tool-count">${this.transcript.length}</span>` : ''}
                              </button>`
                            : ''
                    }
                </div>
                <div class="nav-center">
                    ${
                        hasMultipleResponses
                            ? html`
                                  <button
                                      class="nav-btn"
                                      @click=${this.navigateToPreviousResponse}
                                      ?disabled=${this.currentResponseIndex <= 0}
                                      title="Previous response"
                                  >
                                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                                          <path
                                              fill-rule="evenodd"
                                              d="M11.78 5.22a.75.75 0 0 1 0 1.06L8.06 10l3.72 3.72a.75.75 0 1 1-1.06 1.06l-4.25-4.25a.75.75 0 0 1 0-1.06l4.25-4.25a.75.75 0 0 1 1.06 0Z"
                                              clip-rule="evenodd"
                                          />
                                      </svg>
                                  </button>
                                  <span class="response-counter">${this.currentResponseIndex + 1} of ${this.responses.length}</span>
                                  <button
                                      class="nav-btn"
                                      @click=${this.navigateToNextResponse}
                                      ?disabled=${this.currentResponseIndex >= this.responses.length - 1}
                                      title="Next response"
                                  >
                                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                                          <path
                                              fill-rule="evenodd"
                                              d="M8.22 5.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L11.94 10 8.22 6.28a.75.75 0 0 1 0-1.06Z"
                                              clip-rule="evenodd"
                                          />
                                      </svg>
                                  </button>
                              `
                            : ''
                    }
                </div>
                <div class="nav-side right">
                    <button class="tool-btn" @click=${this._copyCurrentResponse} ?disabled=${this.responses.length === 0} title="Copy this answer">
                        ${this._copied ? 'Copied' : 'Copy'}
                    </button>
                </div>
            </div>

            ${
                this._pendingImage
                    ? html`
                          <div class="pending-image-bar">
                              <div class="pending-image-info">
                                  <img class="pending-image-thumb" .src=${this._pendingImage.dataUrl} alt="Pasted screenshot" />
                                  <span class="pending-image-meta"
                                      >Pasted screenshot · ${this._pendingImage.width}x${this._pendingImage.height} (~${this._pendingImage.sizeKb}
                                      KB)</span
                                  >
                              </div>
                              <button
                                  type="button"
                                  class="pending-image-clear"
                                  title="Remove pasted screenshot"
                                  @click=${() => {
                                      this._pendingImage = null;
                                  }}
                              >
                                  ×
                              </button>
                          </div>
                      `
                    : ''
            }

            <div class="input-bar">
                <div class="input-bar-inner">
                    <input
                        type="text"
                        id="textInput"
                        placeholder=${this._pendingImage ? 'Ask about this screenshot (or press Enter)...' : 'Type a message...'}
                        @keydown=${this.handleTextKeydown}
                        @paste=${this._handlePasteEvent}
                    />
                </div>
                <button
                    class="analyze-btn ${this.isAnalyzing ? 'analyzing' : ''}"
                    @click=${this.handleScreenAnswer}
                    title="Analyze Screen (${this._keybinds.nextStep})"
                >
                    <canvas class="analyze-canvas"></canvas>
                    <span class="analyze-btn-content">
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24">
                            <path
                                fill="none"
                                stroke="currentColor"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M13 3v7h6l-8 11v-7H5z"
                            />
                        </svg>
                        Analyze Screen
                        <span class="analyze-shortcut">${this._keybinds.nextStep}</span>
                    </span>
                </button>
            </div>
        `;
    }
}

customElements.define('assistant-view', AssistantView);
