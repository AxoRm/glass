const { EventEmitter } = require('events');
const { execFile } = require('child_process');
const { promisify } = require('util');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { DOWNLOAD_CHECKSUMS } = require('../config/checksums');


const fsPromises = fs.promises;

class WhisperService extends EventEmitter {
    constructor() {
        super();
        this.serviceName = 'WhisperService';
        
        // 경로 및 디렉토리
        this.directory = path.join(os.homedir(), '.glass', 'whisper');
        this.whisperPath = path.join(this.directory, 'bin', process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli');
        this.modelsDir = path.join(this.directory, 'models');
        this.tempDir = null;
        this.invalid = new Set();
        
        // 설치 상태
        this.installState = {
            isInstalled: false,
            isInitialized: false
        };
        
        // 사용 가능한 모델
        this.availableModels = {
            'whisper-tiny': { name: 'Tiny', size: '78 MB' },
            'whisper-base': { name: 'Base', size: '148 MB' },
            'whisper-small': { name: 'Small', size: '488 MB' },
            'whisper-medium': { name: 'Medium', size: '1.53 GB' },
        };
    }


    // Base class methods integration
    getPlatform() {
        return process.platform;
    }

    async checkCommand(command) {
        try {
            const platform = this.getPlatform();
            const checkCmd = platform === 'win32' ? 'where' : 'which';
            const { stdout } = await promisify(execFile)(checkCmd, [command], { windowsHide: true, timeout: 5000 });
            return stdout.trim();
        } catch (error) {
            return null;
        }
    }

    async waitForService(checkFn, maxAttempts = 30, delayMs = 1000) {
        for (let i = 0; i < maxAttempts; i++) {
            if (await checkFn()) {
                console.log(`[${this.serviceName}] Service is ready`);
                return true;
            }
            await new Promise(resolve => setTimeout(resolve, delayMs));
        }
        throw new Error(`${this.serviceName} service failed to start within timeout`);
    }

    async downloadFile(url, destination, { onProgress } = {}) {
        const { pipeline } = require('node:stream/promises');
        const response = await require('node-fetch')(url, {
            signal: AbortSignal.timeout(1800000), headers: { 'User-Agent': 'Glass-App' },
        });
        if (!response.ok) throw new Error('Download failed (HTTP ' + response.status + ')');
        const size = Number(response.headers.get('content-length'));
        let bytes = 0;
        let progress = 0;
        response.body.on('data', chunk => {
            bytes += chunk.length;
            const next = Math.round(bytes * 100 / size);
            if (size > 0 && next > progress) onProgress?.(progress = next);
        });
        await pipeline(response.body, fs.createWriteStream(destination, { mode: 0o600 }));
        return { success: true, size: bytes };
    }

    async downloadWithRetry(url, destination, options = {}) {
        const { 
            maxRetries = 3, 
            retryDelay = 1000, 
            expectedChecksum = null,
            modelId = null,
            ...downloadOptions 
        } = options;
        
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                const result = await this.downloadFile(url, destination, { 
                    ...downloadOptions, 
                    modelId 
                });
                
                if (expectedChecksum) {
                    const isValid = await this.verifyChecksum(destination, expectedChecksum);
                    if (!isValid) {
                        fs.unlinkSync(destination);
                        throw new Error('Checksum verification failed');
                    }
                    console.log(`[${this.serviceName}] Checksum verified successfully`);
                }
                
                return result;
            } catch (error) {
                if (attempt === maxRetries) {
                    throw error;
                }
                
                console.log(`Download attempt ${attempt} failed, retrying in ${retryDelay}ms...`);
                await new Promise(resolve => setTimeout(resolve, retryDelay * attempt));
            }
        }
    }

    async verifyChecksum(filePath, expectedChecksum) {
        return new Promise((resolve, reject) => {
            const hash = crypto.createHash('sha256');
            const stream = fs.createReadStream(filePath);
            
            stream.on('data', (data) => hash.update(data));
            stream.on('end', () => {
                const fileChecksum = hash.digest('hex');
                console.log(`[${this.serviceName}] File checksum: ${fileChecksum}`);
                console.log(`[${this.serviceName}] Expected checksum: ${expectedChecksum}`);
                resolve(fileChecksum === expectedChecksum);
            });
            stream.on('error', reject);
        });
    }

    async autoInstall() {
        return this.initialize();
    }

    async shutdown(force = false) {
        console.log(`[${this.serviceName}] Starting ${force ? 'forced' : 'graceful'} shutdown...`);
        
        const isRunning = await this.isServiceRunning();
        if (!isRunning) {
            console.log(`[${this.serviceName}] Service not running, nothing to shutdown`);
            return true;
        }

        const platform = this.getPlatform();
        
        try {
            switch(platform) {
                case 'darwin':
                    return await this.shutdownMacOS(force);
                case 'win32':
                    return await this.shutdownWindows(force);
                case 'linux':
                    return await this.shutdownLinux(force);
                default:
                    console.warn(`[${this.serviceName}] Unsupported platform for shutdown: ${platform}`);
                    return false;
            }
        } catch (error) {
            console.error(`[${this.serviceName}] Error during shutdown:`, error);
            return false;
        }
    }

    async initialize(allowInstall = true) {
        if (this.installState.isInitialized) return;
        if (this.starting) return this.starting;
        this.starting = (async () => {
            this.tempDir = path.join(this.directory, 'temp');
            await this.ensureDirectories();
            await this.ensureWhisperBinary(allowInstall);
            this.installState.isInitialized = true;
        })().finally(() => { this.starting = null; });
        return this.starting;
    }

    async ensureDirectories() {
        await fsPromises.mkdir(this.modelsDir, { recursive: true });
        await fsPromises.mkdir(this.tempDir, { recursive: true });
        await fsPromises.mkdir(path.dirname(this.whisperPath), { recursive: true });
    }

    async cleanup() {
        this.installState.isInitialized = false;
    }

    async findCli() {
        const candidates = [this.whisperPath, '/opt/homebrew/bin/whisper-cli', '/usr/local/bin/whisper-cli'];
        const command = await this.checkCommand('whisper-cli');
        if (command) candidates.push(...command.split(/\r?\n/));
        for (const file of candidates) {
            if (!path.isAbsolute(file) || !fs.existsSync(file)) continue;
            try {
                const { stdout, stderr } = await promisify(execFile)(file, ['--help'], { windowsHide: true, timeout: 5000 });
                if (/--no-timestamps/.test(stdout + stderr)) return file;
            } catch {}
        }
        return null;
    }

    async ensureWhisperBinary(allowInstall) {
        let file = await this.findCli();
        if (!file && allowInstall && process.platform === 'win32' && process.arch === 'x64') {
            await this.installWindows();
            file = await this.findCli();
        }
        if (!file) throw new Error(process.platform === 'darwin'
            ? 'Run brew install whisper.cpp, then try again.'
            : process.platform === 'win32' ? 'Download Whisper in Settings → Local to install whisper-cli.'
                : 'Install whisper.cpp and put whisper-cli on your PATH, then try again.');
        this.whisperPath = file;
    }

    async ensureModelAvailable(modelId, allowInstall = true) {
        if (!Object.hasOwn(this.availableModels, modelId)) throw new Error('Choose a supported Whisper model.');
        await this.initialize(allowInstall);
        const file = await this.getModelPath(modelId);
        if (await this.validFile(modelId, file)) return;
        if (!allowInstall) throw new Error('Download the speech model in Settings → Local before starting.');
        await this.downloadModel(modelId);
    }

    async validFile(modelId, file) {
        try {
            const { size, mtimeMs } = await fsPromises.stat(file);
            const key = file + ':' + size + ':' + mtimeMs;
            if (this.verified?.has(key)) return true;
            if (!await this.verifyChecksum(file, DOWNLOAD_CHECKSUMS.whisper.models[modelId].sha256)) return false;
            (this.verified ??= new Set()).add(key);
            return true;
        } catch { return false; }
    }

    async downloadModel(modelId) {
        if (!Object.hasOwn(this.availableModels, modelId)) throw new Error('Choose a supported Whisper model.');
        await this.initialize();
        if (this.downloading) throw new Error('A speech model download is already running.');
        const file = await this.getModelPath(modelId);
        const partial = file + '.' + crypto.randomUUID() + '.part';
        const { url, sha256 } = DOWNLOAD_CHECKSUMS.whisper.models[modelId];
        this.downloading = true;
        try {
            await this.downloadWithRetry(url, partial, { modelId, expectedChecksum: sha256,
                onProgress: progress => this.emit('install-progress', { model: modelId, progress }) });
            await fsPromises.rename(partial, file);
            this.invalid.delete(modelId);
            this.emit('model-download-complete', { modelId });
        } finally {
            this.downloading = false;
            await fsPromises.unlink(partial).catch(() => {});
        }
    }

    async handleDownloadModel(modelId) {
        try {
            console.log(`[WhisperService] Handling download for model: ${modelId}`);

            if (!this.installState.isInitialized) {
                await this.initialize();
            }

            await this.ensureModelAvailable(modelId);
            
            return { success: true };
        } catch (error) {
            console.error(`[WhisperService] Failed to handle download for model ${modelId}:`, error);
            return { success: false, error: error.message };
        }
    }

    async handleGetInstalledModels() {
        return { success: true, models: await this.getInstalledModels() };
    }

    async getModelPath(modelId) {
        if (!Object.hasOwn(this.availableModels, modelId)) throw new Error('Choose a supported Whisper model.');
        return path.join(this.modelsDir, modelId + '.bin');
    }

    async getWhisperPath() {
        return this.whisperPath;
    }

    async saveAudioToTemp(audioBuffer, sessionId = '') {
        const timestamp = Date.now();
        const random = Math.random().toString(36).substr(2, 6);
        const sessionPrefix = sessionId ? `${sessionId}_` : '';
        const tempFile = path.join(this.tempDir, `audio_${sessionPrefix}${timestamp}_${random}.wav`);
        
        const wavHeader = this.createWavHeader(audioBuffer.length);
        const wavBuffer = Buffer.concat([wavHeader, audioBuffer]);
        
        await fsPromises.writeFile(tempFile, wavBuffer, { mode: 0o600 });
        return tempFile;
    }

    createWavHeader(dataSize) {
        const header = Buffer.alloc(44);
        const sampleRate = 16000;
        const numChannels = 1;
        const bitsPerSample = 16;
        
        header.write('RIFF', 0);
        header.writeUInt32LE(36 + dataSize, 4);
        header.write('WAVE', 8);
        header.write('fmt ', 12);
        header.writeUInt32LE(16, 16);
        header.writeUInt16LE(1, 20);
        header.writeUInt16LE(numChannels, 22);
        header.writeUInt32LE(sampleRate, 24);
        header.writeUInt32LE(sampleRate * numChannels * bitsPerSample / 8, 28);
        header.writeUInt16LE(numChannels * bitsPerSample / 8, 32);
        header.writeUInt16LE(bitsPerSample, 34);
        header.write('data', 36);
        header.writeUInt32LE(dataSize, 40);
        
        return header;
    }

    async cleanupTempFile(filePath) {
        if (!filePath || typeof filePath !== 'string') {
            console.warn('[WhisperService] Invalid file path for cleanup:', filePath);
            return;
        }

        const filesToCleanup = [
            filePath,
            filePath.replace('.wav', '.txt'),
            filePath.replace('.wav', '.json')
        ];

        for (const file of filesToCleanup) {
            try {
                // Check if file exists before attempting to delete
                await fsPromises.access(file, fs.constants.F_OK);
                await fsPromises.unlink(file);
                console.log(`[WhisperService] Cleaned up: ${file}`);
            } catch (error) {
                // File doesn't exist or already deleted - this is normal
                if (error.code !== 'ENOENT') {
                    console.warn(`[WhisperService] Failed to cleanup ${file}:`, error.message);
                }
            }
        }
    }

    async getInstalledModels(verify = false) {
        return Promise.all(Object.entries(this.availableModels).map(async ([id, entry]) => {
            const file = await this.getModelPath(id);
            const installed = await fsPromises.stat(file).then(stat => stat.isFile() && stat.size > 0, () => false);
            if (verify && installed) {
                if (await this.validFile(id, file)) this.invalid.delete(id);
                else this.invalid.add(id);
            }
            return { id, name: 'Whisper ' + entry.name, size: entry.size, installed: installed && !this.invalid.has(id) };
        }));
    }

    async isServiceRunning() {
        return this.installState.isInitialized;
    }

    async startService() {
        if (!this.installState.isInitialized) {
            await this.initialize();
        }
        return true;
    }

    async stopService() {
        return true;
    }

    async isInstalled() {
        return this.installState.isInitialized || Boolean(await this.findCli());
    }

    async installWindows() {
        const extract = require('extract-zip');
        const { url, sha256 } = DOWNLOAD_CHECKSUMS.whisper.binaries['v1.7.6'].windows;
        const dir = await fsPromises.mkdtemp(path.join(this.tempDir, 'install-'));
        const archive = path.join(dir, 'whisper.zip');
        try {
            await this.downloadWithRetry(url, archive, { expectedChecksum: sha256 });
            await extract(archive, { dir });
            const binaries = path.join(dir, 'Release');
            for (const name of ['ggml-base.dll', 'ggml-cpu.dll', 'ggml.dll', 'whisper.dll', 'whisper-cli.exe']) {
                await fsPromises.copyFile(path.join(binaries, name), path.join(this.directory, 'bin', name));
            }
        } finally {
            await fsPromises.rm(dir, { recursive: true, force: true });
        }
    }

    async installMacOS() {
        return this.initialize(false);
    }

    async installLinux() {
        return this.initialize(false);
    }

    async shutdownMacOS(force) {
        return true;
    }

    async shutdownWindows(force) {
        return true;
    }

    async shutdownLinux(force) {
        return true;
    }
}

// verify installation
WhisperService.prototype.verifyInstallation = async function() {
    try {
        console.log('[WhisperService] Verifying installation...');
        
        // 1. check binary
        if (!this.whisperPath) {
            return { success: false, error: 'Whisper binary path not set' };
        }
        
        try {
            await fsPromises.access(this.whisperPath, fs.constants.X_OK);
        } catch (error) {
            return { success: false, error: 'Whisper binary not executable' };
        }
        
        // 2. check version
        try {
            const { stdout, stderr } = await promisify(execFile)(this.whisperPath, ['--help'], { windowsHide: true });
            if (!(stdout + stderr).includes('--no-timestamps')) {
                return { success: false, error: 'Invalid whisper binary' };
            }
        } catch (error) {
            return { success: false, error: 'Whisper binary not responding' };
        }
        
        // 3. check directories
        try {
            await fsPromises.access(this.modelsDir, fs.constants.W_OK);
            await fsPromises.access(this.tempDir, fs.constants.W_OK);
        } catch (error) {
            return { success: false, error: 'Required directories not accessible' };
        }
        
        console.log('[WhisperService] Installation verified successfully');
        return { success: true };
        
    } catch (error) {
        console.error('[WhisperService] Verification failed:', error);
        return { success: false, error: error.message };
    }
};

// Export singleton instance
const whisperService = new WhisperService();
module.exports = whisperService;
