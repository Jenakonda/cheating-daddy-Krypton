// Teleprompter player: shows a script past a reading line, scrolled by hand or at a chosen pace.
import { html, css, LitElement } from '../../assets/lit-core-2.7.4.min.js';

// Where the reading line sits, as a share of the text area's height
const READING_LINE = 0.3;
const LINE_HEIGHT = 1.5;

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
    back: 'M15 5l-7 7l7 7',
    play: 'M8 5v14l11-7z',
    pause: 'M8 5v14M16 5v14',
    up: 'M5 15l7-7l7 7',
    down: 'M5 9l7 7l7-7',
    restart: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5',
    textSize: 'M3 7V5h12v2M9 5v14M7 19h4M14 13v-1h7v1M17.5 12v7M16 19h3',
    width: 'M3 5v14M21 5v14M7 12h10M10 9l-3 3l3 3M14 9l3 3l-3 3',
};

export class TeleprompterPlayer extends LitElement {
    static styles = css`
        * {
            box-sizing: border-box;
            font-family: var(--font);
            margin: 0;
            padding: 0;
            user-select: none;
            cursor: default;
        }

        :host {
            display: flex;
            flex-direction: column;
            height: 100%;
            min-height: 0;
            color: var(--text-primary);
        }

        button,
        input,
        label,
        .progress {
            cursor: pointer;
            accent-color: var(--accent);
        }

        svg {
            width: 16px;
            height: 16px;
            flex-shrink: 0;
            pointer-events: none;
        }

        /* ── Top bar ── */

        .bar {
            display: flex;
            align-items: center;
            gap: var(--space-sm);
            flex-shrink: 0;
            height: 40px;
            padding: 0 var(--space-sm);
            border-bottom: 1px solid var(--border);
            font-size: var(--font-size-xs);
            color: var(--text-muted);
            -webkit-app-region: drag;
        }

        .bar button {
            -webkit-app-region: no-drag;
        }

        .bar .title {
            flex: 1;
            min-width: 0;
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
            text-align: center;
            color: var(--text-secondary);
            font-size: var(--font-size-sm);
            font-weight: var(--font-weight-medium);
        }

        .time {
            font-family: var(--font-mono);
        }

        .badge {
            border: 1px solid var(--border);
            border-radius: 999px;
            padding: 2px 8px;
        }

        /* ── Text ── */

        .stage {
            position: relative;
            flex: 1;
            min-height: 0;
        }

        /* A soft band with a marker at each side: text passes through it without being cut by an edge */
        .reading-line {
            position: absolute;
            left: 0;
            right: 0;
            background: linear-gradient(
                to bottom,
                transparent,
                color-mix(in srgb, var(--accent) 10%, transparent) 30%,
                color-mix(in srgb, var(--accent) 10%, transparent) 70%,
                transparent
            );
            pointer-events: none;
        }

        .reading-line::before,
        .reading-line::after {
            content: '';
            position: absolute;
            top: 50%;
            transform: translateY(-50%);
            border-top: 9px solid transparent;
            border-bottom: 9px solid transparent;
        }

        .reading-line::before {
            left: 6px;
            border-left: 11px solid var(--accent);
        }

        .reading-line::after {
            right: 6px;
            border-right: 11px solid var(--accent);
        }

        .scroller {
            position: relative;
            height: 100%;
            overflow-y: auto;
            overflow-x: hidden;
            /* The browser must not move the text by itself when the layout changes; _keepPlace does */
            overflow-anchor: none;
            /* What has been read fades out above the line, what comes fades in from below */
            mask-image: linear-gradient(to bottom, transparent, rgba(0, 0, 0, 0.3) 10%, #000 27%, #000 82%, transparent);
        }

        .scroller::-webkit-scrollbar {
            width: 0;
        }

        .text {
            margin: 0 auto;
            padding: 0 var(--space-lg);
            text-align: center;
            line-height: ${LINE_HEIGHT};
            font-weight: var(--font-weight-medium);
            overflow-wrap: anywhere;
        }

        .text div {
            text-wrap: balance;
        }

        .marker {
            font-size: 0.5em;
            font-weight: var(--font-weight-normal);
            line-height: 3.2;
            color: var(--text-secondary);
        }

        .marker span {
            display: inline-block;
            line-height: 1.8;
            padding: 0 12px;
            border: 1px solid var(--accent);
            border-radius: 999px;
            background: var(--accent-soft);
        }

        .gap {
            height: 0.8em;
        }

        .countdown {
            position: absolute;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            display: flex;
            align-items: center;
            justify-content: center;
            width: 120px;
            height: 120px;
            border: 3px solid var(--accent);
            border-radius: 50%;
            background: var(--bg-popover, #1a1a1e);
            font-size: 60px;
            font-weight: 500;
            color: var(--accent);
            pointer-events: none;
        }

        .hint {
            position: absolute;
            bottom: 10px;
            left: 50%;
            transform: translateX(-50%);
            max-width: calc(100% - 24px);
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
            padding: 5px 14px;
            border: 1px solid var(--border);
            border-radius: 999px;
            background: var(--bg-popover, #1a1a1e);
            font-size: var(--font-size-xs);
            color: var(--text-secondary);
            pointer-events: none;
        }

        /* ── Controls ── */

        .progress {
            flex-shrink: 0;
            padding: 4px 0;
        }

        .progress .track {
            height: 4px;
            background: var(--border);
            pointer-events: none;
        }

        .progress .done {
            height: 4px;
            border-radius: 0 2px 2px 0;
            background: var(--accent);
        }

        .controls {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: center;
            gap: 6px 14px;
            flex-shrink: 0;
            padding: 4px var(--space-sm) 8px;
            font-size: var(--font-size-xs);
            color: var(--text-secondary);
            transition: opacity 0.3s ease;
        }

        /* Out of the way while the text runs, back as soon as the pointer comes */
        .controls.running {
            opacity: 0.3;
        }

        .controls.running:hover,
        .controls.running:focus-within {
            opacity: 1;
        }

        .group {
            display: inline-flex;
            align-items: center;
            gap: 4px;
        }

        .btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 5px;
            min-width: 28px;
            height: 28px;
            border: 1px solid var(--border);
            border-radius: var(--radius-md);
            background: var(--bg-elevated);
            color: var(--text-primary);
            padding: 0 8px;
            font-size: var(--font-size-xs);
            transition:
                background var(--transition),
                border-color var(--transition);
        }

        .btn:hover {
            border-color: var(--border-strong);
            background: var(--bg-hover);
        }

        .segmented {
            gap: 0;
            border: 1px solid var(--border);
            border-radius: var(--radius-md);
            overflow: hidden;
        }

        .segmented .btn {
            border: none;
            border-radius: 0;
            background: transparent;
            color: var(--text-muted);
        }

        .segmented .btn.active {
            background: var(--accent-soft);
            color: var(--text-primary);
        }

        .btn.play {
            width: 40px;
            height: 40px;
            border: none;
            border-radius: 50%;
            background: var(--btn-primary-bg, var(--text-primary));
            color: var(--btn-primary-text, var(--bg-app));
        }

        .btn.play:hover {
            background: var(--btn-primary-hover, var(--text-primary));
        }

        .btn.play svg {
            width: 18px;
            height: 18px;
        }

        .value {
            min-width: 38px;
            text-align: center;
            font-family: var(--font-mono);
        }

        .value.wpm {
            min-width: 58px;
        }

        input[type='range'] {
            width: 100px;
        }

        /* A narrow window keeps the controls in one row */
        @media (max-width: 760px) {
            .controls {
                column-gap: 8px;
            }

            .controls .btn:not(.play) {
                min-width: 26px;
                padding: 0 6px;
            }

            [data-setting] .value {
                display: none;
            }

            input[type='range'] {
                width: 80px;
            }
        }

        /* A low window leaves the height to the text */
        @media (max-height: 420px) {
            .bar {
                height: 32px;
            }

            .bar .btn {
                height: 24px;
            }

            .controls {
                padding-bottom: 4px;
            }

            .btn.play {
                width: 30px;
                height: 30px;
            }

            .hint {
                display: none;
            }
        }
    `;

    static properties = {
        script: { type: Object },
        settings: { type: Object },
        clickThrough: { type: Boolean },
        onExit: { type: Function },
        onHide: { type: Function },
        _playing: { state: true },
        _countdown: { state: true },
        _progress: { state: true },
        _viewHeight: { state: true },
    };

    constructor() {
        super();
        this.script = { title: '', text: '' };
        this.settings = { ...cheatingDaddy.teleprompter.lib.DEFAULT_SETTINGS };
        this.clickThrough = false;
        this.onExit = () => {};
        this.onHide = () => {};
        this._playing = false;
        this._countdown = 0;
        this._progress = 0;
        this._viewHeight = 0;
        // Exact position in pixels: the element's scrollTop is rounded, which would stall a slow scroll
        this._position = 0;
        this._lastSet = 0;
        this._frame = null;
        this._countdownTimer = null;
        this._onKeyDown = event => this._handleKey(event);
        // A focused button would otherwise be pressed again when the space bar is released
        this._onKeyUp = event => {
            if (event.code === 'Space') event.preventDefault();
        };
        this._ipcHandlers = {
            'scroll-response-up': () => this.scrollByLines(-2),
            'scroll-response-down': () => this.scrollByLines(2),
            'navigate-previous-response': () => this.step(-1),
            'navigate-next-response': () => this.step(1),
        };
    }

    connectedCallback() {
        super.connectedCallback();
        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
        if (window.require) {
            const { ipcRenderer } = window.require('electron');
            for (const [channel, handler] of Object.entries(this._ipcHandlers)) ipcRenderer.on(channel, handler);
        }
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.pause();
        this._resizeObserver?.disconnect();
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
        if (window.require) {
            const { ipcRenderer } = window.require('electron');
            for (const [channel, handler] of Object.entries(this._ipcHandlers)) ipcRenderer.removeListener(channel, handler);
        }
    }

    firstUpdated() {
        this._resizeObserver = new ResizeObserver(() => this._keepPlace(() => (this._viewHeight = this._scroller.clientHeight)));
        this._resizeObserver.observe(this._scroller);
    }

    get _scroller() {
        return this.renderRoot.querySelector('.scroller');
    }

    get _maxScroll() {
        const scroller = this._scroller;
        return scroller ? Math.max(0, scroller.scrollHeight - scroller.clientHeight) : 0;
    }

    get _words() {
        return cheatingDaddy.teleprompter.lib.spokenWords(this.script.text);
    }

    // ── Position ──

    _moveTo(position) {
        const scroller = this._scroller;
        if (!scroller) return;
        const max = this._maxScroll;
        this._position = Math.max(0, Math.min(max, position));
        scroller.scrollTop = this._position;
        this._lastSet = scroller.scrollTop;
        this._progress = max > 0 ? this._position / max : 0;
    }

    // The wheel and the touchpad scroll the element directly, also while it runs by itself
    _handleScroll() {
        const scroller = this._scroller;
        if (Math.abs(scroller.scrollTop - this._lastSet) <= 2) return;
        this._position = scroller.scrollTop;
        this._lastSet = scroller.scrollTop;
        const max = this._maxScroll;
        this._progress = max > 0 ? this._position / max : 0;
    }

    /** Makes a change of layout without losing the place in the text. */
    async _keepPlace(change) {
        const progress = this._progress;
        change();
        await this.updateComplete;
        this._moveTo(progress * this._maxScroll);
    }

    scrollByLines(lines) {
        this._moveTo(this._position + lines * this.settings.fontSize * LINE_HEIGHT);
    }

    /** Brings the previous or next line of the script to the reading line. */
    step(direction) {
        const scroller = this._scroller;
        if (!scroller) return;
        const lead = scroller.clientHeight * READING_LINE;
        const tops = [...scroller.querySelectorAll('.line')].map(line => line.offsetTop - lead);
        const next = direction > 0 ? tops.find(top => top > this._position + 2) : tops.filter(top => top < this._position - 2).at(-1);
        this._moveTo(next ?? (direction > 0 ? this._maxScroll : 0));
    }

    restart() {
        this.pause();
        this._moveTo(0);
    }

    // A click on the bar below the text jumps to that part of the script
    _seek(event) {
        const bar = event.currentTarget.getBoundingClientRect();
        this._moveTo(((event.clientX - bar.left) / bar.width) * this._maxScroll);
    }

    // A click on the text starts and stops the automatic scrolling
    _clickText() {
        if (this.settings.mode === 'auto') this.toggle();
    }

    // ── Running by itself ──

    /** Space and Ctrl+Enter: start or stop in automatic mode, the next line in manual mode. */
    toggle() {
        if (this.settings.mode === 'manual') {
            this.step(1);
        } else if (this._playing || this._countdown) {
            this.pause();
        } else {
            this.play();
        }
    }

    play() {
        this.pause();
        if (this._position >= this._maxScroll - 1) this._moveTo(0);
        if (!this.settings.countdown) {
            this._run();
            return;
        }
        this._countdown = 3;
        this._countdownTimer = setInterval(() => {
            this._countdown -= 1;
            if (this._countdown > 0) return;
            clearInterval(this._countdownTimer);
            this._run();
        }, 1000);
    }

    pause() {
        clearInterval(this._countdownTimer);
        cancelAnimationFrame(this._frame);
        this._countdown = 0;
        this._playing = false;
    }

    _run() {
        this._playing = true;
        let previous = performance.now();
        const frame = now => {
            if (!this._playing) return;
            // A stalled window must not jump far ahead when it wakes up
            const seconds = Math.min(0.25, Math.max(0, (now - previous) / 1000));
            previous = now;
            const speed = cheatingDaddy.teleprompter.lib.scrollSpeed(this._maxScroll, this._words, this.settings.wpm);
            this._moveTo(this._position + speed * seconds);
            if (this._position >= this._maxScroll) {
                this._playing = false;
                return;
            }
            this._frame = requestAnimationFrame(frame);
        };
        this._frame = requestAnimationFrame(frame);
    }

    // ── Settings ──

    _update(changes, { save = true } = {}) {
        const next = cheatingDaddy.teleprompter.lib.sanitizeSettings({ ...this.settings, ...changes });
        if (next.mode === 'manual') this.pause();
        this._keepPlace(() => (this.settings = next));
        if (save) cheatingDaddy.teleprompter.save({ settings: next });
    }

    _stepSetting(key, direction) {
        this._update({ [key]: this.settings[key] + direction * cheatingDaddy.teleprompter.lib.LIMITS[key].step });
    }

    _handleKey(event) {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const isSlider = event.composedPath()[0]?.type === 'range';
        const actions = {
            Space: () => this.toggle(),
            ArrowDown: () => this.step(1),
            PageDown: () => this.step(1),
            ArrowUp: () => this.step(-1),
            PageUp: () => this.step(-1),
            ArrowRight: () => this._stepSetting('wpm', 1),
            ArrowLeft: () => this._stepSetting('wpm', -1),
            Home: () => this.restart(),
            Escape: () => this.onExit(),
        };
        if (!actions[event.code] || (isSlider && event.code.startsWith('Arrow'))) return;
        event.preventDefault();
        actions[event.code]();
    }

    _renderStepper(label, key, unit, path) {
        return html`
            <span class="group" data-setting=${key} title=${label}>
                ${icon(path)}
                <button class="btn" @click=${() => this._stepSetting(key, -1)} aria-label=${`${label}: less`}>−</button>
                <span class="value">${this.settings[key]}${unit}</span>
                <button class="btn" @click=${() => this._stepSetting(key, 1)} aria-label=${`${label}: more`}>+</button>
            </span>
        `;
    }

    _hint() {
        if (this._playing || this._countdown) return '';
        const back = 'Esc — back';
        if (this._progress >= 0.999) return `End of the script · Home — from the start · ${back}`;
        if (this._position > 0) return '';
        return this.settings.mode === 'auto'
            ? `Space or click — start · ↑ ↓ — lines · ← → — speed · ${back}`
            : `Space or ↓ — next line · wheel — scroll · ${back}`;
    }

    _renderControls() {
        const { lib } = cheatingDaddy.teleprompter;
        const { mode, wpm, countdown } = this.settings;
        const running = this._playing || this._countdown > 0;
        const auto = mode === 'auto';

        return html`
            <div class="controls ${running ? 'running' : ''}">
                <span class="group segmented">
                    <button class="btn mode-auto ${auto ? 'active' : ''}" @click=${() => this._update({ mode: 'auto' })}>Auto</button>
                    <button class="btn mode-manual ${auto ? '' : 'active'}" @click=${() => this._update({ mode: 'manual' })}>Manual</button>
                </span>
                <span class="group">
                    <button class="btn restart" @click=${() => this.restart()} title="From the start (Home)" aria-label="From the start">
                        ${icon(ICONS.restart)}
                    </button>
                    <button class="btn previous" @click=${() => this.step(-1)} title="Previous line (↑)" aria-label="Previous line">
                        ${icon(ICONS.up)}
                    </button>
                    ${
                        auto
                            ? html`<button
                                  class="btn play"
                                  @click=${() => this.toggle()}
                                  title=${running ? 'Pause (Space)' : 'Play (Space)'}
                                  aria-label=${running ? 'Pause' : 'Play'}
                              >
                                  ${icon(running ? ICONS.pause : ICONS.play)}
                              </button>`
                            : ''
                    }
                    <button class="btn next" @click=${() => this.step(1)} title="Next line (↓)" aria-label="Next line">${icon(ICONS.down)}</button>
                </span>
                ${
                    auto
                        ? html`<span class="group" title="Words per minute (← →)">
                              <input
                                  type="range"
                                  aria-label="Speed in words per minute"
                                  min=${lib.LIMITS.wpm.min}
                                  max=${lib.LIMITS.wpm.max}
                                  step=${lib.LIMITS.wpm.step}
                                  .value=${String(wpm)}
                                  @input=${e => this._update({ wpm: Number(e.target.value) }, { save: false })}
                                  @change=${e => this._update({ wpm: Number(e.target.value) })}
                              />
                              <span class="value wpm">${wpm} wpm</span>
                          </span>`
                        : ''
                }
                ${this._renderStepper('Text size', 'fontSize', 'px', ICONS.textSize)}
                ${this._renderStepper('Column width', 'width', '%', ICONS.width)}
                ${
                    auto
                        ? html`<label class="group" title="Count down before the text starts to move">
                              <input type="checkbox" .checked=${countdown} @change=${e => this._update({ countdown: e.target.checked })} />
                              3-2-1
                          </label>`
                        : ''
                }
            </div>
        `;
    }

    render() {
        const { lib } = cheatingDaddy.teleprompter;
        const { wpm, fontSize, width } = this.settings;
        const lead = Math.round(this._viewHeight * READING_LINE);
        const lineHeight = Math.round(fontSize * LINE_HEIGHT);
        const remaining = lib.readingSeconds(this._words, wpm) * (1 - this._progress);
        const hint = this._hint();

        return html`
            <div class="bar">
                <button class="btn back" @click=${() => this.onExit()} title="Back to the script (Esc)">${icon(ICONS.back)} Back</button>
                <span class="title">${this.script.title || 'Untitled'}</span>
                <span class="time">${lib.formatClock(remaining)} left</span>
                ${this.clickThrough ? html`<span class="badge">Click-through</span>` : ''}
                <button class="btn" @click=${() => this.onHide()}>Hide</button>
            </div>

            <div class="stage">
                <div class="reading-line" style=${`top:${lead - Math.round(lineHeight * 0.2)}px;height:${Math.round(lineHeight * 1.4)}px`}></div>
                <div class="scroller" @scroll=${() => this._handleScroll()} @click=${() => this._clickText()}>
                    <div style=${`height:${lead}px`}></div>
                    <div class="text" style=${`font-size:${fontSize}px;width:${width}%`}>
                        ${lib.splitBlocks(this.script.text).map(block => {
                            if (block.type === 'gap') return html`<div class="gap"></div>`;
                            if (block.type === 'marker') return html`<div class="marker"><span>${block.text.slice(1, -1)}</span></div>`;
                            return html`<div class="line">${block.text}</div>`;
                        })}
                    </div>
                    <div style=${`height:${this._viewHeight - lead}px`}></div>
                </div>
                ${this._countdown ? html`<div class="countdown">${this._countdown}</div>` : ''} ${hint ? html`<div class="hint">${hint}</div>` : ''}
            </div>

            <div class="progress" @click=${e => this._seek(e)} title="Click to jump">
                <div class="track"><div class="done" style=${`width:${(this._progress * 100).toFixed(1)}%`}></div></div>
            </div>
            ${this._renderControls()}
        `;
    }
}

customElements.define('teleprompter-player', TeleprompterPlayer);
