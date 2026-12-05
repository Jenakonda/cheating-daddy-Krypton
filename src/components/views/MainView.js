import { html, LitElement } from '../../assets/lit-core-2.7.4.min.js';
import { mainViewStyles } from './main/styles.js';
import {
    LOCAL_LLM_PRESETS,
    SPEECH_VOCABULARY_MAX_LENGTH,
    PROFILE_OPTIONS,
    CLAUDE_MODEL_PRESETS,
    buildAgyModelFamilies,
    resolveAgyModelSelection,
    API_CONTEXT_LIMIT_OPTIONS,
    MODE_OPTIONS,
} from './main/options.js';
import { renderModeSwitch } from './main/render-common.js';
import { renderByokMode, renderMixedRoutes, renderMixedMode } from './main/render-api.js';
import { renderCliMode } from './main/render-cli.js';
import { renderLocalMode } from './main/render-local.js';
import { renderSessionQuickSettings, renderContextFolderCard } from './main/render-setup.js';
import { renderCliHelp, renderLocalHelp } from './main/render-help.js';

export class MainView extends LitElement {
    static styles = mainViewStyles;

    static properties = {
        onStart: { type: Function },
        onExternalLink: { type: Function },
        selectedProfile: { type: String },
        onProfileChange: { type: Function },
        selectedLanguage: { type: String },
        onLanguageChange: { type: Function },
        isInitializing: { type: Boolean },
        whisperDownloading: { type: Boolean },
        downloadProgress: { type: Object },
        onCancelDownload: { type: Function },
        // Internal state
        _mode: { state: true },
        _presetOptions: { state: true },
        _geminiKey: { state: true },
        _groqKey: { state: true },
        _keysProtected: { state: true },
        _geminiLiveModel: { state: true },
        _geminiModel: { state: true },
        _apiContextLimit: { state: true },
        _geminiModelLists: { state: true },
        _geminiCustomFields: { state: true },
        _geminiModelStatus: { state: true },
        _startError: { state: true },
        _backupKeys: { state: true },
        _mixedRoutes: { state: true },
        _groqModel: { state: true },
        _groqImageModel: { state: true },
        _disableGroqThinking: { state: true },
        _tokenError: { state: true },
        _keyError: { state: true },
        // Local AI state
        _localLlmModel: { state: true },
        _useCustomLocalLlmModel: { state: true },
        _whisperModel: { state: true },
        _speechVocabulary: { state: true },
        _showLocalHelp: { state: true },
        // CLI state
        _cliPrimaryProvider: { state: true },
        _cliFallbackEnabled: { state: true },
        _cliClaudeModel: { state: true },
        _cliClaudeEffort: { state: true },
        _useCustomClaudeModel: { state: true },
        _cliGeminiModel: { state: true },
        _useCustomGeminiModel: { state: true },
        _agyLiveModels: { state: true },
        _loadingCliModels: { state: true },
        _cliClaudePath: { state: true },
        _cliGeminiPath: { state: true },
        _cliUseSubscriptionAuth: { state: true },
        _cliWhisperEnabled: { state: true },
        _cliMicContextOnly: { state: true },
        _audioMode: { state: true },
        _selectedLanguage: { state: true },
        _responseLanguage: { state: true },
        _contextFolderEnabled: { state: true },
        _contextFolderSummary: { state: true },
        _loadingContextFolder: { state: true },
        _contextFolderNotice: { state: true },
        _cliStatus: { state: true },
        _checkingCliStatus: { state: true },
        _launchingCliSetup: { state: true },
        _cliSetupNotice: { state: true },
        _showCliHelp: { state: true },
        _cliError: { state: true },
        _displays: { state: true },
        _selectedDisplayId: { state: true },
    };

    constructor() {
        super();
        this.onStart = () => {};
        this.onExternalLink = () => {};
        this.selectedProfile = 'interview';
        this.onProfileChange = () => {};
        this.selectedLanguage = 'auto';
        this.onLanguageChange = null;
        this.isInitializing = false;
        this.whisperDownloading = false;
        this.downloadProgress = { active: false, label: '', percentage: null };
        this.onCancelDownload = () => {};

        this._mode = 'cli';
        this._geminiKey = '';
        this._groqKey = '';
        this._keysProtected = true;
        this._geminiLiveModel = 'gemini-3.8-live';
        this._geminiModel = 'gemini-3.8-flash';
        this._apiContextLimit = API_CONTEXT_LIMIT_OPTIONS[0].value;
        this._geminiModelLists = null;
        this._geminiCustomFields = {};
        this._geminiModelStatus = '';
        this._startError = '';
        this._backupKeys = { gemini: [], groq: [] };
        this._mixedRoutes = { voice: 'byok', screen: 'cli', text: 'cli' };
        this._groqModel = 'qwen/qwen3.6-27b';
        this._groqImageModel = 'qwen/qwen3.6-27b';
        this._disableGroqThinking = true;
        this._tokenError = false;
        this._keyError = false;
        this._showLocalHelp = false;
        this._localLlmModel = 'unsloth/Qwen3.5-4B-GGUF:Q4_K_M';
        this._useCustomLocalLlmModel = false;
        this._whisperModel = 'small-q5_1';
        this._speechVocabulary = '';

        this._cliPrimaryProvider = 'claude';
        this._cliFallbackEnabled = true;
        this._cliClaudeModel = 'sonnet';
        this._cliClaudeEffort = 'auto';
        this._useCustomClaudeModel = false;
        this._cliGeminiModel = 'gemini-4-hydrogen-low';
        this._useCustomGeminiModel = false;
        this._agyLiveModels = [];
        this._loadingCliModels = false;
        this._cliClaudePath = '';
        this._cliGeminiPath = '';
        this._cliUseSubscriptionAuth = true;
        this._cliWhisperEnabled = true;
        this._cliMicContextOnly = true;
        this._audioMode = 'speaker_only';
        this._selectedLanguage = 'auto';
        this._responseLanguage = 'auto';
        this._contextFolderEnabled = true;
        this._contextFolderSummary = null;
        this._loadingContextFolder = false;
        this._contextFolderNotice = '';
        this._cliStatus = null;
        this._checkingCliStatus = false;
        this._launchingCliSetup = '';
        this._cliSetupNotice = '';
        this._pendingCliSetupRefresh = false;
        this._showCliHelp = false;
        this._cliError = '';
        this._displays = [];
        this._selectedDisplayId = '';
        this._boundDisplaysChanged = () => this._refreshDisplays();

        this.boundKeydownHandler = this._handleKeydown.bind(this);
        this.boundFocusHandler = this._handleWindowFocus.bind(this);
        this._presetOptions = PROFILE_OPTIONS;
        this._boundPresetsChanged = () => this._loadPresetOptions();
        this._loadPresetOptions();
        this._loadFromStorage();
    }

    async _loadPresetOptions() {
        try {
            this._presetOptions = await cheatingDaddy.presets.list();
        } catch (error) {
            console.warn('Could not load presets:', error);
        }
    }

    async _loadFromStorage() {
        try {
            const [config, prefs] = await Promise.all([cheatingDaddy.storage.getConfig(), cheatingDaddy.storage.getPreferences()]);

            const storedMode = prefs.providerMode || 'cli';
            this._mode = storedMode === 'cloud' ? 'cli' : storedMode;

            if (storedMode === 'cloud') {
                await cheatingDaddy.storage.updatePreference('providerMode', this._mode);
            }

            // Load keys
            this._geminiKey = (await cheatingDaddy.storage.getApiKey().catch(() => '')) || '';
            this._groqKey = (await cheatingDaddy.storage.getGroqApiKey().catch(() => '')) || '';
            this._keysProtected = await cheatingDaddy.storage.areKeysProtected().catch(() => true);
            this._backupKeys = {
                gemini: await cheatingDaddy.storage.getBackupKeys('gemini').catch(() => []),
                groq: await cheatingDaddy.storage.getBackupKeys('groq').catch(() => []),
            };
            this._mixedRoutes = { ...this._mixedRoutes, ...prefs.mixedRoutes };
            this._geminiLiveModel = config.geminiLiveModel || 'gemini-3.8-live';
            this._geminiModel = config.geminiModel || 'gemini-3.8-flash';
            this._groqModel = config.groqModel || 'qwen/qwen3.6-27b';
            this._groqImageModel = config.groqImageModel || 'qwen/qwen3.6-27b';
            this._disableGroqThinking = config.disableGroqThinking === true;

            // Load local AI settings
            this._localLlmModel = prefs.localLlmModel || 'unsloth/Qwen3.5-4B-GGUF:Q4_K_M';
            this._useCustomLocalLlmModel = !LOCAL_LLM_PRESETS.some(preset => preset.value === this._localLlmModel);
            this._whisperModel = prefs.whisperModel || 'small-q5_1';
            this._speechVocabulary = prefs.speechVocabulary || '';

            // Load CLI settings
            this._cliPrimaryProvider = prefs.cliPrimaryProvider || 'claude';
            this._cliFallbackEnabled = prefs.cliFallbackEnabled ?? true;
            this._cliClaudeModel = prefs.cliClaudeModel || 'sonnet';
            this._cliClaudeEffort = prefs.cliClaudeEffort || 'auto';
            this._useCustomClaudeModel = !CLAUDE_MODEL_PRESETS.some(preset => preset.value === this._cliClaudeModel);
            this._cliGeminiModel = prefs.cliGeminiModel || 'gemini-4-hydrogen-low';
            this._useCustomGeminiModel = resolveAgyModelSelection(this._cliGeminiModel, this._getAgyFamilies()).mode === 'custom';
            this._cliClaudePath = prefs.cliClaudePath || '';
            this._cliGeminiPath = prefs.cliGeminiPath || '';
            this._cliUseSubscriptionAuth = prefs.cliUseSubscriptionAuth ?? true;
            this._cliWhisperEnabled = prefs.cliWhisperEnabled ?? true;
            this._cliMicContextOnly = prefs.cliMicContextOnly ?? true;
            this._audioMode = prefs.audioMode || 'speaker_only';
            this._selectedLanguage = prefs.selectedLanguage || this.selectedLanguage || 'auto';
            this._responseLanguage = prefs.responseLanguage || 'auto';
            this._contextFolderEnabled = prefs.contextFolderEnabled ?? true;
            this._apiContextLimit = Number(prefs.apiContextLimit) || API_CONTEXT_LIMIT_OPTIONS[0].value;
            this._selectedDisplayId = prefs.selectedDisplayId || '';

            this.requestUpdate();
            this._refreshDisplays();
            this._refreshCliStatus();
            this._refreshCliModels();
            this._refreshContextFolder(false);
        } catch (e) {
            console.error('Error loading MainView storage:', e);
        }
    }

    async _refreshCliStatus() {
        if (!cheatingDaddy.checkCliStatus) return;
        this._checkingCliStatus = true;
        this.requestUpdate();
        try {
            const status = await cheatingDaddy.checkCliStatus({
                claudePath: this._cliClaudePath,
                geminiPath: this._cliGeminiPath,
            });
            if (status) {
                this._cliStatus = status;
            }
        } catch (err) {
            console.error('Error checking CLI status:', err);
        } finally {
            this._checkingCliStatus = false;
            this.requestUpdate();
        }
    }

    connectedCallback() {
        super.connectedCallback();
        document.addEventListener('keydown', this.boundKeydownHandler);
        window.addEventListener('focus', this.boundFocusHandler);
        window.addEventListener('presets-changed', this._boundPresetsChanged);
        if (window.require) {
            window.require('electron').ipcRenderer.on('displays-changed', this._boundDisplaysChanged);
        }
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        document.removeEventListener('keydown', this.boundKeydownHandler);
        window.removeEventListener('focus', this.boundFocusHandler);
        window.removeEventListener('presets-changed', this._boundPresetsChanged);
        if (window.require) {
            window.require('electron').ipcRenderer.removeListener('displays-changed', this._boundDisplaysChanged);
        }
    }

    async _refreshDisplays() {
        if (!cheatingDaddy.listDisplays) return;
        const displays = await cheatingDaddy.listDisplays();
        this._displays = Array.isArray(displays) ? displays : [];
        if (this._displays.length > 0 && (!this._selectedDisplayId || !this._displays.some(d => d.id === this._selectedDisplayId))) {
            const primary = this._displays.find(d => d.primary) || this._displays[0];
            this._selectedDisplayId = primary?.id || '';
        }
        this.requestUpdate();
    }

    async _selectDisplay(displayId) {
        this._selectedDisplayId = String(displayId || '');
        await cheatingDaddy.switchDisplay?.(this._selectedDisplayId);
        this.requestUpdate();
    }

    async _handleWindowFocus() {
        if (!this._pendingCliSetupRefresh || !this._usesCli()) {
            return;
        }
        this._pendingCliSetupRefresh = false;
        await this._refreshCliStatus();
        if (this._cliStatus?.gemini?.installed) {
            this._refreshCliModels?.();
        }
    }

    async _launchCliSetup(provider, action = 'install') {
        if (!cheatingDaddy.launchCliSetup) return;
        this._launchingCliSetup = provider;
        this._cliError = '';
        this.requestUpdate();

        try {
            const customPath = provider === 'claude' ? this._cliClaudePath : this._cliGeminiPath;
            const res = await cheatingDaddy.launchCliSetup({ provider, action, customPath });
            if (res?.success) {
                this._pendingCliSetupRefresh = true;
                this._cliSetupNotice =
                    action === 'install'
                        ? `Terminal opened for ${res.label}. Finish installation & browser sign-in there, then return here.`
                        : `Terminal opened for ${res.label} sign-in. Complete login there, then return here.`;
            } else {
                this._cliError = res?.error || 'Failed to open CLI setup terminal.';
            }
        } catch (err) {
            this._cliError = err?.message || 'Failed to open CLI setup terminal.';
        } finally {
            this._launchingCliSetup = '';
            this.requestUpdate();
        }
    }

    async _checkCliSetupStatus() {
        this._pendingCliSetupRefresh = false;
        await this._refreshCliStatus();
        if (this._cliStatus?.gemini?.installed) {
            await this._refreshCliModels?.();
        }
        const claudeReady = this._cliStatus?.claude?.installed && this._cliStatus?.claude?.authStatus !== 'unauthenticated';
        const geminiReady = this._cliStatus?.gemini?.installed && this._cliStatus?.gemini?.authStatus !== 'unauthenticated';
        if (claudeReady || geminiReady) {
            this._cliSetupNotice = '';
            this.requestUpdate();
        }
    }

    _handleKeydown(e) {
        if (e.key === 'Escape') {
            if (this._showLocalHelp) {
                this._closeLocalHelp();
                return;
            }
            if (this._showCliHelp) {
                this._closeCliHelp();
                return;
            }
        }

        if (e.ctrlKey && e.key === 'Enter') {
            e.preventDefault();
            this._handleStart();
        }
    }

    // ── Mode and keys ──

    _usesCli() {
        return this._mode === 'cli' || (this._mode === 'mixed' && Object.values(this._mixedRoutes).includes('cli'));
    }

    _usesApi() {
        return this._mode === 'byok' || (this._mode === 'mixed' && Object.values(this._mixedRoutes).includes('byok'));
    }

    _hasApiKey(provider) {
        const primary = provider === 'gemini' ? this._geminiKey : this._groqKey;
        return Boolean(primary.trim()) || this._backupKeys[provider].some(key => key.trim());
    }

    async _saveMixedRoute(task, value) {
        this._mixedRoutes = { ...this._mixedRoutes, [task]: value };
        this._cliError = '';
        this._startError = '';
        this._keyError = false;
        await cheatingDaddy.storage.updatePreference('mixedRoutes', this._mixedRoutes);
        if (value === 'cli') {
            this._refreshCliStatus();
        }
    }

    async _saveBackupKeys(provider, keys) {
        this._backupKeys = { ...this._backupKeys, [provider]: keys };
        this._keyError = false;
        this._startError = '';
        await cheatingDaddy.storage.setBackupKeys(provider, keys);
    }

    // ── Persistence ──

    async _saveMode(mode) {
        this._mode = mode;
        this._tokenError = false;
        this._keyError = false;
        this._cliError = '';
        this._startError = '';
        await cheatingDaddy.storage.updatePreference('providerMode', mode);
        // "Full" or "Smart search" depends on the mode
        this._refreshContextFolder(false);
        if (this._usesCli()) {
            this._refreshCliStatus();
        }
        this.requestUpdate();
    }

    async _saveGeminiKey(val) {
        this._geminiKey = val;
        this._keyError = false;
        this._geminiModelLists = null;
        this._geminiModelStatus = '';
        this._startError = '';
        await cheatingDaddy.storage.setApiKey(val);
        this.requestUpdate();
    }

    async _saveGroqKey(val) {
        const changesProvider = Boolean(val) !== Boolean(this._groqKey);
        this._groqKey = val;
        await cheatingDaddy.storage.setGroqApiKey(val);
        if (changesProvider) this._refreshContextFolder(false);
        this.requestUpdate();
    }

    async _saveApiContextLimit(val) {
        this._apiContextLimit = Number(val);
        await cheatingDaddy.storage.updatePreference('apiContextLimit', this._apiContextLimit);
        this._refreshContextFolder(false);
        this.requestUpdate();
    }

    async _saveGeminiLiveModel(val) {
        this._geminiLiveModel = val;
        this._startError = '';
        await cheatingDaddy.storage.updateConfig('geminiLiveModel', val);
        this.requestUpdate();
    }

    async _saveGeminiModel(val) {
        this._geminiModel = val;
        await cheatingDaddy.storage.updateConfig('geminiModel', val);
        this.requestUpdate();
    }

    async _loadGeminiModels() {
        this._geminiModelStatus = 'Loading...';
        const result = await cheatingDaddy.listGeminiModels();
        if (result.success) {
            this._geminiModelLists = result.data;
            this._geminiModelStatus = `Loaded ${result.data.generate.length + result.data.live.length} models available to your key.`;
        } else {
            this._geminiModelStatus = result.error;
        }
    }

    triggerStartError(message) {
        this._startError = message || 'Could not start the session.';
    }

    async _saveGroqModel(val) {
        this._groqModel = val;
        await cheatingDaddy.storage.updateConfig('groqModel', val);
        this.requestUpdate();
    }

    async _saveGroqImageModel(val) {
        this._groqImageModel = val;
        await cheatingDaddy.storage.updateConfig('groqImageModel', val);
        this.requestUpdate();
    }

    async _saveDisableGroqThinking(disabled) {
        this._disableGroqThinking = disabled;
        await cheatingDaddy.storage.updateConfig('disableGroqThinking', disabled);
        this.requestUpdate();
    }

    async _saveLocalLlmModel(val) {
        this._localLlmModel = val;
        await cheatingDaddy.storage.updatePreference('localLlmModel', val);
        this.requestUpdate();
    }

    async _selectLocalLlmModel(value) {
        if (value === 'custom') {
            this._useCustomLocalLlmModel = true;
            this.requestUpdate();
            return;
        }

        this._useCustomLocalLlmModel = false;
        await this._saveLocalLlmModel(value);
    }

    async _saveSpeechVocabulary(val) {
        this._speechVocabulary = String(val || '').slice(0, SPEECH_VOCABULARY_MAX_LENGTH);
        await cheatingDaddy.storage.updatePreference('speechVocabulary', this._speechVocabulary);
    }

    async _saveWhisperModel(val) {
        this._whisperModel = val;
        await cheatingDaddy.storage.updatePreference('whisperModel', val);
        this.requestUpdate();
    }

    async _saveCliPrimaryProvider(val) {
        this._cliPrimaryProvider = val === 'gemini' ? 'gemini' : 'claude';
        this._cliError = '';
        await cheatingDaddy.storage.updatePreference('cliPrimaryProvider', this._cliPrimaryProvider);
        this.requestUpdate();
    }

    async _saveCliFallbackEnabled(enabled) {
        this._cliFallbackEnabled = Boolean(enabled);
        await cheatingDaddy.storage.updatePreference('cliFallbackEnabled', this._cliFallbackEnabled);
        this.requestUpdate();
    }

    async _saveCliUseSubscriptionAuth(enabled) {
        this._cliUseSubscriptionAuth = Boolean(enabled);
        await cheatingDaddy.storage.updatePreference('cliUseSubscriptionAuth', this._cliUseSubscriptionAuth);
        this.requestUpdate();
    }

    async _saveCliWhisperEnabled(enabled) {
        this._cliWhisperEnabled = Boolean(enabled);
        await cheatingDaddy.storage.updatePreference('cliWhisperEnabled', this._cliWhisperEnabled);
        this.requestUpdate();
    }

    async _saveAudioMode(val) {
        this._audioMode = val;
        await cheatingDaddy.storage.updatePreference('audioMode', val);
        await cheatingDaddy.refreshPreferencesCache?.();
        this.requestUpdate();
    }

    async _saveCliMicContextOnly(enabled) {
        this._cliMicContextOnly = Boolean(enabled);
        await cheatingDaddy.storage.updatePreference('cliMicContextOnly', this._cliMicContextOnly);
        await cheatingDaddy.refreshPreferencesCache?.();
        this.requestUpdate();
    }

    async _saveSelectedLanguage(val) {
        this._selectedLanguage = val;
        if (typeof this.onLanguageChange === 'function') {
            await this.onLanguageChange(val);
        } else {
            await cheatingDaddy.storage.updatePreference('selectedLanguage', val);
        }
        await cheatingDaddy.refreshPreferencesCache?.();
        this.requestUpdate();
    }

    async _saveProfile(val) {
        this.selectedProfile = val;
        if (typeof this.onProfileChange === 'function') {
            await this.onProfileChange(val);
        } else {
            await cheatingDaddy.storage.updatePreference('selectedProfile', val);
        }
        await cheatingDaddy.refreshPreferencesCache?.();
        this.requestUpdate();
    }

    async _saveResponseLanguage(val) {
        this._responseLanguage = val;
        await cheatingDaddy.storage.updatePreference('responseLanguage', val);
        await cheatingDaddy.refreshPreferencesCache?.();
        this.requestUpdate();
    }

    async _toggleContextFolder(enabled) {
        this._contextFolderEnabled = Boolean(enabled);
        this._contextFolderNotice = '';
        await cheatingDaddy.storage.updatePreference('contextFolderEnabled', this._contextFolderEnabled);
        await cheatingDaddy.refreshPreferencesCache?.();
        if (this._contextFolderSummary) {
            this._contextFolderSummary = { ...this._contextFolderSummary, enabled: this._contextFolderEnabled };
        }
        this.requestUpdate();
    }

    async _refreshContextFolder(force = false) {
        if (!cheatingDaddy.contextFolder?.getSummary) return;
        this._loadingContextFolder = true;
        this.requestUpdate();
        try {
            const res = await cheatingDaddy.contextFolder.getSummary({ refresh: Boolean(force) });
            if (res?.success && res.data) {
                this._contextFolderSummary = res.data;
                if (force) {
                    this._contextFolderNotice = '';
                }
            } else if (res?.error) {
                this._contextFolderNotice = res.error;
            }
        } catch (err) {
            this._contextFolderNotice = err?.message || 'Failed to inspect context folder';
        } finally {
            this._loadingContextFolder = false;
            this.requestUpdate();
        }
    }

    async _chooseContextFolder() {
        if (!cheatingDaddy.contextFolder?.choose) return;
        try {
            const res = await cheatingDaddy.contextFolder.choose();
            if (res?.success && !res.canceled && res.data) {
                this._contextFolderEnabled = true;
                this._contextFolderSummary = res.data;
                this._contextFolderNotice = '';
                await cheatingDaddy.refreshPreferencesCache?.();
                this.requestUpdate();
            } else if (res?.error) {
                this._contextFolderNotice = res.error;
                this.requestUpdate();
            }
        } catch (err) {
            this._contextFolderNotice = err?.message || 'Failed to choose folder';
            this.requestUpdate();
        }
    }

    async _openContextFolder() {
        if (!cheatingDaddy.contextFolder?.open) return;
        try {
            const res = await cheatingDaddy.contextFolder.open();
            if (!res?.success && res?.error) {
                this._contextFolderNotice = res.error;
                this.requestUpdate();
            }
        } catch (err) {
            this._contextFolderNotice = err?.message || 'Failed to open folder';
            this.requestUpdate();
        }
    }

    async _addContextFiles() {
        if (!cheatingDaddy.contextFolder?.addFiles) return;
        try {
            const res = await cheatingDaddy.contextFolder.addFiles();
            if (res?.success && !res.canceled && res.data) {
                this._contextFolderSummary = res.data;
                const copiedCount = res.copied?.length || 0;
                const skippedCount = res.skipped?.length || 0;
                this._contextFolderNotice =
                    skippedCount > 0 ? `Added ${copiedCount} file(s), skipped ${skippedCount}` : `Added ${copiedCount} file(s)`;
                this.requestUpdate();
            } else if (res?.error) {
                this._contextFolderNotice = res.error;
                this.requestUpdate();
            }
        } catch (err) {
            this._contextFolderNotice = err?.message || 'Failed to add files';
            this.requestUpdate();
        }
    }

    async _resetDefaultContextFolder() {
        if (!cheatingDaddy.contextFolder?.resetDefault) return;
        try {
            const res = await cheatingDaddy.contextFolder.resetDefault();
            if (res?.success && res.data) {
                this._contextFolderSummary = res.data;
                this._contextFolderNotice = '';
                await cheatingDaddy.refreshPreferencesCache?.();
                this.requestUpdate();
            } else if (res?.error) {
                this._contextFolderNotice = res.error;
                this.requestUpdate();
            }
        } catch (err) {
            this._contextFolderNotice = err?.message || 'Failed to reset folder';
            this.requestUpdate();
        }
    }

    async _applyUkrainianWhisperPreset() {
        this._whisperModel = 'small-q5_1';
        this._selectedLanguage = 'uk-UA';
        await cheatingDaddy.storage.updatePreference('whisperModel', 'small-q5_1');
        if (typeof this.onLanguageChange === 'function') {
            await this.onLanguageChange('uk-UA');
        } else {
            await cheatingDaddy.storage.updatePreference('selectedLanguage', 'uk-UA');
        }
        await cheatingDaddy.refreshPreferencesCache?.();
        this.requestUpdate();
    }

    _getAgyFamilies() {
        return buildAgyModelFamilies(this._agyLiveModels);
    }

    async _refreshCliModels() {
        if (!cheatingDaddy.listCliModels) return;
        this._loadingCliModels = true;
        this.requestUpdate();
        try {
            const res = await cheatingDaddy.listCliModels({
                geminiPath: this._cliGeminiPath,
                useSubscriptionAuth: this._cliUseSubscriptionAuth,
            });
            if (res?.supported && Array.isArray(res.models) && res.models.length > 0) {
                this._agyLiveModels = res.models;
                const families = this._getAgyFamilies();
                if (resolveAgyModelSelection(this._cliGeminiModel, families).mode !== 'custom') {
                    this._useCustomGeminiModel = false;
                }
            }
        } catch (e) {
            console.error('Error loading CLI models:', e);
        } finally {
            this._loadingCliModels = false;
            this.requestUpdate();
        }
    }

    async _saveCliClaudeModel(val) {
        this._cliClaudeModel = val;
        await cheatingDaddy.storage.updatePreference('cliClaudeModel', val);
        this.requestUpdate();
    }

    async _saveCliClaudeEffort(level) {
        this._cliClaudeEffort = level;
        await cheatingDaddy.storage.updatePreference('cliClaudeEffort', level);
        this.requestUpdate();
    }

    async _selectCliClaudeModel(val) {
        if (val === 'custom') {
            this._useCustomClaudeModel = true;
            this.requestUpdate();
            return;
        }
        this._useCustomClaudeModel = false;
        await this._saveCliClaudeModel(val);
    }

    async _saveCliGeminiModel(val) {
        this._cliGeminiModel = val;
        await cheatingDaddy.storage.updatePreference('cliGeminiModel', val);
        this.requestUpdate();
    }

    async _selectAgyFamily(value) {
        if (value === 'custom') {
            this._useCustomGeminiModel = true;
            this.requestUpdate();
            return;
        }
        this._useCustomGeminiModel = false;
        if (value === 'auto') {
            await this._saveCliGeminiModel('auto');
            return;
        }

        const families = this._getAgyFamilies();
        const family = families.find(f => f.baseId === value);
        if (!family) {
            await this._saveCliGeminiModel(value);
            return;
        }
        if (family.fixedId) {
            await this._saveCliGeminiModel(family.fixedId);
            return;
        }

        const currentSelection = resolveAgyModelSelection(this._cliGeminiModel, families);
        const desiredTier = currentSelection.tier;
        const nextTierObj =
            (desiredTier && family.tiers.find(t => t.tier === desiredTier)) ||
            family.tiers.find(t => t.tier === 'low') ||
            family.tiers.find(t => t.tier === 'medium') ||
            family.tiers[0];
        if (nextTierObj) {
            await this._saveCliGeminiModel(nextTierObj.id);
        }
    }

    async _selectAgyTier(family, tier) {
        if (!family) return;
        const match = family.tiers.find(t => t.tier === tier);
        if (match) {
            this._useCustomGeminiModel = false;
            await this._saveCliGeminiModel(match.id);
        }
    }

    async _saveCliClaudePath(val) {
        this._cliClaudePath = val;
        this._cliError = '';
        await cheatingDaddy.storage.updatePreference('cliClaudePath', val);
        this.requestUpdate();
    }

    async _saveCliGeminiPath(val) {
        this._cliGeminiPath = val;
        this._cliError = '';
        await cheatingDaddy.storage.updatePreference('cliGeminiPath', val);
        this.requestUpdate();
    }

    _handleProfileChange(e) {
        this.onProfileChange(e.target.value);
    }

    _openLocalHelp() {
        this._showLocalHelp = true;
    }

    _closeLocalHelp() {
        this._showLocalHelp = false;
    }

    _openCliHelp() {
        this._showCliHelp = true;
    }

    _closeCliHelp() {
        this._showCliHelp = false;
    }

    _handleHelpDialogClick(e) {
        e.stopPropagation();
    }

    // ── Start ──

    _handleStart() {
        if (this.isInitializing || this.downloadProgress.active) return;

        if (this._mode === 'local') {
            if (!this._localLlmModel.trim()) {
                return;
            }
        }
        if (this._usesCli()) {
            this._cliError = '';
            if (this._cliStatus && !this._cliStatus.claude?.installed && !this._cliStatus.gemini?.installed) {
                this._cliError = 'Neither Claude CLI nor Gemini CLI was found. Install at least one CLI or specify a custom path.';
                this.requestUpdate();
                return;
            }
        }
        if (this._usesApi()) {
            const needsGemini = this._mode === 'byok' || this._mixedRoutes.voice === 'byok';
            if (!this._hasApiKey('gemini') && (needsGemini || !this._hasApiKey('groq'))) {
                this._keyError = true;
                this._startError = needsGemini ? 'Enter a Gemini API key first.' : 'Enter a Gemini or Groq API key first.';
                return;
            }
        }

        this.onStart();
    }

    triggerCliError(message = 'Could not start CLI session. Check CLI installation, custom path, or OAuth login status.') {
        this._cliError = message;
        this.requestUpdate();
    }

    triggerApiKeyError() {
        this._keyError = this._mode !== 'local';
        this.requestUpdate();
        setTimeout(() => {
            this._tokenError = false;
            this._keyError = false;
            this.requestUpdate();
        }, 2000);
    }

    // ── Main render ──

    render() {
        const helpIcon = html`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
            <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2">
                <path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0m9 5v.01" />
                <path d="M12 13.5a1.5 1.5 0 0 1 1-1.5a2.6 2.6 0 1 0-3-4" />
            </g>
        </svg>`;
        const closeIcon = html`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
            <path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18 6L6 18M6 6l12 12" />
        </svg>`;

        const mode = MODE_OPTIONS.find(option => option.value === this._mode) || MODE_OPTIONS[0];
        const hasCliHelp = this._mode === 'cli' || this._mode === 'mixed';

        return html`
            <div class="form-wrapper">
                <div class="title-row">
                    <div class="page-title">Cheating Daddy Krypton</div>
                    ${
                        hasCliHelp
                            ? html`<button class="help-btn" @click=${this._openCliHelp} aria-label="Open CLI setup help">${helpIcon}</button>`
                            : ''
                    }
                    ${
                        this._mode === 'local'
                            ? html`<button class="help-btn" @click=${this._openLocalHelp} aria-label="Open Local AI help">${helpIcon}</button>`
                            : ''
                    }
                </div>
                ${renderModeSwitch(this)}
                <div class="page-subtitle">${mode.description}</div>
                ${this._mode === 'mixed' ? renderMixedRoutes(this) : ''} ${renderSessionQuickSettings(this)} ${renderContextFolderCard(this)}
                ${this._mode === 'cli' ? renderCliMode(this) : ''} ${this._mode === 'byok' ? renderByokMode(this) : ''}
                ${this._mode === 'local' ? renderLocalMode(this) : ''} ${this._mode === 'mixed' ? renderMixedMode(this) : ''}
            </div>
            ${hasCliHelp && this._showCliHelp ? renderCliHelp(this, closeIcon) : ''}
            ${this._mode === 'local' && this._showLocalHelp ? renderLocalHelp(this, closeIcon) : ''}
        `;
    }
}

customElements.define('main-view', MainView);
