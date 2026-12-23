const { spawn } = require('node:child_process');
const path = require('node:path');
const { app } = require('electron');

function startSystemAudio(send, onError) {
    const mac = process.platform === 'darwin';
    const root = app.isPackaged ? path.join(process.resourcesPath, 'app.asar.unpacked') : app.getAppPath();
    const command = mac ? path.join(root, 'src', 'ui', 'assets', 'SystemAudioDump') : 'parec';
    const args = mac ? [] : ['--device=@DEFAULT_MONITOR@', '--raw', '--rate=24000', '--channels=1', '--format=s16le', '--latency-msec=100'];
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'ignore'] });
    const length = mac ? 9600 : 4800;
    let pending = Buffer.alloc(0);
    let stopped = false;
    const stop = () => {
        stopped = true;
        child.kill();
    };
    const failed = () => {
        if (stopped) return;
        stopped = true;
        onError(
            new Error(
                mac
                    ? 'System audio unavailable. Check Screen & System Audio Recording permissions.'
                    : 'No system monitor. Install pulseaudio-utils and check the default output device.'
            )
        );
    };
    child.on('error', failed);
    child.on('close', failed);
    child.stdout.on('data', data => {
        if (stopped) return;
        pending = Buffer.concat([pending, data]);
        while (pending.length >= length) {
            let frame = pending.subarray(0, length);
            pending = pending.subarray(length);
            if (mac) {
                const mono = Buffer.alloc(4800);
                for (let i = 0; i < length; i += 4) {
                    mono.writeInt16LE((frame.readInt16LE(i) + frame.readInt16LE(i + 2)) >> 1, i / 2);
                }
                frame = mono;
            }
            send(frame.toString('base64'));
        }
    });
    return { stop, clearPending: () => pending.fill(0) };
}

module.exports = { startSystemAudio };
