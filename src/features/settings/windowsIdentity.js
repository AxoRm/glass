const { app, nativeImage } = require('electron');
const fs = require('original-fs');
const fsp = fs.promises;
const path = require('node:path');
const { createHash } = require('node:crypto');

const manifestName = 'glass-identity.json';
let preparing = false;

function sourceExecutable() {
    try {
        const manifest = JSON.parse(fs.readFileSync(path.join(path.dirname(process.execPath), manifestName), 'utf8'));
        return typeof manifest.sourceExe === 'string' && fs.existsSync(manifest.sourceExe) ? manifest.sourceExe : process.execPath;
    } catch {
        return process.execPath;
    }
}

function stateFile() {
    return path.join(app.getPath('userData'), 'glass-windows-identity.json');
}

function fingerprint(settings, sourceExe = sourceExecutable()) {
    const resources = fs.statSync(path.join(path.dirname(sourceExe), 'resources', 'app.asar'));
    return createHash('sha256').update(JSON.stringify([
        settings.name, settings.iconDataUrl, app.getVersion(), resources.size, Math.floor(resources.mtimeMs / 1000),
    ])).digest('hex').slice(0, 24);
}

function readState() {
    try { return JSON.parse(fs.readFileSync(stateFile(), 'utf8')); } catch { return {}; }
}

function getStatus(settings) {
    if (process.platform !== 'win32' || !app.isPackaged) return { supported: false, pending: false };
    try {
        const state = readState();
        const current = path.resolve(process.execPath).toLowerCase();
        return { supported: true, pending: state.key !== fingerprint(settings) || current !== state.exePath?.toLowerCase() };
    } catch {
        return { supported: true, pending: true };
    }
}

function executableName(name) {
    const clean = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/g, '').slice(0, 64) || 'Glass';
    return /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(clean) ? '_' + clean : clean;
}

function pngToIco(png, size = 64) {
    const header = Buffer.alloc(22);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(1, 4);
    header[6] = size === 256 ? 0 : size;
    header[7] = header[6];
    header.writeUInt16LE(1, 10);
    header.writeUInt16LE(32, 12);
    header.writeUInt32LE(png.length, 14);
    header.writeUInt32LE(22, 18);
    return Buffer.concat([header, png]);
}

async function copyRuntime(from, to) {
    const info = await fsp.stat(from);
    if (info.isDirectory()) {
        await fsp.mkdir(to, { recursive: true });
        for (const name of await fsp.readdir(from)) await copyRuntime(path.join(from, name), path.join(to, name));
    } else {
        await fsp.copyFile(from, to);
        await fsp.utimes(to, info.atime, info.mtime);
    }
}

async function prepare(settings) {
    const sourceExe = sourceExecutable();
    const key = fingerprint(settings, sourceExe);
    const root = path.join(app.getPath('userData'), 'windows-appearance', key);
    const exePath = path.join(root, executableName(settings.name) + '.exe');
    const previous = readState();
    if (previous.key === key && previous.exePath === exePath && fs.existsSync(exePath)) return exePath;
    await fsp.mkdir(root, { recursive: true });
    const sourceRoot = path.dirname(sourceExe);
    for (const entry of await fsp.readdir(sourceRoot, { withFileTypes: true })) {
        if (entry.name === path.basename(sourceExe) || entry.name === manifestName || /\.exe$/i.test(entry.name)) continue;
        const from = path.join(sourceRoot, entry.name);
        const to = path.join(root, entry.name);
        await copyRuntime(from, to);
    }
    const image = nativeImage.createFromDataURL(settings.iconDataUrl).resize({ width: 64, height: 64 });
    if (image.isEmpty()) throw new Error('Choose a valid application icon.');
    const { NtExecutable, NtExecutableResource, Resource, Data } = require('resedit');
    const executable = NtExecutable.from(await fsp.readFile(sourceExe));
    const resources = NtExecutableResource.from(executable);
    for (const version of Resource.VersionInfo.fromEntries(resources.entries)) {
        for (const language of version.getAllLanguagesForStringValues()) {
            version.setStringValues(language, {
                ProductName: settings.name, FileDescription: settings.name,
                InternalName: settings.name, OriginalFilename: path.basename(exePath),
            });
        }
        version.outputToResourceEntries(resources.entries);
    }
    const icons = Data.IconFile.from(pngToIco(image.toPNG())).icons.map(icon => icon.data);
    for (const group of Resource.IconGroupEntry.fromEntries(resources.entries)) {
        Resource.IconGroupEntry.replaceIconsForResource(resources.entries, group.id, group.lang, icons);
    }
    resources.outputResource(executable);
    await fsp.writeFile(exePath, Buffer.from(executable.generate()));
    await fsp.writeFile(path.join(root, manifestName), JSON.stringify({ sourceExe }));
    const temporary = stateFile() + '.tmp';
    await fsp.writeFile(temporary, JSON.stringify({ key, exePath }));
    await fsp.rename(temporary, stateFile());
    return exePath;
}

function relaunch(exePath) {
    const args = process.argv.slice(1).filter(arg => !arg.startsWith('--user-data-dir=') && !arg.startsWith('pickleglass://'));
    args.push('--user-data-dir=' + app.getPath('userData'));
    app.relaunch({ execPath: exePath, args });
}

function redirectIfPrepared(settings) {
    if (process.platform !== 'win32' || !app.isPackaged) return false;
    try {
        const state = readState();
        if (state.key !== fingerprint(settings) || !fs.existsSync(state.exePath) ||
            path.resolve(process.execPath).toLowerCase() === state.exePath.toLowerCase()) return false;
        relaunch(state.exePath);
        app.exit(0);
        return true;
    } catch {
        return false;
    }
}

async function apply(settings) {
    if (process.platform !== 'win32' || !app.isPackaged) {
        return { success: false, error: 'Use a packaged Windows build to change the process name and icon.' };
    }
    if (preparing) return { success: false, error: 'Already preparing the Windows appearance.' };
    preparing = true;
    try {
        const exePath = await prepare(settings);
        relaunch(exePath);
        setTimeout(() => app.quit(), 250);
        return { success: true };
    } catch (error) {
        console.error('[Appearance] Could not prepare Windows executable:', error.message);
        return { success: false, error: 'Could not apply the Windows appearance. Your current app is still running. Try again.' };
    } finally {
        preparing = false;
    }
}

module.exports = { getStatus, apply, prepare, redirectIfPrepared, executableName, pngToIco };
