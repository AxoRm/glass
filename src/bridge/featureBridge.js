// src/bridge/featureBridge.js
const { ipcMain, app, BrowserWindow, nativeTheme } = require('electron');
const Store = require('electron-store');
const { registerDisplaySettings } = require('../features/settings/displaySettings');
const settingsService = require('../features/settings/settingsService');
const authService = require('../features/common/services/authService');
const whisperService = require('../features/common/services/whisperService');
const ollamaService = require('../features/common/services/ollamaService');
const modelStateService = require('../features/common/services/modelStateService');
const shortcutsService = require('../features/shortcuts/shortcutsService');
const presetRepository = require('../features/common/repositories/preset');
const localAIManager = require('../features/common/services/localAIManager');
const askService = require('../features/ask/askService');
const listenService = require('../features/listen/listenService');
const permissionService = require('../features/common/services/permissionService');
const encryptionService = require('../features/common/services/encryptionService');
const traySettings = require('../features/settings/traySettings');
const device = require('../features/settings/deviceSettings');
const windowsIdentity = require('../features/settings/windowsIdentity');
const processSettings = require('../features/settings/processSettings');

module.exports = {
  // Renderer로부터의 요청을 수신하고 서비스로 전달
  initialize() {
    const windows = require('../window/windowManager');
    const resetDisplay = registerDisplaySettings({ ipcMain, nativeTheme }, windows.windowPool, new Store({ name: 'glass-display' }));
    require('./internalBridge').on('display:reset', resetDisplay);
    require('../window/pointerMatch').registerPointerMatch({ app, ipcMain, BrowserWindow }, windows);
    // Settings Service
    ipcMain.handle('settings:getPresets', async () => await settingsService.getPresets());
    ipcMain.handle('settings:get-selected-preset-id', async () => await settingsService.getSelectedPresetId());
    ipcMain.handle('settings:set-selected-preset-id', async (event, presetId) => await settingsService.setSelectedPresetId(presetId));
    ipcMain.handle('settings:get-auto-update', async () => await settingsService.getAutoUpdateSetting());
    ipcMain.handle('settings:set-auto-update', async (event, isEnabled) => await settingsService.setAutoUpdateSetting(isEnabled));  
    ipcMain.handle('settings:get-reasoning-effort', async () => await settingsService.getReasoningEffort());
    ipcMain.handle('settings:set-reasoning-effort', async (event, value) => await settingsService.setReasoningEffort(value));
    ipcMain.handle('settings:get-ai-proxy-url', async () => await settingsService.getAiProxyUrl());
    ipcMain.handle('settings:set-ai-proxy-url', async (event, value) => await settingsService.setAiProxyUrl(value));
    ipcMain.handle('settings:get-model-settings', async () => await settingsService.getModelSettings());
    ipcMain.handle('device:scan', () => device.scan());
    ipcMain.handle('device:configure', async (_, change) => {
        if (typeof change.enabled === 'boolean' && (listenService.isSessionActive() || listenService.closing)) {
            return { success: false, error: 'Stop Listen before switching model sources.' };
        }
        try {
            if (typeof change.enabled === 'boolean' && change.enabled !== device.enabled()) {
                if (change.enabled && authService.getCurrentUser().isLoggedIn) return { success: false, error: 'Sign out before switching to local storage and models.' };
                await askService.changeModelSource();
            }
            return await device.configure(change);
        } catch (error) { return { success: false, error: error.message }; }
    });
    ipcMain.handle('device:download', async (_, id) => {
        try { return await device.download(id); }
        catch (error) { return { success: false, error: error.message }; }
    });
    device.events.on('changed', async () => {
        modelStateService.emit('settings-updated');
        modelStateService.emit('state-updated', await modelStateService.getLiveState());
    });
    device.events.on('progress', data => localAIManager.emit('install-progress', 'ollama', data));
    ipcMain.handle('settings:has-completed-model-setup', async () => (await settingsService.getSettings()).modelSetupCompleted === true);
    ipcMain.handle('settings:complete-model-setup', () => settingsService.saveSettings({ modelSetupCompleted: true }));
    ipcMain.handle('settings:get-tray', () => traySettings.getSettings());
    ipcMain.handle('settings:set-tray-visible', (event, visible) => {
        if (windows.windowPool.get('settings')?.webContents !== event.sender) return false;
        return traySettings.setVisible(visible);
    });
    ipcMain.handle('settings:set-tray-name', (_, name) => traySettings.setName(name));
    ipcMain.handle('settings:choose-tray-icon', event => traySettings.chooseIcon(BrowserWindow.fromWebContents(event.sender)));
    ipcMain.handle('settings:reset-tray', () => traySettings.reset());
    ipcMain.handle('settings:get-system-tray-icons', () => traySettings.getSystemIcons());
    ipcMain.handle('settings:set-system-tray-icon', (_, id) => traySettings.setSystemIcon(id));
    ipcMain.handle('settings:get-processes', () => processSettings.getSettings());
    ipcMain.handle('settings:set-resource-mode', (_, value) => processSettings.setMode(value));
    ipcMain.handle('settings:apply-windows-appearance', () => {
        if (listenService.isSessionActive() || listenService.closing || askService.state.isLoading || askService.state.isStreaming) {
            return { success: false, error: 'Stop Listen and wait for the answer before restarting.' };
        }
        return windowsIdentity.apply(traySettings.getSettings(false));
    });
    ipcMain.handle('settings:clear-api-key', async (e, { provider }) => await settingsService.clearApiKey(provider));
    ipcMain.handle('settings:set-selected-model', async (e, { type, modelId }) => await settingsService.setSelectedModel(type, modelId));    

    ipcMain.handle('settings:get-ollama-status', async () => await settingsService.getOllamaStatus());
    ipcMain.handle('settings:ensure-ollama-ready', async () => await settingsService.ensureOllamaReady());
    ipcMain.handle('settings:shutdown-ollama', async () => await settingsService.shutdownOllama());

    // Shortcuts
    ipcMain.handle('settings:getCurrentShortcuts', async () => await shortcutsService.loadKeybinds());
    ipcMain.handle('settings:getClickThrough', () => shortcutsService.getClickThrough());
    ipcMain.handle('settings:setClickThrough', (_, enabled) => shortcutsService.setClickThrough(enabled));
    ipcMain.handle('shortcut:getDefaultShortcuts', async () => await shortcutsService.handleRestoreDefaults());
    ipcMain.handle('shortcut:closeShortcutSettingsWindow', async () => await shortcutsService.closeShortcutSettingsWindow());
    ipcMain.handle('shortcut:openShortcutSettingsWindow', async () => await shortcutsService.openShortcutSettingsWindow());
    ipcMain.handle('shortcut:saveShortcuts', async (event, newKeybinds) => await shortcutsService.handleSaveShortcuts(newKeybinds));
    ipcMain.handle('shortcut:toggleAllWindowsVisibility', async () => await shortcutsService.toggleAllWindowsVisibility());

    // Permissions
    ipcMain.handle('check-system-permissions', async () => await permissionService.checkSystemPermissions());
    ipcMain.handle('request-microphone-permission', async () => await permissionService.requestMicrophonePermission());
    ipcMain.handle('open-system-preferences', async (event, section) => await permissionService.openSystemPreferences(section));
    ipcMain.handle('mark-keychain-completed', async () => await permissionService.markKeychainCompleted());
    ipcMain.handle('check-keychain-completed', async () => await permissionService.checkKeychainCompleted());
    ipcMain.handle('initialize-encryption-key', async () => {
        const userId = authService.getCurrentUserId();
        await encryptionService.initializeKey(userId);
        return { success: true };
    });

    // User/Auth
    ipcMain.handle('get-current-user', () => authService.getCurrentUser());
    ipcMain.handle('start-firebase-auth', async () => await authService.startFirebaseAuthFlow());
    ipcMain.handle('firebase-logout', async () => await authService.signOut());

    // App
    ipcMain.handle('quit-application', () => app.quit());

    // Whisper
    ipcMain.handle('whisper:download-model', async (event, modelId) => await whisperService.handleDownloadModel(modelId));
    ipcMain.handle('whisper:get-installed-models', async () => await whisperService.handleGetInstalledModels());
       
    // General
    ipcMain.handle('get-preset-templates', () => presetRepository.getPresetTemplates());
    ipcMain.handle('get-web-url', () => process.env.pickleglass_WEB_URL || 'http://localhost:3000');

    // Ollama
    ipcMain.handle('ollama:get-status', async () => await ollamaService.handleGetStatus());
    ipcMain.handle('ollama:install', async () => await ollamaService.handleInstall());
    ipcMain.handle('ollama:start-service', async () => await ollamaService.handleStartService());
    ipcMain.handle('ollama:ensure-ready', async () => await ollamaService.handleEnsureReady());
    ipcMain.handle('ollama:get-models', async () => await ollamaService.handleGetModels());
    ipcMain.handle('ollama:get-model-suggestions', async () => await ollamaService.handleGetModelSuggestions());
    ipcMain.handle('ollama:pull-model', async (event, modelName) => await ollamaService.handlePullModel(modelName));
    ipcMain.handle('ollama:is-model-installed', async (event, modelName) => await ollamaService.handleIsModelInstalled(modelName));
    ipcMain.handle('ollama:warm-up-model', async (event, modelName) => await ollamaService.handleWarmUpModel(modelName));
    ipcMain.handle('ollama:auto-warm-up', async () => await ollamaService.handleAutoWarmUp());
    ipcMain.handle('ollama:get-warm-up-status', async () => await ollamaService.handleGetWarmUpStatus());
    ipcMain.handle('ollama:shutdown', async (event, force = false) => await ollamaService.handleShutdown(force));

    // Ask
    ipcMain.handle('ask:sendQuestionFromAsk', async (event, userPrompt, screen) => await askService.sendMessage(userPrompt, listenService.getConversationHistory(), screen));
    ipcMain.handle('ask:sendQuestionFromSummary', async (event, userPrompt) => await askService.sendMessage(userPrompt));
    ipcMain.handle('ask:toggleAskButton', async () => await askService.toggleAskButton());
    ipcMain.handle('ask:search', (event, enabled) => {
        if (windows.windowPool.get('ask')?.webContents === event.sender) return askService.searchOptions(enabled);
    });
    ipcMain.handle('ask:closeAskWindow',  async () => await askService.closeAskWindow());
    ipcMain.handle('ask:resetContext', async () => await askService.resetContext());
    
    // Listen
    ipcMain.handle('listen:sendMicAudio', (_, data) => listenService.receive('mic', data));
    ipcMain.handle('listen:sendSystemAudio', (_, data) => listenService.receive('system', data));
    ipcMain.handle('listen:options', () => listenService.getOptions());
    ipcMain.handle('listen:start', (event, options) => {
        const win = require('../window/windowManager').windowPool.get('listen');
        if (win?.webContents === event.sender && win.isVisible()) return listenService.start(options);
        throw new Error('Open Listen to start a session.');
    });
    ipcMain.handle('listen:stop', () => listenService.closeSession());
    ipcMain.handle('listen:screen', (event, action, id, questionId) => {
        const win = require('../window/windowManager').windowPool.get('listen');
        if (win?.webContents === event.sender) return listenService.screen(action, id, questionId);
    });
    ipcMain.handle('listen:mute', (_, channel = 'mic') => listenService.toggleInput(channel));
    ipcMain.handle('listen:noiseFilter', (_, value) => listenService.setNoiseFilter(value));
    ipcMain.handle('listen:search', (event, enabled) => {
        if (windows.windowPool.get('listen')?.webContents === event.sender) return listenService.active?.realtime?.setSearch(enabled);
    });
    ipcMain.on('listen:failed', (_, id, message) => listenService.captureFailed(id, message));
    ipcMain.handle('listen:changeSession', async (event, listenButtonText) => {
      console.log('[FeatureBridge] listen:changeSession from mainheader', listenButtonText);
      try {
        await listenService.handleListenRequest(listenButtonText);
        return { success: true };
      } catch (error) {
        console.error('[FeatureBridge] listen:changeSession failed', error.message);
        return { success: false, error: error.message };
      }
    });

    // ModelStateService
    ipcMain.handle('model:validate-key', async (e, { provider, key }) => await modelStateService.handleValidateKey(provider, key));
    ipcMain.handle('model:refresh', () => modelStateService.refreshCatalog(true));
    ipcMain.handle('model:set-api-key', async (e, { provider, key }) => await modelStateService.setApiKey(provider, key));
    ipcMain.handle('model:remove-api-key', (e, provider) => modelStateService.removeApiKey(provider));
    ipcMain.handle('model:get-selected-models', async () => await modelStateService.getSelectedModels());
    ipcMain.handle('model:set-selected-model', async (e, { type, modelId }) => await modelStateService.handleSetSelectedModel(type, modelId));
    ipcMain.handle('model:get-available-models', async (e, { type }) => await modelStateService.getAvailableModels(type));
    ipcMain.handle('model:are-providers-configured', async () => await modelStateService.areProvidersConfigured());
    ipcMain.handle('model:get-provider-config', () => modelStateService.getProviderConfig());
    ipcMain.handle('model:re-initialize-state', async () => await modelStateService.initialize());

    // LocalAIManager 이벤트를 모든 윈도우에 브로드캐스트
    localAIManager.on('install-progress', (service, data) => {
      const event = { service, ...data };
      BrowserWindow.getAllWindows().forEach(win => {
        if (win && !win.isDestroyed()) {
          win.webContents.send('localai:install-progress', event);
        }
      });
    });
    localAIManager.on('installation-complete', (service) => {
      BrowserWindow.getAllWindows().forEach(win => {
        if (win && !win.isDestroyed()) {
          win.webContents.send('localai:installation-complete', { service });
        }
      });
    });
    localAIManager.on('error', (error) => {
      BrowserWindow.getAllWindows().forEach(win => {
        if (win && !win.isDestroyed()) {
          win.webContents.send('localai:error-occurred', error);
        }
      });
    });
    // Handle error-occurred events from LocalAIManager's error handling
    localAIManager.on('error-occurred', (error) => {
      BrowserWindow.getAllWindows().forEach(win => {
        if (win && !win.isDestroyed()) {
          win.webContents.send('localai:error-occurred', error);
        }
      });
    });
    localAIManager.on('model-ready', (data) => {
      BrowserWindow.getAllWindows().forEach(win => {
        if (win && !win.isDestroyed()) {
          win.webContents.send('localai:model-ready', data);
        }
      });
    });
    localAIManager.on('state-changed', (service, state) => {
      const event = { service, ...state };
      BrowserWindow.getAllWindows().forEach(win => {
        if (win && !win.isDestroyed()) {
          win.webContents.send('localai:service-status-changed', event);
        }
      });
    });

    // 주기적 상태 동기화 시작
    localAIManager.startPeriodicSync();

    // ModelStateService 이벤트를 모든 윈도우에 브로드캐스트
    modelStateService.on('state-updated', (state) => {
      BrowserWindow.getAllWindows().forEach(win => {
        if (win && !win.isDestroyed()) {
          win.webContents.send('model-state:updated', state.selectedModels);
        }
      });
    });
    modelStateService.on('settings-updated', () => {
      BrowserWindow.getAllWindows().forEach(win => {
        if (win && !win.isDestroyed()) {
          win.webContents.send('settings-updated');
        }
      });
    });

    // LocalAI 통합 핸들러 추가
    ipcMain.handle('localai:install', async (event, { service, options }) => {
      return await localAIManager.installService(service, options);
    });
    ipcMain.handle('localai:get-status', async (event, service) => {
      return await localAIManager.getServiceStatus(service);
    });
    ipcMain.handle('localai:start-service', async (event, service) => {
      return await localAIManager.startService(service);
    });
    ipcMain.handle('localai:stop-service', async (event, service) => {
      return await localAIManager.stopService(service);
    });
    ipcMain.handle('localai:install-model', async (event, { service, modelId, options }) => {
      return await localAIManager.installModel(service, modelId, options);
    });
    ipcMain.handle('localai:get-installed-models', async (event, service) => {
      return await localAIManager.getInstalledModels(service);
    });
    ipcMain.handle('localai:run-diagnostics', async (event, service) => {
      return await localAIManager.runDiagnostics(service);
    });
    ipcMain.handle('localai:repair-service', async (event, service) => {
      return await localAIManager.repairService(service);
    });
    
    // 에러 처리 핸들러
    ipcMain.handle('localai:handle-error', async (event, { service, errorType, details }) => {
      return await localAIManager.handleError(service, errorType, details);
    });
    
    // 전체 상태 조회
    ipcMain.handle('localai:get-all-states', async (event) => {
      return await localAIManager.getAllServiceStates();
    });

    console.log('[FeatureBridge] Initialized with all feature handlers.');
  },

  // Renderer로 상태를 전송
  sendAskProgress(win, progress) {
    win.webContents.send('feature:ask:progress', progress);
  },
};
