const { BrowserWindow, globalShortcut, screen, app, shell, nativeImage } = require('electron');
const WindowLayoutManager = require('./windowLayoutManager');
const SmoothMovementManager = require('./smoothMovementManager');
const path = require('node:path');
const os = require('os');
const shortcutsService = require('../features/shortcuts/shortcutsService');
const internalBridge = require('../bridge/internalBridge');
const permissionRepository = require('../features/common/repositories/permission');
const appearance = require('../features/settings/traySettings');
const processSettings = require('../features/settings/processSettings');
const PanelResources = require('./panelResources');
const { rememberPanelSize, panelBounds, setPanelBounds, beginPanelDrag } = require('./panelBounds');
const contentProtection = require('./contentProtection');
const { keepOnTop } = require('./overlayLevel');

/* ────────────────[ GLASS BYPASS ]─────────────── */
let liquidGlass;
const isLiquidGlassSupported = () => {
    if (process.platform !== 'darwin') {
        return false;
    }
    const majorVersion = parseInt(os.release().split('.')[0], 10);
    // return majorVersion >= 25; // macOS 26+ (Darwin 25+)
    return majorVersion >= 26; // See you soon!
};
let shouldUseLiquidGlass = isLiquidGlassSupported();
if (shouldUseLiquidGlass) {
    try {
        liquidGlass = require('electron-liquid-glass');
    } catch (e) {
        console.warn('Could not load optional dependency "electron-liquid-glass". The feature will be disabled.');
        shouldUseLiquidGlass = false;
    }
}
/* ────────────────[ GLASS BYPASS ]─────────────── */

let lastVisibleWindows = new Set(['header']);

let currentHeaderState = 'apikey';
const windowPool = new Map();
const panelResources = new PanelResources({
    mode: processSettings.mode,
    isIdle: name => {
        if (currentHeaderState !== 'main' || lastVisibleWindows.has(name)) return false;
        if (name === 'listen') {
            const listen = require('../features/listen/listenService');
            if (listen.isSessionActive() || listen.closing || listen.completed) return false;
        }
        if (name === 'ask') {
            const { state } = require('../features/ask/askService');
            if (state.isLoading || state.isStreaming || state.currentResponse || state.voiceDraft) return false;
        }
        return true;
    },
});

function registerWindow(name, win, size) {
    if (size) rememberPanelSize(win, size);
    contentProtection.register(win);
    if (process.platform === 'win32') keepOnTop(win);
    windowPool.set(name, win);
    win.requestedVisible = false;
    applyWindowAppearance(win);
    win.on('page-title-updated', event => event.preventDefault());
    if (processSettings.panelNames.includes(name)) {
        panelResources.watch(name, win);
        win.loaded = new Promise(resolve => {
            win.webContents.once('did-finish-load', () => {
                panelResources.restore(name, win);
                resolve(true);
                panelResources.schedule(name);
            });
            win.webContents.on('did-fail-load', (_event, code, message, _url, isMainFrame) => {
                if (!isMainFrame || win.isDestroyed()) return;
                console.warn('[WindowManager]', name, code, message);
                win.destroy();
            });
            win.once('closed', () => resolve(false));
        });
    }
    win.on('hide', () => {
        if (!win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send('window:hidden');
    });
    win.on('closed', () => {
        if (windowPool.get(name) === win) windowPool.delete(name);
    });
}

async function ensureFeatureWindow(name, { backgroundAsk = false } = {}) {
    const allowHidden = name === 'ask' && backgroundAsk;
    const header = windowPool.get('header');
    if (!processSettings.panelNames.includes(name) || currentHeaderState !== 'main' || !header || (!allowHidden && !header.isVisible())) return null;
    createFeatureWindows(windowPool.get('header'), [name]);
    const win = windowPool.get(name);
    if (!win || win.isDestroyed()) return null;
    panelResources.cancel(name);
    win.requestedVisible = true;
    if (!await win.loaded || win.isDestroyed() || !win.requestedVisible || header.isDestroyed()) return null;
    if (!header.isVisible()) {
        if (!allowHidden) return null;
        if (!lastVisibleWindows.has(name)) {
            lastVisibleWindows.add(name);
            win.layoutOnRestore = true;
        }
    }
    return win;
}

function preloadFeatureWindows() {
    if (processSettings.mode() === 'fast') createFeatureWindows(windowPool.get('header'), processSettings.panelNames);
}

internalBridge.on('windows:resource-mode-changed', () => {
    if (currentHeaderState === 'main') preloadFeatureWindows();
    panelResources.updateMode();
});

function applyWindowAppearance(win) {
    const { name, iconDataUrl } = appearance.getSettings(false);
    win.setTitle(name);
    if (process.platform !== 'darwin') win.setIcon(nativeImage.createFromDataURL(iconDataUrl));
}

internalBridge.on('tray:appearance-changed', () => {
    for (const win of windowPool.values()) if (!win.isDestroyed()) applyWindowAppearance(win);
});

const shouldOpenDevTools = () => !app.isPackaged && process.env.GLASS_DEVTOOLS === '1';

let trayInitialized = false;
function setupTray() {
    if (trayInitialized) return;
    trayInitialized = true;
    const { Tray, Menu } = require('electron');
    let tray;
    let name;
    const listen = require('../features/listen/listenService');
    let active = false;
    let source;
    let muted = {};
    const update = () => {
        if (!tray) return;
        const label = process.platform === 'darwin' ? name : name.replace(/&/g, '&&');
        const status = [muted.mic && 'Mic off', muted.system && 'System audio off'].filter(Boolean);
        tray.setToolTip(active ? [name, 'Listen', ...status].join(' · ') : name);
        tray.setContextMenu(Menu.buildFromTemplate([
            { label, enabled: false },
            { type: 'separator' },
            { label: `Show ${label}`, click: () => shortcutsService.toggleAllWindowsVisibility(true) },
            { label: `Hide ${label}`, click: () => shortcutsService.toggleAllWindowsVisibility(false) },
            { label: 'Instructions', click: openLoginPage },
            { label: 'Reset transparency', click: () => internalBridge.emit('display:reset') },
            { label: muted.mic ? 'Unmute microphone' : 'Mute microphone', visible: active && ['both','mic'].includes(source), click: () => listen.toggleInput('mic') },
            { label: muted.system ? 'Unmute system audio' : 'Mute system audio', visible: active && ['both','system'].includes(source), click: () => listen.toggleInput('system') },
            { label: 'Stop listening', visible: active, click: () => listen.closeSession() },
            { type: 'separator' },
            { label: `Quit ${label}`, click: () => app.quit() },
        ]));
    };
    internalBridge.on('listen:active', (running, selected) => {
        active = running;
        source = selected;
        muted = {};
        update();
    });
    internalBridge.on('listen:mute', value => { muted = value; update(); });
    const sync = () => {
        if (!appearance.isVisible()) {
            tray?.destroy();
            tray = undefined;
            return;
        }
        const settings = appearance.getSettings(false);
        name = settings.name;
        const icon = nativeImage.createFromDataURL(settings.iconDataUrl).resize({ width: 20, height: 20 });
        if (tray) tray.setImage(icon);
        else {
            tray = new Tray(icon);
            tray.on('click', () => shortcutsService.toggleAllWindowsVisibility());
        }
        update();
    };
    internalBridge.on('tray:appearance-changed', sync);
    sync();
}


let layoutManager = null;
let movementManager = null;


function updateChildWindowLayouts(animated = true) {
    // if (movementManager.isAnimating) return;

    const visibleWindows = {};
    const listenWin = windowPool.get('listen');
    const askWin = windowPool.get('ask');
    if (listenWin && !listenWin.isDestroyed() && listenWin.isVisible()) {
        visibleWindows.listen = true;
    }
    if (askWin && !askWin.isDestroyed() && askWin.isVisible()) {
        visibleWindows.ask = true;
    }

    if (Object.keys(visibleWindows).length === 0) return;

    const newLayout = layoutManager.calculateFeatureWindowLayout(visibleWindows);
    movementManager.animateLayout(newLayout, animated);
}

const showSettingsWindow = () => {
    internalBridge.emit('window:requestVisibility', { name: 'settings', visible: !windowPool.get('settings')?.requestedVisible });
};

let pendingControls = false;
async function restoreControls() {
    if (!windowPool.get('header')?.initialized) {
        pendingControls = true;
        return;
    }
    pendingControls = false;
    shortcutsService.toggleAllWindowsVisibility(true).catch(error => console.error('[Shortcuts] Could not restore shortcuts', error));
    const settings = await ensureFeatureWindow('settings');
    if (!settings) return;
    settings.webContents.send('settings:open-controls');
    internalBridge.emit('window:requestVisibility', { name: 'settings', visible: true });
}

const hideSettingsWindow = () => {
    internalBridge.emit('window:requestVisibility', { name: 'settings', visible: false });
};

const moveWindowStep = (direction) => {
    internalBridge.emit('window:moveStep', { direction });
};

const resizeHeaderWindow = ({ width, height }) => {
    internalBridge.emit('window:resizeHeaderWindow', { width, height });
};

const handleHeaderAnimationFinished = (state) => {
    internalBridge.emit('window:headerAnimationFinished', state);
};

const adjustWindowHeight = (winName, targetHeight) => {
    internalBridge.emit('window:adjustWindowHeight', { winName, targetHeight });
};


function setupWindowController(windowPool, layoutManager, movementManager) {
    internalBridge.on('window:requestVisibility', ({ name, visible }) => {
        handleWindowVisibilityRequest(windowPool, layoutManager, movementManager, name, visible);
    });
    internalBridge.on('window:requestToggleAllWindowsVisibility', ({ targetVisibility }) => {
        changeAllWindowsVisibility(windowPool, targetVisibility);
    });
    internalBridge.on('window:moveToDisplay', ({ displayId }) => {
        // movementManager.moveToDisplay(displayId);
        const header = windowPool.get('header');
        if (header) {
            const newPosition = layoutManager.calculateNewPositionForDisplay(header, displayId);
            if (newPosition) {
                movementManager.animateWindowPosition(header, newPosition, {
                    onComplete: () => updateChildWindowLayouts(true)
                });
            }
        }
    });
    internalBridge.on('window:moveToEdge', ({ direction }) => {
        const header = windowPool.get('header');
        if (header) {
            const newPosition = layoutManager.calculateEdgePosition(header, direction);
            movementManager.animateWindowPosition(header, newPosition, { 
                onComplete: () => updateChildWindowLayouts(true) 
            });
        }
    });

    internalBridge.on('window:moveStep', ({ direction }) => {
        const header = windowPool.get('header');
        if (header) { 
            const newHeaderPosition = layoutManager.calculateStepMovePosition(header, direction);
            if (!newHeaderPosition) return;
    
            const futureHeaderBounds = { ...panelBounds(header), ...newHeaderPosition };
            const visibleWindows = {};
            const listenWin = windowPool.get('listen');
            const askWin = windowPool.get('ask');
            if (listenWin && !listenWin.isDestroyed() && listenWin.isVisible()) {
                visibleWindows.listen = true;
            }
            if (askWin && !askWin.isDestroyed() && askWin.isVisible()) {
                visibleWindows.ask = true;
            }

            const newChildLayout = layoutManager.calculateFeatureWindowLayout(visibleWindows, futureHeaderBounds);
    
            movementManager.animateWindowPosition(header, newHeaderPosition);
            movementManager.animateLayout(newChildLayout);
        }
    });

    internalBridge.on('window:resizeHeaderWindow', ({ width, height }) => {
        const header = windowPool.get('header');
        if (!header || header.isDestroyed()) return;

        const current = panelBounds(header);
        if (width === current.width && height === current.height) return;
        const newHeaderBounds = layoutManager.calculateHeaderResize(header, { width, height });
        rememberPanelSize(header, newHeaderBounds);
        movementManager.cancelAnimation(header);
        setPanelBounds(header, newHeaderBounds);
        updateChildWindowLayouts(false);
    });
    internalBridge.on('window:headerAnimationFinished', (state) => {
        const header = windowPool.get('header');
        if (!header || header.isDestroyed()) return;

        if (state === 'hidden') {
            header.hide();
        } else if (state === 'visible') {
            updateChildWindowLayouts(false);
        }
    });
    internalBridge.on('window:adjustWindowHeight', ({ winName, targetHeight }) => {
        console.log(`[Layout Debug] adjustWindowHeight: targetHeight=${targetHeight}`);
        const senderWindow = windowPool.get(winName);
        if (senderWindow && !senderWindow.isDestroyed() && Number.isFinite(targetHeight)) {
            const bounds = layoutManager.calculateWindowHeightAdjustment(senderWindow, Math.ceil(targetHeight));
            if (Math.abs(panelBounds(senderWindow).height - bounds.height) < 3) return;
            rememberPanelSize(senderWindow, bounds);
            senderWindow.setBounds(bounds);
            updateChildWindowLayouts(false);
        }
    });
}

function showOverlay(win) {
    if (shortcutsService.clickThrough && ['ask', 'listen', 'header'].some(name => win === windowPool.get(name))) {
        win.showInactive();
        if (win.isVisible()) {
            if (process.platform === 'win32') win.moveTop();
            return;
        }
    }
    win.show();
}

function changeAllWindowsVisibility(windowPool, targetVisibility) {
    const header = windowPool.get('header');
    if (!header) return;

    if (typeof targetVisibility === 'boolean' &&
        header.isVisible() === targetVisibility) {
        return;
    }
  
    if (header.isVisible()) {
      lastVisibleWindows.clear();
  
      windowPool.forEach((win, name) => {
        if (win && !win.isDestroyed() && win.isVisible()) {
          movementManager.cancelAnimation(win);
          lastVisibleWindows.add(name);
        } else if (win?.requestedVisible) {
          win.requestedVisible = false;
          win.showWhenReady = false;
          panelResources.schedule(name);
        }
      });
  
      lastVisibleWindows.forEach(name => {
        if (name === 'header') return;
        const win = windowPool.get(name);
        if (win && !win.isDestroyed()) win.hide();
      });
      header.hide();
  
      return;
    }
  
    const ask = windowPool.get('ask');
    if (ask?.layoutOnRestore && lastVisibleWindows.has('ask')) {
        ask.layoutOnRestore = false;
        const layout = layoutManager.calculateFeatureWindowLayout({ ask: true, listen: lastVisibleWindows.has('listen') });
        movementManager.animateLayout(layout, false);
    }
    lastVisibleWindows.forEach(name => {
      const win = windowPool.get(name);
      if (!win || win.isDestroyed() || win.isVisible()) return;
      if (process.platform === 'win32') win.showInactive();
      if (!win.isVisible()) showOverlay(win);
    });
  }

/**
 * 
 * @param {Map<string, BrowserWindow>} windowPool
 * @param {WindowLayoutManager} layoutManager 
 * @param {SmoothMovementManager} movementManager
 * @param {'listen' | 'ask' | 'settings' | 'shortcut-settings'} name 
 * @param {boolean} shouldBeVisible 
 */
async function handleWindowVisibilityRequest(windowPool, layoutManager, movementManager, name, shouldBeVisible) {
    console.log(`[WindowManager] Request: set '${name}' visibility to ${shouldBeVisible}`);
    const win = shouldBeVisible ? await ensureFeatureWindow(name) : windowPool.get(name);
    if (!win || win.isDestroyed()) return;
    if (!shouldBeVisible) {
        win.requestedVisible = false;
        lastVisibleWindows.delete(name);
        panelResources.schedule(name);
    } else if (!win.requestedVisible || !windowPool.get('header')?.isVisible()) {
        return;
    }
    if (name !== 'settings') {
        const isCurrentlyVisible = win.isVisible();
        if (isCurrentlyVisible === shouldBeVisible) {
            console.log(`[WindowManager] Window '${name}' is already in the desired state.`);
            return;
        }
    }

    if (name === 'settings') {
        if (!win.readyForSettings) {
            win.showWhenReady = shouldBeVisible;
            return;
        }
        if (shouldBeVisible) {
            const position = layoutManager.calculateSettingsWindowPosition();
            if (position) {
                rememberPanelSize(win, position);
                setPanelBounds(win, position);
            }
            win.setAlwaysOnTop(true);
            win.show();
            win.focus();
        } else {
            win.hide();
        }
        windowPool.get('header')?.webContents.send('settings-visibility', shouldBeVisible);
        return;
    }

    if (name === 'shortcut-settings') {
        if (shouldBeVisible) {
            // layoutManager.positionShortcutSettingsWindow();
            const newBounds = layoutManager.calculateShortcutSettingsWindowPosition();
            if (newBounds) {
                rememberPanelSize(win, newBounds);
                setPanelBounds(win, newBounds);
            }
            
            if (process.platform === 'darwin') {
                win.setAlwaysOnTop(true, 'screen-saver');
            } else {
                win.setAlwaysOnTop(true);
            }
            win.show();
        } else {
            if (process.platform === 'darwin') {
                win.setAlwaysOnTop(false, 'screen-saver');
            } else {
                win.setAlwaysOnTop(false);
            }
            win.hide();
        }
        return;
    }

    if (name === 'listen' || name === 'ask') {
        const win = windowPool.get(name);
        const otherName = name === 'listen' ? 'ask' : 'listen';
        const otherWin = windowPool.get(otherName);
        const isOtherWinVisible = otherWin && !otherWin.isDestroyed() && otherWin.isVisible();
        
        const layout = layoutManager.calculateFeatureWindowLayout({
            [name]: shouldBeVisible, [otherName]: isOtherWinVisible,
        });
        if (!shouldBeVisible) win.hide();
        movementManager.animateLayout(layout, false);
        if (shouldBeVisible && layout[name]) showOverlay(win);
    }
}


const getContentProtectionStatus = contentProtection.isEnabled;
const toggleContentProtection = () => contentProtection.setEnabled(!getContentProtectionStatus());


const openLoginPage = () => {
    const webUrl = process.env.pickleglass_WEB_URL || 'http://localhost:3000';
    const personalizeUrl = `${webUrl}/personalize?desktop=true`;
    shell.openExternal(personalizeUrl);
    console.log('Opening personalization page:', personalizeUrl);
};


function createFeatureWindows(header, namesToCreate) {
    // if (windowPool.has('listen')) return;

    const commonChildOptions = {
        parent: header,
        show: false,
        frame: false,
        transparent: true,
        backgroundColor: '#00000000',
        thickFrame: false,
        maximizable: false,
        vibrancy: false,
        hasShadow: false,
        skipTaskbar: true,
        hiddenInMissionControl: true,
        resizable: false,
        webPreferences: {
            backgroundThrottling: false,
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, '../preload.js'),
        },
    };

    const createFeatureWindow = (name) => {
        if (windowPool.has(name)) return;
        
        switch (name) {
            case 'listen': {
                const size = { width: 428, height: 456 };
                const listen = new BrowserWindow({
                    ...commonChildOptions, ...size, minWidth:400,maxWidth:900,
                    maxHeight:900,
                });
                listen.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true});
                if (process.platform === 'darwin') {
                    listen.setWindowButtonVisibility(false);
                }
                const listenLoadOptions = { query: { view: 'listen' } };
                if (!shouldUseLiquidGlass) {
                    listen.loadFile(path.join(__dirname, '../ui/app/content.html'), listenLoadOptions);
                }
                else {
                    listenLoadOptions.query.glass = 'true';
                    listen.loadFile(path.join(__dirname, '../ui/app/content.html'), listenLoadOptions);
                    listen.webContents.once('did-finish-load', () => {
                        const viewId = liquidGlass.addView(listen.getNativeWindowHandle());
                        if (viewId !== -1) {
                            liquidGlass.unstable_setVariant(viewId, liquidGlass.GlassMaterialVariant.bubbles);
                            // liquidGlass.unstable_setScrim(viewId, 1);
                            // liquidGlass.unstable_setSubdued(viewId, 1);
                        }
                    });
                }
                if (shouldOpenDevTools()) {
                    listen.webContents.openDevTools({ mode: 'detach' });
                }
                listen.webContents.on('render-process-gone', () => require('../features/listen/listenService').closeSession());
                registerWindow('listen', listen, size);
                shortcutsService.applyClickThrough('listen');
                break;
            }

            // ask
            case 'ask': {
                const size = { width: 600, height: 64 };
                const ask = new BrowserWindow({ ...commonChildOptions, ...size });
                ask.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true});
                if (process.platform === 'darwin') {
                    ask.setWindowButtonVisibility(false);
                }
                const askLoadOptions = { query: { view: 'ask' } };
                if (!shouldUseLiquidGlass) {
                    ask.loadFile(path.join(__dirname, '../ui/app/content.html'), askLoadOptions);
                }
                else {
                    askLoadOptions.query.glass = 'true';
                    ask.loadFile(path.join(__dirname, '../ui/app/content.html'), askLoadOptions);
                    ask.webContents.once('did-finish-load', () => {
                        const viewId = liquidGlass.addView(ask.getNativeWindowHandle());
                        if (viewId !== -1) {
                            liquidGlass.unstable_setVariant(viewId, liquidGlass.GlassMaterialVariant.bubbles);
                            // liquidGlass.unstable_setScrim(viewId, 1);
                            // liquidGlass.unstable_setSubdued(viewId, 1);
                        }
                    });
                }
                
                // Open DevTools in development
                if (shouldOpenDevTools()) {
                    ask.webContents.openDevTools({ mode: 'detach' });
                }
                registerWindow('ask', ask, size);
                shortcutsService.applyClickThrough('ask');
                break;
            }

            // settings
            case 'settings': {
                const settings = new BrowserWindow({ ...commonChildOptions, width:400, height:540, parent:undefined });
                settings.on('show', () => settings.webContents.send('window:shown'));
                settings.once('ready-to-show', () => {
                    settings.readyForSettings = true;
                    if (settings.showWhenReady) internalBridge.emit('window:requestVisibility', { name: 'settings', visible: true });
                });
                settings.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true});
                if (process.platform === 'darwin') {
                    settings.setWindowButtonVisibility(false);
                }
                const settingsLoadOptions = { query: { view: 'settings' } };
                if (!shouldUseLiquidGlass) {
                    settings.loadFile(path.join(__dirname,'../ui/app/content.html'), settingsLoadOptions)
                        .catch(console.error);
                }
                else {
                    settingsLoadOptions.query.glass = 'true';
                    settings.loadFile(path.join(__dirname,'../ui/app/content.html'), settingsLoadOptions)
                        .catch(console.error);
                    settings.webContents.once('did-finish-load', () => {
                        const viewId = liquidGlass.addView(settings.getNativeWindowHandle());
                        if (viewId !== -1) {
                            liquidGlass.unstable_setVariant(viewId, liquidGlass.GlassMaterialVariant.bubbles);
                            // liquidGlass.unstable_setScrim(viewId, 1);
                            // liquidGlass.unstable_setSubdued(viewId, 1);
                        }
                    });
                }
                registerWindow('settings', settings);

                if (shouldOpenDevTools()) {
                    settings.webContents.openDevTools({ mode: 'detach' });
                }
                break;
            }

            case 'shortcut-settings': {
                const shortcutEditor = new BrowserWindow({
                    ...commonChildOptions,
                    width: 353,
                    height: 640,
                    modal: false,
                    parent: undefined,
                    alwaysOnTop: true,
                    titleBarOverlay: false,
                });

                shortcutEditor.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true});
                if (process.platform === 'darwin') {
                    shortcutEditor.setWindowButtonVisibility(false);
                }

                const loadOptions = { query: { view: 'shortcut-settings' } };
                if (!shouldUseLiquidGlass) {
                    shortcutEditor.loadFile(path.join(__dirname, '../ui/app/content.html'), loadOptions);
                } else {
                    loadOptions.query.glass = 'true';
                    shortcutEditor.loadFile(path.join(__dirname, '../ui/app/content.html'), loadOptions);
                    shortcutEditor.webContents.once('did-finish-load', () => {
                        const viewId = liquidGlass.addView(shortcutEditor.getNativeWindowHandle());
                        if (viewId !== -1) {
                            liquidGlass.unstable_setVariant(viewId, liquidGlass.GlassMaterialVariant.bubbles);
                        }
                    });
                }

                registerWindow('shortcut-settings', shortcutEditor);
                if (shouldOpenDevTools()) {
                    shortcutEditor.webContents.openDevTools({ mode: 'detach' });
                }
                break;
            }
        }
    };

    if (Array.isArray(namesToCreate)) {
        namesToCreate.forEach(name => createFeatureWindow(name));
    } else if (typeof namesToCreate === 'string') {
        createFeatureWindow(namesToCreate);
    } else {
        createFeatureWindow('listen');
        createFeatureWindow('ask');
        createFeatureWindow('settings');
        createFeatureWindow('shortcut-settings');
    }
}

function destroyFeatureWindows() {
    panelResources.clear();
    require('../features/listen/listenService').closeSession();
    const featureWindows = ['listen','ask','settings','shortcut-settings'];

    featureWindows.forEach(name=>{
        const win = windowPool.get(name);
        if (win && !win.isDestroyed()) win.destroy();
        windowPool.delete(name);
    });
}



function getCurrentDisplay(window) {
    if (!window || window.isDestroyed()) return screen.getPrimaryDisplay();

    const windowBounds = window.getBounds();
    const windowCenter = {
        x: windowBounds.x + windowBounds.width / 2,
        y: windowBounds.y + windowBounds.height / 2,
    };

    return screen.getDisplayNearestPoint(windowCenter);
}



function createWindows() {
    setupTray();
    const HEADER_HEIGHT        = 47;
    const DEFAULT_WINDOW_WIDTH = 460;

    const primaryDisplay = screen.getPrimaryDisplay();
    const { y: workAreaY, width: screenWidth } = primaryDisplay.workArea;

    const initialX = Math.round((screenWidth - DEFAULT_WINDOW_WIDTH) / 2);
    const initialY = workAreaY + 21;
        
    const header = new BrowserWindow({
        show: false,
        width: DEFAULT_WINDOW_WIDTH,
        height: HEADER_HEIGHT,
        x: initialX,
        y: initialY,
        frame: false,
        transparent: true,
        backgroundColor: '#00000000',
        thickFrame: false,
        maximizable: false,
        vibrancy: false,
        hasShadow: false,
        alwaysOnTop: true,
        skipTaskbar: true,
        hiddenInMissionControl: true,
        resizable: false,
        focusable: true,
        acceptFirstMouse: true,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, '../preload.js'),
            backgroundThrottling: false,
            webSecurity: true,
            enableRemoteModule: false,
            // Ensure proper rendering and prevent pixelation
            experimentalFeatures: false,
        },
        // Prevent pixelation and ensure proper rendering
        useContentSize: true,
        disableAutoHideCursor: true,
    });
    if (process.platform === 'darwin') {
        header.setWindowButtonVisibility(false);
    }
    const headerLoadOptions = {};
    if (!shouldUseLiquidGlass) {
        header.loadFile(path.join(__dirname, '../ui/app/header.html'), headerLoadOptions);
    }
    else {
        headerLoadOptions.query = { glass: 'true' };
        header.loadFile(path.join(__dirname, '../ui/app/header.html'), headerLoadOptions);
        header.webContents.once('did-finish-load', () => {
            const viewId = liquidGlass.addView(header.getNativeWindowHandle());
            if (viewId !== -1) {
                liquidGlass.unstable_setVariant(viewId, liquidGlass.GlassMaterialVariant.bubbles);
                // liquidGlass.unstable_setScrim(viewId, 1); 
                // liquidGlass.unstable_setSubdued(viewId, 1);
            }
        });
    }
    registerWindow('header', header, { width: DEFAULT_WINDOW_WIDTH, height: HEADER_HEIGHT });
    layoutManager = new WindowLayoutManager(windowPool);
    movementManager = new SmoothMovementManager(windowPool);


    header.on('will-move', () => movementManager.cancelAnimation(header));
    header.on('move', () => {
        if (!movementManager.animationTimers.has(header)) updateChildWindowLayouts(false);
    });

    header.webContents.once('dom-ready', () => {
        shortcutsService.initialize(windowPool);
        shortcutsService.registerShortcuts();
    });

    setupIpcHandlers(windowPool, layoutManager);
    setupWindowController(windowPool, layoutManager, movementManager);

    if (currentHeaderState === 'main') {
        preloadFeatureWindows();
    }

    header.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    
    // Open DevTools in development
    if (shouldOpenDevTools()) {
        header.webContents.openDevTools({ mode: 'detach' });
    }

    header.on('focus', () => {
        console.log('[WindowManager] Header gained focus');
    });

    header.on('blur', () => {
        console.log('[WindowManager] Header lost focus');
    });

    header.webContents.on('before-input-event', (event, input) => {
        if (input.type === 'mouseDown') {
            const target = input.target;
            if (target && (target.includes('input') || target.includes('apikey'))) {
                header.focus();
            }
        }

        if (input.type === 'keyDown') {
            const target = String(input.target || '').toLowerCase();
            const isTypingTarget = target.includes('input') || target.includes('textarea') || target.includes('contenteditable');
            if (isTypingTarget) return;

            const isModifierPressed = process.platform === 'darwin' ? input.meta : input.control;
            const key = String(input.key || '').toLowerCase();
            const code = String(input.code || '').toLowerCase();
            const isBackslashKey = key === '\\' || key === 'backslash' || code === 'backslash';

            if (currentHeaderState === 'main' && isModifierPressed && input.shift && !input.alt &&
                (code === 'arrowleft' || code === 'arrowright')) {
                event.preventDefault();
                internalBridge.emit('window:moveToEdge', { direction: code === 'arrowleft' ? 'left' : 'right' });
                return;
            }

            if (isModifierPressed && !input.shift && !input.alt && isBackslashKey) {
                event.preventDefault();
                shortcutsService.toggleVisibilityShortcut().catch((error) => {
                    console.error('[WindowManager] Ctrl/Cmd+\\ fallback toggle failed:', error?.message || error);
                });
            }
        }
    });

    header.on('resize', () => updateChildWindowLayouts(false));

    return windowPool;
}


function setupIpcHandlers(windowPool, layoutManager) {
    screen.on('display-added', (event, newDisplay) => {
        console.log('[Display] New display added:', newDisplay.id);
    });

    screen.on('display-removed', (event, oldDisplay) => {
        console.log('[Display] Display removed:', oldDisplay.id);
        const header = windowPool.get('header');

        if (header && getCurrentDisplay(header).id === oldDisplay.id) {
            const primaryDisplay = screen.getPrimaryDisplay();
            const newPosition = layoutManager.calculateNewPositionForDisplay(header, primaryDisplay.id);
            if (newPosition) {
                // 복구 상황이므로 애니메이션 없이 즉시 이동
                setPanelBounds(header, { ...panelBounds(header), ...newPosition });
                updateChildWindowLayouts(false);
            }
        }
    });

    screen.on('display-metrics-changed', (event, display, changedMetrics) => {
        // 레이아웃 업데이트 함수를 새 버전으로 호출
        updateChildWindowLayouts(false);
    });
}


const handleHeaderStateChanged = (state) => {
    console.log(`[WindowManager] Header state changed to: ${state}`);
    currentHeaderState = state;
    const header = windowPool.get('header');
    header.currentHeaderState = state;
    if (!header.initialized) {
        header.initialized = true;
        const background = state === 'main' && process.argv.includes('--background');
        shortcutsService.allWindowVisibility = !background;
        if (!background) header.show();
    }

    if (state === 'main') {
        preloadFeatureWindows();
        if (pendingControls) restoreControls();
    } else {         // 'apikey' | 'permission'
        destroyFeatureWindows();
    }
    internalBridge.emit('reregister-shortcuts');
};


function startPointerDrag(win, anchor) {
    movementManager?.cancelAnimation(win);
    return beginPanelDrag(win, anchor);
}

module.exports = {
    startPointerDrag,
    createWindows,
    windowPool,
    toggleContentProtection,
    resizeHeaderWindow,
    getContentProtectionStatus,
    showSettingsWindow,
    restoreControls,
    hideSettingsWindow,
    openLoginPage,
    moveWindowStep,
    handleHeaderStateChanged,
    handleHeaderAnimationFinished,
    adjustWindowHeight,
    ensureFeatureWindow,
};
