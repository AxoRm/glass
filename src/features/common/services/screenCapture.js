const { desktopCapturer, nativeImage, screen, systemPreferences } = require('electron');
const { capture } = require('../../../window/contentProtection');
const { maskRegions } = require('./screenMask');

function displays() {
    return screen.getAllDisplays().map(({ id, label }, index) => ({ id: String(id), name: label || 'Display ' + (index + 1) }));
}

async function captureScreen(displayId, sample = false) {
    if (process.platform === 'darwin' && systemPreferences.getMediaAccessStatus('screen') === 'denied') {
        throw new Error('Allow Screen Recording for Glass in System Settings, then reopen Glass.');
    }
    const available = screen.getAllDisplays();
    const id = displayId || String(screen.getPrimaryDisplay().id);
    const display = available.find(d => String(d.id) === id);
    if (!display) throw new Error('Display disconnected. Choose an available display.');
    const { image: sources, regions } = await capture(() => desktopCapturer.getSources({
        types: ['screen'], thumbnailSize: { width: 1920, height: 1080 },
    }));
    const source = sources.find(s => s.display_id === id)
        || (sources.length === 1 && !sources[0].display_id && (!displayId || available.length === 1) ? sources[0] : null);
    if (!source || source.thumbnail.isEmpty()) throw new Error('Screen capture unavailable. Check permissions and the selected display.');
    let image = source.thumbnail;
    if (regions.length) {
        const pixels = image.toBitmap();
        maskRegions(pixels, image.getSize(), display.bounds, regions);
        image = nativeImage.createFromBitmap(pixels, image.getSize());
    }
    for (const width of [1920, 1440, 1080, 800]) {
        if (image.getSize().width > width) image = image.resize({ width, quality: 'best' });
        const base64 = image.toJPEG(78).toString('base64');
        if (base64.length <= 640000) {
            const frame = { base64, displayId: source.display_id || id, ...image.getSize() };
            if (sample) {
                const size = { width: 160, height: 90 };
                frame.sample = image.resize({ ...size, quality: 'good' }).toBitmap();
                maskRegions(frame.sample, size, display.bounds, regions, true);
                const detailSize = { width: 480, height: 270 };
                frame.detail = image.resize({ ...detailSize, quality: 'good' }).toBitmap();
                maskRegions(frame.detail, detailSize, display.bounds, regions, true);
                frame.bitmap = () => image.toBitmap();
            }
            return frame;
        }
    }
    throw new Error('The screenshot is too large. Try a smaller display.');
}

function primaryId() {
    return String(screen.getPrimaryDisplay().id);
}

module.exports = { captureScreen, displays, primaryId };
