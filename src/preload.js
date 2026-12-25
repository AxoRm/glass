// src/preload.js
const { contextBridge, ipcRenderer } = require('electron');

ipcRenderer.on('window:hidden', () => window.dispatchEvent(new Event('glass-window-hidden')));
ipcRenderer.on('window:shown', () => window.dispatchEvent(new Event('glass-window-shown')));
ipcRenderer.on('settings:open-controls', () => window.dispatchEvent(new Event('glass-open-controls')));

if (window.location?.protocol === 'file:') {
  let latest;
  const applyDisplay = display => {
    latest = display;
    const root = document.documentElement;
    if (!root) return;
    root.dataset.theme = display.theme;
    for (const [name, value] of Object.entries(display.paint)) {
      root.style.setProperty('--custom-' + name, value || '');
    }
    for (const [layer, amount] of Object.entries(display.transparency)) {
      root.style.setProperty('--' + layer + '-strength', (100 - amount) + '%');
    }
  };
  ipcRenderer.on('display:changed', (_, display) => applyDisplay(display));
  ipcRenderer.on('display:reset', () => window.dispatchEvent(new Event('glass-display-reset')));
  ipcRenderer.invoke('display:get').then(display => applyDisplay(latest ?? display));
  window.addEventListener('DOMContentLoaded', () => { if (latest) applyDisplay(latest); }, { once: true });
}

const pointerListeners = new Set();
let pointerState;
if (process.platform === 'win32') {
  let enabled = false;
  let revision = 0;
  let point;
  let frame;
  let retry;
  let retries = 0;
  let busy = false;
  let grip;

  function setDragRegion() {
    const root = document.documentElement;
    if (!root) return;
    if (enabled) root.style.setProperty('--glass-drag-region', 'no-drag');
    else root.style.removeProperty('--glass-drag-region');
  }

  function startDrag(event) {
    if (!enabled || !event.isTrusted || event.pointerType !== 'mouse' || event.button !== 0 || grip) return;
    const element = event.composedPath()[0];
    if (!(element instanceof Element) || getComputedStyle(element).getPropertyValue('--glass-grip').trim() !== '1') return;
    element.setPointerCapture(event.pointerId);
    grip = { element, id: event.pointerId, clientX: event.clientX, clientY: event.clientY };
    event.preventDefault();
    ipcRenderer.send('pointer:drag', 'start', event.screenX, event.screenY);
  }

  function endDrag(event) {
    if (!grip || (event?.pointerId != null && event.pointerId !== grip.id)) return;
    const { element, id } = grip;
    grip = null;
    if (element.hasPointerCapture(id)) element.releasePointerCapture(id);
    if (event?.isTrusted && event.type === 'pointerup') {
      ipcRenderer.send('pointer:drag', 'end', event.screenX, event.screenY);
    } else {
      ipcRenderer.send('pointer:drag', 'end');
    }
  }

  function cancelLookup() {
    revision++;
    point = null;
    clearTimeout(retry);
    cancelAnimationFrame(frame);
    frame = null;
  }

  function resetPointer() {
    cancelLookup();
    document.documentElement?.style.removeProperty('--glass-pointer');
  }

  function schedulePointer() {
    if (point && !frame && !busy) frame = requestAnimationFrame(updatePointer);
  }

  async function updatePointer() {
    frame = null;
    const target = point;
    const before = revision;
    if (!target || !enabled) return;
    busy = true;
    const started = performance.now();
    try {
      const cursor = await ipcRenderer.invoke('pointer:lookup', target.x, target.y);
      if (before === revision && (point === target || performance.now() - started < 50)) {
        document.documentElement.style.setProperty('--glass-pointer', cursor);
        if (point === target && retries < 2) retry = setTimeout(schedulePointer, ++retries * 150);
      }
    } catch {
      if (before === revision) resetPointer();
    } finally {
      busy = false;
      if (point !== target) schedulePointer();
    }
  }

  function moved(event) {
    if (!enabled || !event.isTrusted || event.pointerType !== 'mouse') return;
    if (grip && event.pointerId === grip.id && event.type === 'pointermove') {
      if (event.buttons & 1) ipcRenderer.send('pointer:drag', 'move', event.screenX, event.screenY);
      else endDrag(event);
    }
    const { clientX, clientY } = grip || event;
    const width = window.visualViewport?.width || innerWidth;
    const height = window.visualViewport?.height || innerHeight;
    if (clientX < -1 || clientY < -1 || clientX >= width + 1 || clientY >= height + 1) {
      cancelLookup();
      return;
    }
    const entering = !point;
    const x = Math.max(0, Math.round(clientX * window.devicePixelRatio));
    const y = Math.max(0, Math.round(clientY * window.devicePixelRatio));
    if (!grip && point?.x === x && point.y === y && event.type !== 'pointerup') return;
    point = { x, y };
    clearTimeout(retry);
    retries = 0;
    if (entering && !busy) updatePointer();
    else schedulePointer();
  }

  const configure = state => {
    pointerState = state;
    enabled = state.enabled;
    endDrag();
    setDragRegion();
    resetPointer();
    for (const listener of pointerListeners) listener(state);
  };
  window.addEventListener('DOMContentLoaded', setDragRegion, { once: true });
  window.addEventListener('pointerdown', startDrag, true);
  window.addEventListener('pointerup', endDrag, true);
  window.addEventListener('pointercancel', endDrag, true);
  window.addEventListener('lostpointercapture', endDrag, true);
  window.addEventListener('blur', endDrag);
  window.addEventListener('glass-window-hidden', endDrag);
  window.addEventListener('pointermove', moved, true);
  window.addEventListener('pointerover', moved, true);
  window.addEventListener('pointerup', moved, true);
  window.addEventListener('pointerout', e => { if (!grip && !e.relatedTarget) cancelLookup(); }, true);
  window.addEventListener('glass-window-hidden', resetPointer);
  ipcRenderer.on('pointer:match', (_, value) => configure(value));
  ipcRenderer.invoke('settings:get-pointer-match').then(state => {
    if (!pointerState) configure(state);
  }).catch(() => {});
}

contextBridge.exposeInMainWorld('api', {
  // Platform information for renderer processes
  platform: {
    isLinux: process.platform === 'linux',
    isMacOS: process.platform === 'darwin',
    isWindows: process.platform === 'win32',
    platform: process.platform
  },
  
  // Common utilities used across multiple components
  common: {
    // User & Auth
    getCurrentUser: () => ipcRenderer.invoke('get-current-user'),
    startFirebaseAuth: () => ipcRenderer.invoke('start-firebase-auth'),
    firebaseLogout: () => ipcRenderer.invoke('firebase-logout'),
    
    // App Control
      quitApplication: () => ipcRenderer.invoke('quit-application'),
      openExternal: (url) => ipcRenderer.invoke('open-external', url),

    // User state listener (used by multiple components)
      onUserStateChanged: (callback) => ipcRenderer.on('user-state-changed', callback),
      removeOnUserStateChanged: (callback) => ipcRenderer.removeListener('user-state-changed', callback),
  },

  // UI Component specific namespaces
  // src/ui/app/ApiKeyHeader.js
  apiKeyHeader: {
    // Model & Provider Management
    getProviderConfig: () => ipcRenderer.invoke('model:get-provider-config'),
    // LocalAI 통합 API
    getLocalAIStatus: (service) => ipcRenderer.invoke('localai:get-status', service),
    installLocalAI: (service, options) => ipcRenderer.invoke('localai:install', { service, options }),
    startLocalAIService: (service) => ipcRenderer.invoke('localai:start-service', service),
    stopLocalAIService: (service) => ipcRenderer.invoke('localai:stop-service', service),
    installLocalAIModel: (service, modelId, options) => ipcRenderer.invoke('localai:install-model', { service, modelId, options }),
    getInstalledModels: (service) => ipcRenderer.invoke('localai:get-installed-models', service),
    
    // Legacy support (호환성 위해 유지)
    getOllamaStatus: () => ipcRenderer.invoke('localai:get-status', 'ollama'),
    getModelSuggestions: () => ipcRenderer.invoke('ollama:get-model-suggestions'),
    ensureOllamaReady: () => ipcRenderer.invoke('ollama:ensure-ready'),
    installOllama: () => ipcRenderer.invoke('localai:install', { service: 'ollama' }),
    startOllamaService: () => ipcRenderer.invoke('localai:start-service', 'ollama'),
    pullOllamaModel: (modelName) => ipcRenderer.invoke('ollama:pull-model', modelName),
    downloadWhisperModel: (modelId) => ipcRenderer.invoke('whisper:download-model', modelId),
    validateKey: (data) => ipcRenderer.invoke('model:validate-key', data),
    setSelectedModel: (data) => ipcRenderer.invoke('model:set-selected-model', data),
    areProvidersConfigured: () => ipcRenderer.invoke('model:are-providers-configured'),
    
    // Listeners
    // LocalAI 통합 이벤트 리스너
    onLocalAIProgress: (callback) => ipcRenderer.on('localai:install-progress', callback),
    removeOnLocalAIProgress: (callback) => ipcRenderer.removeListener('localai:install-progress', callback),
    onLocalAIComplete: (callback) => ipcRenderer.on('localai:installation-complete', callback),
    removeOnLocalAIComplete: (callback) => ipcRenderer.removeListener('localai:installation-complete', callback),
    onLocalAIError: (callback) => ipcRenderer.on('localai:error-notification', callback),
    removeOnLocalAIError: (callback) => ipcRenderer.removeListener('localai:error-notification', callback),
    onLocalAIModelReady: (callback) => ipcRenderer.on('localai:model-ready', callback),
    removeOnLocalAIModelReady: (callback) => ipcRenderer.removeListener('localai:model-ready', callback),
    

    // Remove all listeners (for cleanup)
    removeAllListeners: () => {
      // LocalAI 통합 이벤트
      ipcRenderer.removeAllListeners('localai:install-progress');
      ipcRenderer.removeAllListeners('localai:installation-complete');
      ipcRenderer.removeAllListeners('localai:error-notification');
      ipcRenderer.removeAllListeners('localai:model-ready');
      ipcRenderer.removeAllListeners('localai:service-status-changed');
    }
  },

  // src/ui/app/HeaderController.js
  headerController: {
    // State Management
    sendHeaderStateChanged: (state) => ipcRenderer.send('header-state-changed', state),
    hasCompletedModelSetup: () => ipcRenderer.invoke('settings:has-completed-model-setup'),
    completeModelSetup: () => ipcRenderer.invoke('settings:complete-model-setup'),
    reInitializeModelState: () => ipcRenderer.invoke('model:re-initialize-state'),
    
    // Window Management
    resizeHeaderWindow: (dimensions) => ipcRenderer.invoke('resize-header-window', dimensions),
    
    // Permissions
    checkSystemPermissions: () => ipcRenderer.invoke('check-system-permissions'),
    checkPermissionsCompleted: () => ipcRenderer.invoke('check-permissions-completed'),
    
    // Listeners
    onUserStateChanged: (callback) => ipcRenderer.on('user-state-changed', callback),
    removeOnUserStateChanged: (callback) => ipcRenderer.removeListener('user-state-changed', callback),
    onAuthFailed: (callback) => ipcRenderer.on('auth-failed', callback),
    removeOnAuthFailed: (callback) => ipcRenderer.removeListener('auth-failed', callback),
    onForceShowHeader: (callback) => ipcRenderer.on('header:force-show', callback),
    removeOnForceShowHeader: (callback) => ipcRenderer.removeListener('header:force-show', callback),
  },

  // src/ui/app/MainHeader.js
  mainHeader: {
    onSettingsVisibility: callback => ipcRenderer.on('settings-visibility', callback),
    removeOnSettingsVisibility: callback => ipcRenderer.removeListener('settings-visibility', callback),
    // Window Management
    sendHeaderAnimationFinished: (state) => ipcRenderer.send('header-animation-finished', state),

    // Settings Window Management
    showSettingsWindow: () => ipcRenderer.send('show-settings-window'),
    hideSettingsWindow: () => ipcRenderer.send('hide-settings-window'),
    
    // Generic invoke (for dynamic channel names)
    // invoke: (channel, ...args) => ipcRenderer.invoke(channel, ...args),
    sendListenButtonClick: (listenButtonText) => ipcRenderer.invoke('listen:changeSession', listenButtonText),
    sendAskButtonClick: () => ipcRenderer.invoke('ask:toggleAskButton'),
    sendToggleAllWindowsVisibility: () => ipcRenderer.invoke('shortcut:toggleAllWindowsVisibility'),
    
    // Listeners
    onListenChangeSessionResult: (callback) => ipcRenderer.on('listen:changeSessionResult', callback),
    removeOnListenChangeSessionResult: (callback) => ipcRenderer.removeListener('listen:changeSessionResult', callback),
    onShortcutsUpdated: (callback) => ipcRenderer.on('shortcuts-updated', callback),
    removeOnShortcutsUpdated: (callback) => ipcRenderer.removeListener('shortcuts-updated', callback)
  },

  // src/ui/app/PermissionHeader.js
  permissionHeader: {
    // Permission Management
    checkSystemPermissions: () => ipcRenderer.invoke('check-system-permissions'),
    requestMicrophonePermission: () => ipcRenderer.invoke('request-microphone-permission'),
    openSystemPreferences: (preference) => ipcRenderer.invoke('open-system-preferences', preference),
    markKeychainCompleted: () => ipcRenderer.invoke('mark-keychain-completed'),
    checkKeychainCompleted: (uid) => ipcRenderer.invoke('check-keychain-completed', uid),
    initializeEncryptionKey: () => ipcRenderer.invoke('initialize-encryption-key') // New for keychain
  },

  // src/ui/app/PickleGlassApp.js
  pickleGlassApp: {
    onPanelLifecycle: (check, restore) => {
      const request = async (_, id) => {
        try { ipcRenderer.send('panel:idle-state', id, await check()); }
        catch { ipcRenderer.send('panel:idle-state', id, { canRelease: false }); }
      };
      const resume = (_, state) => restore(state);
      ipcRenderer.on('panel:check-idle', request);
      ipcRenderer.on('panel:restore', resume);
      return () => {
        ipcRenderer.removeListener('panel:check-idle', request);
        ipcRenderer.removeListener('panel:restore', resume);
      };
    },
  },

  clickThrough: {
    get: () => ipcRenderer.invoke('settings:getClickThrough'),
    set: enabled => ipcRenderer.invoke('settings:setClickThrough', enabled),
    subscribe: callback => {
      let pending = true;
      const listener = (_, state) => {
        pending = false;
        callback(state);
      };
      ipcRenderer.on('click-through-changed', listener);
      ipcRenderer.invoke('settings:getClickThrough').then(state => {
        if (pending) callback(state);
      });
      return () => {
        pending = false;
        ipcRenderer.removeListener('click-through-changed', listener);
      };
    },
  },

  // src/ui/ask/AskView.js
  askView: {
    // Window Management
    closeAskWindow: () => ipcRenderer.invoke('ask:closeAskWindow'),
    adjustWindowHeight: (winName, height) => ipcRenderer.invoke('adjust-window-height', { winName, height }),
    
    // Message Handling
    sendMessage: (text, screen) => ipcRenderer.invoke('ask:sendQuestionFromAsk', text, screen),
    search: enabled => ipcRenderer.invoke('ask:search', enabled),
    onModel: fn => ipcRenderer.on('model-state:updated', fn),
    offModel: fn => ipcRenderer.removeListener('model-state:updated', fn),
    resetContext: () => ipcRenderer.invoke('ask:resetContext'),

    // Listeners
    onAskStateUpdate: (callback) => ipcRenderer.on('ask:stateUpdate', callback),
    removeOnAskStateUpdate: (callback) => ipcRenderer.removeListener('ask:stateUpdate', callback),
    onAskContextReset: (callback) => ipcRenderer.on('ask:contextReset', callback),
    removeOnAskContextReset: (callback) => ipcRenderer.removeListener('ask:contextReset', callback),

    onAskStreamError: (callback) => ipcRenderer.on('ask-response-stream-error', callback),
    removeOnAskStreamError: (callback) => ipcRenderer.removeListener('ask-response-stream-error', callback),

    // Listeners
    onShowTextInput: (callback) => ipcRenderer.on('ask:showTextInput', callback),
    removeOnShowTextInput: (callback) => ipcRenderer.removeListener('ask:showTextInput', callback),
    
    onScrollResponseUp: (callback) => ipcRenderer.on('scroll-response-up', callback),
    removeOnScrollResponseUp: (callback) => ipcRenderer.removeListener('scroll-response-up', callback),
    onScrollResponseDown: (callback) => ipcRenderer.on('scroll-response-down', callback),
    removeOnScrollResponseDown: (callback) => ipcRenderer.removeListener('scroll-response-down', callback)
  },

  // src/ui/listen/ListenView.js
  listenView: {
    options: () => ipcRenderer.invoke('listen:options'),
    start: options => ipcRenderer.invoke('listen:start', options),
    stop: () => ipcRenderer.invoke('listen:stop'),
    screen: (action, id, questionId) => ipcRenderer.invoke('listen:screen', action, id, questionId),
    toggleInput: channel => ipcRenderer.invoke('listen:mute', channel),
    setNoiseFilter: value => ipcRenderer.invoke('listen:noiseFilter', value),
    setSearch: enabled => ipcRenderer.invoke('listen:search', enabled),
    close: () => ipcRenderer.invoke('listen:changeSession', 'Done'),
    subscribe: callback => {
      const channels = ['listen:state', 'listen:answer', 'listen:notice', 'listen:screen', 'listen:guide', 'listen:working', 'listen:muted', 'shortcuts-updated'];
      const subscriptions = channels.map(channel => {
        const listener = (_, data) => callback(channel, data);
        ipcRenderer.on(channel, listener);
        return () => ipcRenderer.removeListener(channel, listener);
      });
      return () => subscriptions.forEach(unsubscribe => unsubscribe());
    }
  },

  // src/ui/listen/stt/SttView.js
  sttView: {
    // Listeners
    onSttUpdate: (callback) => ipcRenderer.on('stt-update', callback),
    removeOnSttUpdate: (callback) => ipcRenderer.removeListener('stt-update', callback)
  },

  // src/ui/listen/summary/SummaryView.js
  summaryView: {
    // Message Handling
    sendQuestionFromSummary: (text) => ipcRenderer.invoke('ask:sendQuestionFromSummary', text),
    
    // Listeners
    onSummaryUpdate: (callback) => ipcRenderer.on('summary-update', callback),
    removeOnSummaryUpdate: (callback) => ipcRenderer.removeListener('summary-update', callback),
    removeAllSummaryUpdateListeners: () => ipcRenderer.removeAllListeners('summary-update')
  },

  // src/ui/settings/SettingsView.js
  settingsView: {
    getDisplay: () => ipcRenderer.invoke('display:get'),
    setDisplay: (key, value) => ipcRenderer.invoke('display:set', key, value),
    previewTransparency: value => ipcRenderer.send('display:preview', value),
    previewColors: value => ipcRenderer.send('display:preview', value, 'colors'),
    getPointerMatch: () => ipcRenderer.invoke('settings:get-pointer-match'),
    setPointerMatch: enabled => ipcRenderer.invoke('settings:set-pointer-match', enabled),
    onPointerMatch: callback => {
      pointerListeners.add(callback);
      if (pointerState) callback(pointerState);
      return () => { pointerListeners.delete(callback); };
    },
    refreshModels: () => ipcRenderer.invoke('model:refresh'),
    // User & Auth
    getCurrentUser: () => ipcRenderer.invoke('get-current-user'),
    openPersonalizePage: () => ipcRenderer.invoke('open-personalize-page'),
    firebaseLogout: () => ipcRenderer.invoke('firebase-logout'),
    startFirebaseAuth: () => ipcRenderer.invoke('start-firebase-auth'),

    // Model & Provider Management
    getModelSettings: () => ipcRenderer.invoke('settings:get-model-settings'),
    scanDevice: () => ipcRenderer.invoke('device:scan'),
    configureDevice: change => ipcRenderer.invoke('device:configure', change),
    downloadDevice: id => ipcRenderer.invoke('device:download', id),
    getProviderConfig: () => ipcRenderer.invoke('model:get-provider-config'),
    getAvailableModels: (type) => ipcRenderer.invoke('model:get-available-models', type),
    getSelectedModels: () => ipcRenderer.invoke('model:get-selected-models'),
    validateKey: (data) => ipcRenderer.invoke('model:validate-key', data),
    saveApiKey: (key) => ipcRenderer.invoke('model:save-api-key', key),
    removeApiKey: (provider) => ipcRenderer.invoke('model:remove-api-key', provider),
    setSelectedModel: (data) => ipcRenderer.invoke('model:set-selected-model', data),
    
    // Ollama Management
    getOllamaStatus: () => ipcRenderer.invoke('ollama:get-status'),
    ensureOllamaReady: () => ipcRenderer.invoke('ollama:ensure-ready'),
    shutdownOllama: (graceful) => ipcRenderer.invoke('ollama:shutdown', graceful),
    
    // Whisper Management
    getWhisperInstalledModels: () => ipcRenderer.invoke('whisper:get-installed-models'),
    downloadWhisperModel: (modelId) => ipcRenderer.invoke('whisper:download-model', modelId),
    
    // Settings Management
    getPresets: () => ipcRenderer.invoke('settings:getPresets'),
    getSelectedPresetId: () => ipcRenderer.invoke('settings:get-selected-preset-id'),
    setSelectedPresetId: (presetId) => ipcRenderer.invoke('settings:set-selected-preset-id', presetId),
    getAutoUpdate: () => ipcRenderer.invoke('settings:get-auto-update'),
    setAutoUpdate: (isEnabled) => ipcRenderer.invoke('settings:set-auto-update', isEnabled),
    getReasoningEffort: () => ipcRenderer.invoke('settings:get-reasoning-effort'),
    setReasoningEffort: (value) => ipcRenderer.invoke('settings:set-reasoning-effort', value),
    getAiProxyUrl: () => ipcRenderer.invoke('settings:get-ai-proxy-url'),
    setAiProxyUrl: (value) => ipcRenderer.invoke('settings:set-ai-proxy-url', value),
    getTraySettings: () => ipcRenderer.invoke('settings:get-tray'),
    setTrayVisible: visible => ipcRenderer.invoke('settings:set-tray-visible', visible),
    setTrayName: name => ipcRenderer.invoke('settings:set-tray-name', name),
    chooseTrayIcon: () => ipcRenderer.invoke('settings:choose-tray-icon'),
    resetTray: () => ipcRenderer.invoke('settings:reset-tray'),
    getSystemTrayIcons: () => ipcRenderer.invoke('settings:get-system-tray-icons'),
    setSystemTrayIcon: id => ipcRenderer.invoke('settings:set-system-tray-icon', id),
    applyWindowsAppearance: () => ipcRenderer.invoke('settings:apply-windows-appearance'),
    getProcessSettings: () => ipcRenderer.invoke('settings:get-processes'),
    setResourceMode: value => ipcRenderer.invoke('settings:set-resource-mode', value),
    getContentProtectionStatus: () => ipcRenderer.invoke('get-content-protection-status'),
    toggleContentProtection: () => ipcRenderer.invoke('toggle-content-protection'),
    getCurrentShortcuts: () => ipcRenderer.invoke('settings:getCurrentShortcuts'),
    openShortcutSettingsWindow: () => ipcRenderer.invoke('shortcut:openShortcutSettingsWindow'),
    
    // Window Management
    moveWindowStep: (direction) => ipcRenderer.invoke('move-window-step', direction),
    hideSettingsWindow: () => ipcRenderer.send('hide-settings-window'),
    
    // App Control
    quitApplication: () => ipcRenderer.invoke('quit-application'),
    
    // Progress Tracking
    pullOllamaModel: (modelName) => ipcRenderer.invoke('ollama:pull-model', modelName),
    
    // Listeners
    onUserStateChanged: (callback) => ipcRenderer.on('user-state-changed', callback),
    removeOnUserStateChanged: (callback) => ipcRenderer.removeListener('user-state-changed', callback),
    onSettingsUpdated: (callback) => ipcRenderer.on('settings-updated', callback),
    removeOnSettingsUpdated: (callback) => ipcRenderer.removeListener('settings-updated', callback),
    onPresetsUpdated: (callback) => ipcRenderer.on('presets-updated', callback),
    removeOnPresetsUpdated: (callback) => ipcRenderer.removeListener('presets-updated', callback),
    onShortcutsUpdated: (callback) => ipcRenderer.on('shortcuts-updated', callback),
    removeOnShortcutsUpdated: (callback) => ipcRenderer.removeListener('shortcuts-updated', callback),
    // 통합 LocalAI 이벤트 사용
    onLocalAIInstallProgress: (callback) => ipcRenderer.on('localai:install-progress', callback),
    removeOnLocalAIInstallProgress: (callback) => ipcRenderer.removeListener('localai:install-progress', callback),
    onLocalAIInstallationComplete: (callback) => ipcRenderer.on('localai:installation-complete', callback),
    removeOnLocalAIInstallationComplete: (callback) => ipcRenderer.removeListener('localai:installation-complete', callback)
  },

  // src/ui/settings/ShortCutSettingsView.js
  shortcutSettingsView: {
    // Shortcut Management
    saveShortcuts: (shortcuts) => ipcRenderer.invoke('shortcut:saveShortcuts', shortcuts),
    getDefaultShortcuts: () => ipcRenderer.invoke('shortcut:getDefaultShortcuts'),
    closeShortcutSettingsWindow: () => ipcRenderer.invoke('shortcut:closeShortcutSettingsWindow'),
    
    // Listeners
    onLoadShortcuts: (callback) => ipcRenderer.on('shortcut:loadShortcuts', callback),
    removeOnLoadShortcuts: (callback) => ipcRenderer.removeListener('shortcut:loadShortcuts', callback)
  },

  // src/ui/app/content.html inline scripts
  content: {
    // Listeners
    onSettingsWindowHideAnimation: (callback) => ipcRenderer.on('settings-window-hide-animation', callback),
    removeOnSettingsWindowHideAnimation: (callback) => ipcRenderer.removeListener('settings-window-hide-animation', callback),    
  },

  // src/ui/listen/audioCore/listenCapture.js
  listenCapture: {
    // Audio Management
    sendMicAudioContent: (data) => ipcRenderer.invoke('listen:sendMicAudio', data),
    sendSystemAudioContent: (data) => ipcRenderer.invoke('listen:sendSystemAudio', data),
    failed: (id, message) => ipcRenderer.send('listen:failed', id, message),
    onMute: callback => ipcRenderer.on('listen:muted', (_, muted) => callback(muted))
  },

  // src/ui/listen/audioCore/renderer.js
  renderer: {
    // Listeners
    onChangeListenCaptureState: (callback) => ipcRenderer.on('change-listen-capture-state', callback),
    removeOnChangeListenCaptureState: (callback) => ipcRenderer.removeListener('change-listen-capture-state', callback)
  }
});
