const { desktopCapturer, screen, systemPreferences } = require('electron');

function displays() {
    return screen.getAllDisplays().map(({ id, label }, index) => ({ id: String(id), name: label || 'Display ' + (index + 1) }));
}

async function captureScreen(displayId, sample = false) {
    if (process.platform === 'darwin' && systemPreferences.getMediaAccessStatus('screen') === 'denied') {
        throw new Error('Allow Screen Recording for Glass in System Settings, then reopen Glass.');
    }
    const available = displays();
    const id = displayId || String(screen.getPrimaryDisplay().id);
    if (!available.some(d => d.id === id)) throw new Error('Display disconnected. Choose an available display.');
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1920, height: 1080 } });
    const source = sources.find(s => s.display_id === id)
        || (sources.length === 1 && !sources[0].display_id && (!displayId || available.length === 1) ? sources[0] : null);
    if (!source || source.thumbnail.isEmpty()) throw new Error('Screen capture unavailable. Check permissions and the selected display.');
    let image = source.thumbnail;
    for (const width of [1920, 1440, 1080, 800]) {
        if (image.getSize().width > width) image = image.resize({ width, quality: 'best' });
        const base64 = image.toJPEG(78).toString('base64');
        if (base64.length <= 640000) return { base64, displayId: source.display_id || id, ...image.getSize(),
            ...(sample ? { sample: image.resize({ width: 160, height: 90, quality: 'good' }).toBitmap(),
                bitmap: () => image.toBitmap() } : {}) };
    }
    throw new Error('The screenshot is too large. Try a smaller display.');
}

function primaryId() {
    return String(screen.getPrimaryDisplay().id);
}

module.exports = { captureScreen, displays, primaryId };
