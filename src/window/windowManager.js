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

let isContentProtectionOn = true;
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

function registerWindow(name, win) {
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

async function ensureFeatureWindow(name) {
    if (!processSettings.panelNames.includes(name) || currentHeaderState !== 'main' || !windowPool.get('header')?.isVisible()) return null;
    createFeatureWindows(windowPool.get('header'), [name]);
    const win = windowPool.get(name);
    if (!win || win.isDestroyed()) return null;
    panelResources.cancel(name);
    win.requestedVisible = true;
    if (!await win.loaded || win.isDestroyed() || !win.requestedVisible || !windowPool.get('header')?.isVisible()) return null;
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

let tray;
function setupTray() {
    if (tray) return;
    const { Tray, Menu } = require('electron');
    const icon = nativeImage.createFromDataURL(appearance.getSettings().iconDataUrl);
    tray = new Tray(icon.resize({ width: 20, height: 20 }));
    const listen = require('../features/listen/listenService');
    let active = false;
    let source;
    let muted = {};
    const update = () => {
        const { name } = appearance.getSettings();
        const label = process.platform === 'darwin' ? name : name.replace(/&/g, '&&');
        const status = [muted.mic && 'Mic off', muted.system && 'System audio off'].filter(Boolean);
        tray.setToolTip(active ? [name, 'Listen', ...status].join(' · ') : name);
        tray.setContextMenu(Menu.buildFromTemplate([
            { label, enabled: false },
            { type: 'separator' },
            { label: `Show ${label}`, click: () => shortcutsService.toggleAllWindowsVisibility(true) },
            { label: `Hide ${label}`, click: () => shortcutsService.toggleAllWindowsVisibility(false) },
            { label: 'Instructions', click: openLoginPage },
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
    internalBridge.on('tray:appearance-changed', () => {
        const image = nativeImage.createFromDataURL(appearance.getSettings().iconDataUrl);
        tray.setImage(image.resize({ width: 20, height: 20 }));
        update();
    });
    update();
    tray.on('click', () => shortcutsService.toggleAllWindowsVisibility());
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

const getHeaderPosition = () => {
    return new Promise((resolve) => {
        internalBridge.emit('window:getHeaderPosition', (position) => {
            resolve(position);
        });
    });
};

const moveHeaderTo = (newX, newY) => {
    internalBridge.emit('window:moveHeaderTo', { newX, newY });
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
    
            const futureHeaderBounds = { ...header.getBounds(), ...newHeaderPosition };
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

        const newHeaderBounds = layoutManager.calculateHeaderResize(header, { width, height });
        
        header.setBounds(newHeaderBounds);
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
    internalBridge.on('window:getHeaderPosition', (reply) => {
        const header = windowPool.get('header');
        if (header && !header.isDestroyed()) {
            reply(header.getBounds());
        } else {
            reply({ x: 0, y: 0, width: 0, height: 0 });
        }
    });
    internalBridge.on('window:moveHeaderTo', ({ newX, newY }) => {
        const header = windowPool.get('header');
        if (header) {
            const newPosition = layoutManager.calculateClampedPosition(header, { x: newX, y: newY });
            header.setPosition(newPosition.x, newPosition.y);
        }
    });
    internalBridge.on('window:adjustWindowHeight', ({ winName, targetHeight }) => {
        console.log(`[Layout Debug] adjustWindowHeight: targetHeight=${targetHeight}`);
        const senderWindow = windowPool.get(winName);
        if (senderWindow && !senderWindow.isDestroyed() && Number.isFinite(targetHeight)) {
            const bounds = layoutManager.calculateWindowHeightAdjustment(senderWindow, Math.ceil(targetHeight));
            if (Math.abs(senderWindow.getBounds().height - bounds.height) < 3) return;
            senderWindow.setBounds(bounds);
            updateChildWindowLayouts(false);
        }
    });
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
  
    lastVisibleWindows.forEach(name => {
      const win = windowPool.get(name);
      if (win && !win.isDestroyed())
        win.show();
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

    const disableClicks = (selectedWindow) => {
        for (const [name, win] of windowPool) {
            if (win !== selectedWindow && !win.isDestroyed()) {
                win.setIgnoreMouseEvents(true, { forward: true });
            }
        }
    };

    const restoreClicks = () => {
        shortcutsService.applyClickThroughStateToAllWindows();
    };

    if (name === 'settings') {
        if (!win.readyForSettings) {
            win.showWhenReady = shouldBeVisible;
            return;
        }
        if (shouldBeVisible) {
            const position = layoutManager.calculateSettingsWindowPosition();
            if (position) win.setBounds(position);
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
            if (newBounds) win.setBounds(newBounds);
            
            if (process.platform === 'darwin') {
                win.setAlwaysOnTop(true, 'screen-saver');
            } else {
                win.setAlwaysOnTop(true);
            }
            // globalShortcut.unregisterAll();
            disableClicks(win);
            win.setIgnoreMouseEvents(false);
            win.show();
        } else {
            if (process.platform === 'darwin') {
                win.setAlwaysOnTop(false, 'screen-saver');
            } else {
                win.setAlwaysOnTop(false);
            }
            restoreClicks();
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
        if (shouldBeVisible && layout[name]) win.show();
    }
}


const setContentProtection = (status) => {
    isContentProtectionOn = status;
    console.log(`[Protection] Content protection toggled to: ${isContentProtectionOn}`);
    windowPool.forEach(win => {
        if (win && !win.isDestroyed()) {
            win.setContentProtection(isContentProtectionOn);
        }
    });
};

const getContentProtectionStatus = () => isContentProtectionOn;

const toggleContentProtection = () => {
    const newStatus = !getContentProtectionStatus();
    setContentProtection(newStatus);
    return newStatus;
};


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
                const listen = new BrowserWindow({
                    ...commonChildOptions, width:428, height:456, minWidth:400,maxWidth:900,
                    maxHeight:900,
                });
                listen.setContentProtection(isContentProtectionOn);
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
                registerWindow('listen', listen);
                shortcutsService.applyClickThroughStateToWindow(listen);
                break;
            }

            // ask
            case 'ask': {
                const ask = new BrowserWindow({ ...commonChildOptions, width:600, height:64 });
                ask.setContentProtection(isContentProtectionOn);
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
                registerWindow('ask', ask);
                shortcutsService.applyClickThroughStateToWindow(ask);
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
                settings.setContentProtection(isContentProtectionOn);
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
                shortcutsService.applyClickThroughStateToWindow(settings);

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

                shortcutEditor.setContentProtection(isContentProtectionOn);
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
                shortcutsService.applyClickThroughStateToWindow(shortcutEditor);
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
    registerWindow('header', header);
    shortcutsService.applyClickThroughStateToWindow(header);
    layoutManager = new WindowLayoutManager(windowPool);
    movementManager = new SmoothMovementManager(windowPool);


    header.on('moved', () => {
        if (movementManager.isAnimating) {
            return;
        }
        updateChildWindowLayouts(false);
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

    header.setContentProtection(isContentProtectionOn);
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

            if (isModifierPressed && !input.shift && !input.alt && isBackslashKey) {
                event.preventDefault();
                shortcutsService.toggleAllWindowsVisibility().catch((error) => {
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
                header.setPosition(newPosition.x, newPosition.y, false);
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
    } else {         // 'apikey' | 'permission'
        destroyFeatureWindows();
    }
    internalBridge.emit('reregister-shortcuts');
};


module.exports = {
    createWindows,
    windowPool,
    toggleContentProtection,
    resizeHeaderWindow,
    getContentProtectionStatus,
    showSettingsWindow,
    hideSettingsWindow,
    openLoginPage,
    moveWindowStep,
    handleHeaderStateChanged,
    handleHeaderAnimationFinished,
    getHeaderPosition,
    moveHeaderTo,
    adjustWindowHeight,
    ensureFeatureWindow,
};
