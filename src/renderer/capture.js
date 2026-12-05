// Capturing screen and audio, streaming it to the main process, and handling session shortcuts.
const { ipcRenderer } = require('electron');
const { storage, loadPreferencesCache, getPreferencesCache } = require('./storage');
const {
    QUICK_FOLLOWUP_ACTIONS,
    arrayBufferToBase64,
    buildManualScreenshotPrompt,
    buildQuickFollowupPrompt,
    buildClipboardImagePrompt,
    calculateAudioLevel,
    createPcmChunker,
    capturesSystemAudio,
    capturesMicrophone,
    displayConstraints,
    microphoneConstraints,
} = require('../utils/capture-utils');
const { getPlatformTraits } = require('../utils/platform');

let mediaStream = null;
let screenVideoStream = null;
let micMediaStream = null;
let isAudioPaused = false;
let lastLevelDispatchTs = 0;
let maxRecentLevel = 0;
// The running audio pipelines, each with a close() method
let systemAudioPipeline = null;
let micPipeline = null;
const SAMPLE_RATE = 24000;
const AUDIO_CHUNK_DURATION = 0.1; // seconds
const BUFFER_SIZE = 4096; // Increased buffer size for smoother audio

let hiddenVideo = null;
let offscreenCanvas = null;
let offscreenContext = null;
let currentImageQuality = 'medium'; // Store current image quality for manual screenshots
// Counts the stops, so that a start still waiting for the screen knows its session has ended
let stopCount = 0;

/** Shows the loudest sound of the last 100 ms in the level meter. */
function reportLevel(level) {
    maxRecentLevel = Math.max(maxRecentLevel, level);
    const now = Date.now();
    if (now - lastLevelDispatchTs >= 100) {
        lastLevelDispatchTs = now;
        const emitted = maxRecentLevel;
        maxRecentLevel = 0;
        window.dispatchEvent(new CustomEvent('audio-level', { detail: { level: emitted } }));
    }
}

// The main process measures the sound that the recorder program reads
ipcRenderer.on('system-audio:level', (event, level) => {
    if (!isAudioPaused) reportLevel(level);
});

// Listen for status updates
ipcRenderer.on('update-status', (event, status) => {
    console.log('Status update:', status);
    window.cheatingDaddy.setStatus(status);
});

async function startCapture(screenshotIntervalSeconds = 5, imageQuality = 'medium') {
    // Store the image quality for manual screenshots
    currentImageQuality = imageQuality;
    isAudioPaused = false;
    maxRecentLevel = 0;
    lastLevelDispatchTs = 0;
    ipcRenderer.invoke('audio:set-paused', false).catch(() => {});
    window.dispatchEvent(new CustomEvent('audio-pause-changed', { detail: { paused: false } }));
    const stopsAtStart = stopCount;

    // Refresh preferences cache
    await loadPreferencesCache();
    const audioMode = getPreferencesCache().audioMode || 'speaker_only';

    try {
        const systemAudio = capturesSystemAudio(audioMode);
        const fromRecorder = getPlatformTraits().systemAudioFromRecorder;
        // The screen stream carries the computer's sound only where Electron can capture it
        const screenStream = await requestScreen(displayConstraints(systemAudio && !fromRecorder ? SAMPLE_RATE : null), fromRecorder);
        // The system's question about the screen can stay open until after the user has left the session
        if (stopCount !== stopsAtStart) {
            screenStream?.getTracks().forEach(track => track.stop());
            return;
        }
        mediaStream = screenStream;
        if (!mediaStream) {
            window.cheatingDaddy.setStatus('No screen access, Analyze Screen is off');
        }

        if (systemAudio) {
            const pipeline = fromRecorder ? await startSystemRecorder() : startPcmPipeline(mediaStream, 'send-audio-content', 'System audio capture');
            // The session can end while the recorder is starting, and stopCapture had nothing to close yet
            if (stopCount !== stopsAtStart) {
                pipeline?.close();
                return;
            }
            systemAudioPipeline = pipeline;
        }

        if (capturesMicrophone(audioMode)) {
            await startMicrophone(stopsAtStart);
        }

        if (stopCount !== stopsAtStart) return;

        console.log('Capture started:', {
            audioMode,
            hasVideo: Boolean(mediaStream?.getVideoTracks().length),
            hasSystemAudio: systemAudioPipeline !== null,
            videoTrack: mediaStream?.getVideoTracks()[0]?.getSettings(),
        });
    } catch (err) {
        console.error('Error starting capture:', err);
        window.cheatingDaddy.setStatus('error');
    }
}

/** Where the sound does not come with the screen, a session goes on when access to the screen is refused. */
async function requestScreen(constraints, soundIsSeparate) {
    try {
        return await navigator.mediaDevices.getDisplayMedia(constraints);
    } catch (error) {
        if (!soundIsSeparate) throw error;
        console.warn('No screen access:', error);
        return null;
    }
}

/** Has the main process record the computer's sound. A failure is reported in the status line. */
async function startSystemRecorder() {
    await ipcRenderer.invoke('system-audio:start');
    return {
        close() {
            ipcRenderer.invoke('system-audio:stop').catch(() => {});
        },
    };
}

/** A session goes on without the microphone when it cannot be opened. */
async function startMicrophone(stopsAtStart) {
    try {
        const stream = await navigator.mediaDevices.getUserMedia(microphoneConstraints(SAMPLE_RATE));
        // Opened after the session had ended: release it at once
        if (stopCount !== stopsAtStart) {
            stream.getTracks().forEach(track => track.stop());
            return;
        }
        micMediaStream = stream;
        micPipeline = startPcmPipeline(micMediaStream, 'send-mic-audio-content', 'Microphone capture');
    } catch (error) {
        console.warn('Failed to get microphone access:', error);
    }
}

/** Sends the sound of a stream to the main process in chunks. Returns null when the stream has no sound. */
function startPcmPipeline(stream, ipcChannel, label) {
    if (!stream || stream.getAudioTracks().length === 0) {
        console.warn(`[Audio] ${label} skipped: stream has no audio track`);
        return null;
    }

    const ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
    const actualSampleRate = ctx.sampleRate || SAMPLE_RATE;
    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(BUFFER_SIZE, 1, 1);
    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;

    const samplesPerChunk = Math.max(1, Math.round(actualSampleRate * AUDIO_CHUNK_DURATION));
    const chunker = createPcmChunker(samplesPerChunk);
    const mimeType = `audio/pcm;rate=${actualSampleRate}`;

    console.log(`[Audio] ${label} initialized (requested ${SAMPLE_RATE} Hz, actual ${actualSampleRate} Hz, chunk ${samplesPerChunk} samples)`);

    processor.onaudioprocess = e => {
        const channelData = e.inputBuffer.getChannelData(0);
        if (isAudioPaused) {
            chunker.reset();
            maxRecentLevel = 0;
            const now = Date.now();
            if (now - lastLevelDispatchTs >= 120) {
                lastLevelDispatchTs = now;
                window.dispatchEvent(new CustomEvent('audio-level', { detail: { level: 0 } }));
            }
            return;
        }

        reportLevel(calculateAudioLevel(channelData));

        // Chunks come out in strict FIFO order, one IPC message per chunk
        for (const pcmData16 of chunker.push(channelData)) {
            const base64Data = arrayBufferToBase64(pcmData16.buffer);

            ipcRenderer
                .invoke(ipcChannel, {
                    data: base64Data,
                    mimeType,
                    sampleRate: actualSampleRate,
                })
                .catch(err => console.error(`[Audio] ${label} IPC error:`, err));
        }
    };

    // Route through a muted GainNode so ScriptProcessor stays active without playing audio back
    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(ctx.destination);

    return {
        close() {
            source.disconnect();
            processor.disconnect();
            silentGain.disconnect();
            ctx.close().catch(() => {});
        },
    };
}

/** The hidden video element that plays the captured screen, from which screenshots are drawn. */
async function prepareScreenVideo(stream) {
    if (hiddenVideo) return;

    hiddenVideo = document.createElement('video');
    hiddenVideo.srcObject = stream;
    hiddenVideo.muted = true;
    hiddenVideo.playsInline = true;
    await hiddenVideo.play();

    await new Promise(resolve => {
        if (hiddenVideo.readyState >= 2) return resolve();
        hiddenVideo.onloadedmetadata = () => resolve();
    });

    offscreenCanvas = document.createElement('canvas');
    offscreenContext = offscreenCanvas.getContext('2d');
}

function releaseScreenVideo() {
    if (hiddenVideo) {
        hiddenVideo.pause();
        hiddenVideo.srcObject = null;
        hiddenVideo = null;
    }
    offscreenCanvas = null;
    offscreenContext = null;
}

async function captureManualScreenshot(imageQuality = null) {
    console.log('Manual screenshot triggered');
    const quality = imageQuality || currentImageQuality;
    const activeVideoStream = screenVideoStream || mediaStream;

    if (!activeVideoStream) {
        console.error('No media stream available');
        window.cheatingDaddy.addNewResponse('Error: No screen access. Start the session again and allow screen sharing.');
        return;
    }

    await prepareScreenVideo(activeVideoStream);

    // Check if video is ready
    if (hiddenVideo.readyState < 2) {
        console.warn('Video not ready yet, skipping screenshot');
        return;
    }

    // Downscale to max 1280px wide for faster transfer — vision models don't need 4K
    const MAX_WIDTH = 1280;
    const srcW = hiddenVideo.videoWidth;
    const srcH = hiddenVideo.videoHeight;
    let destW = srcW;
    let destH = srcH;
    if (srcW > MAX_WIDTH) {
        destW = MAX_WIDTH;
        destH = Math.round(srcH * (MAX_WIDTH / srcW));
    }
    offscreenCanvas.width = destW;
    offscreenCanvas.height = destH;
    offscreenContext.drawImage(hiddenVideo, 0, 0, destW, destH);

    let qualityValue;
    switch (quality) {
        case 'high':
            qualityValue = 0.85;
            break;
        case 'medium':
            qualityValue = 0.6;
            break;
        case 'low':
            qualityValue = 0.4;
            break;
        default:
            qualityValue = 0.6;
    }

    offscreenCanvas.toBlob(
        async blob => {
            if (!blob) {
                console.error('Failed to create blob from canvas');
                return;
            }

            const reader = new FileReader();
            reader.onloadend = async () => {
                const base64data = reader.result.split(',')[1];

                if (!base64data || base64data.length < 100) {
                    console.error('Invalid base64 data generated');
                    return;
                }

                console.log(`Sending image: ${destW}x${destH}, ~${Math.round(base64data.length / 1024)}KB`);

                const manualPrompt = buildManualScreenshotPrompt(getPreferencesCache()?.responseLanguage || 'auto');

                // Send image with prompt to HTTP API (response streams via IPC events)
                const result = await ipcRenderer.invoke('send-image-content', {
                    data: base64data,
                    prompt: manualPrompt,
                });

                if (result.success) {
                    console.log(`Image response completed from ${result.model}`);
                    // Response already displayed via streaming events (new-response/update-response)
                } else {
                    console.error('Failed to get image response:', result.error);
                    window.cheatingDaddy.addNewResponse(`Error: ${result.error}`);
                }
            };
            reader.readAsDataURL(blob);
        },
        'image/jpeg',
        qualityValue
    );
}

// Expose functions to global scope for external access
window.captureManualScreenshot = captureManualScreenshot;

function stopCapture() {
    stopCount += 1;
    systemAudioPipeline?.close();
    systemAudioPipeline = null;
    micPipeline?.close();
    micPipeline = null;

    if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
        mediaStream = null;
    }

    if (screenVideoStream) {
        screenVideoStream.getTracks().forEach(track => track.stop());
        screenVideoStream = null;
    }

    isAudioPaused = false;
    maxRecentLevel = 0;
    lastLevelDispatchTs = 0;
    ipcRenderer.invoke('audio:set-paused', false).catch(() => {});
    window.dispatchEvent(new CustomEvent('audio-pause-changed', { detail: { paused: false } }));
    window.dispatchEvent(new CustomEvent('audio-level', { detail: { level: 0 } }));

    if (micMediaStream) {
        micMediaStream.getTracks().forEach(track => track.stop());
        micMediaStream = null;
    }

    releaseScreenVideo();
}

// Send text message to Gemini
async function sendTextMessage(text) {
    if (!text || text.trim().length === 0) {
        console.warn('Cannot send empty text message');
        return { success: false, error: 'Empty message' };
    }

    try {
        const result = await ipcRenderer.invoke('send-text-message', text);
        if (result.success) {
            console.log('Text message sent successfully');
        } else {
            console.error('Failed to send text message:', result.error);
        }
        return result;
    } catch (error) {
        console.error('Error sending text message:', error);
        return { success: false, error: error.message };
    }
}

async function sendImageMessage(base64Data, userQuestion = '') {
    if (!base64Data || typeof base64Data !== 'string' || base64Data.length < 100) {
        return { success: false, error: 'Invalid image data' };
    }

    try {
        const prompt = buildClipboardImagePrompt(userQuestion, getPreferencesCache()?.responseLanguage || 'auto');
        const result = await ipcRenderer.invoke('send-image-content', {
            data: base64Data,
            prompt,
        });
        if (!result?.success) {
            const msg = result?.error || 'Failed to analyze image';
            window.cheatingDaddy.addNewResponse(`Error: ${msg}`);
        }
        return result;
    } catch (error) {
        console.error('Error sending image message:', error);
        window.cheatingDaddy.addNewResponse(`Error: ${error.message}`);
        return { success: false, error: error.message };
    }
}

function setAudioPaused(paused) {
    isAudioPaused = Boolean(paused);
    maxRecentLevel = 0;
    ipcRenderer.invoke('audio:set-paused', isAudioPaused).catch(() => {});
    window.dispatchEvent(new CustomEvent('audio-pause-changed', { detail: { paused: isAudioPaused } }));
    if (isAudioPaused) {
        window.dispatchEvent(new CustomEvent('audio-level', { detail: { level: 0 } }));
    }
    return isAudioPaused;
}

function toggleAudioPaused() {
    return setAudioPaused(!isAudioPaused);
}

function getAudioPaused() {
    return isAudioPaused;
}

async function listDisplays() {
    try {
        const result = await ipcRenderer.invoke('screen:list-displays');
        return result?.success && Array.isArray(result.data) ? result.data : [];
    } catch {
        return [];
    }
}

async function switchDisplay(displayId) {
    const cleanId = String(displayId || '').trim();
    await storage.updatePreference('selectedDisplayId', cleanId);
    await loadPreferencesCache();

    if (!mediaStream) {
        return { success: true };
    }

    try {
        const nextVideo = await navigator.mediaDevices.getDisplayMedia(displayConstraints());
        if (screenVideoStream) {
            screenVideoStream.getTracks().forEach(track => track.stop());
        }
        screenVideoStream = nextVideo;
        releaseScreenVideo();
        return { success: true };
    } catch (error) {
        console.error('Error switching display:', error);
        return { success: false, error: error.message };
    }
}

// Listen for conversation data from main process and save to storage
ipcRenderer.on('save-conversation-turn', async (event, data) => {
    try {
        await storage.saveSession(data.sessionId, { conversationHistory: data.fullHistory });
        console.log('Conversation session saved:', data.sessionId);
    } catch (error) {
        console.error('Error saving conversation session:', error);
    }
});

// Listen for session context (profile info) when session starts
ipcRenderer.on('save-session-context', async (event, data) => {
    try {
        await storage.saveSession(data.sessionId, {
            profile: data.profile,
            customPrompt: data.customPrompt,
        });
        console.log('Session context saved:', data.sessionId, 'profile:', data.profile);
    } catch (error) {
        console.error('Error saving session context:', error);
    }
});

// Listen for screen analysis responses (from ctrl+enter)
ipcRenderer.on('save-screen-analysis', async (event, data) => {
    try {
        await storage.saveSession(data.sessionId, {
            screenAnalysisHistory: data.fullHistory,
            profile: data.profile,
            customPrompt: data.customPrompt,
        });
        console.log('Screen analysis saved:', data.sessionId);
    } catch (error) {
        console.error('Error saving screen analysis:', error);
    }
});

// Handle shortcuts based on current view
function handleShortcut(shortcutKey) {
    const currentView = window.cheatingDaddy.getCurrentView();

    if (shortcutKey === 'ctrl+enter') {
        const root = window.cheatingDaddy.element()?.shadowRoot;
        if (currentView === 'teleprompter') {
            root?.querySelector('teleprompter-view')?.start();
        } else if (currentView === 'teleprompter-live') {
            root?.querySelector('teleprompter-player')?.toggle();
        } else if (currentView === 'main') {
            const app = window.cheatingDaddy.element();
            const mainView = app.shadowRoot?.querySelector('main-view');
            // Through Home, so that the shortcut is checked like the Start button
            if (mainView) {
                mainView._handleStart();
            } else {
                app.handleStart();
            }
        } else {
            const assistantView = window.cheatingDaddy.element()?.shadowRoot?.querySelector('assistant-view');
            if (assistantView && typeof assistantView.handleScreenAnswer === 'function') {
                assistantView.handleScreenAnswer();
            } else {
                captureManualScreenshot();
            }
        }
    }
}

module.exports = {
    startCapture,
    stopCapture,
    sendTextMessage,
    sendImageMessage,
    setAudioPaused,
    toggleAudioPaused,
    getAudioPaused,
    listDisplays,
    switchDisplay,
    handleShortcut,
    captureManualScreenshot,
    QUICK_FOLLOWUP_ACTIONS,
    buildQuickFollowupPrompt,
};
