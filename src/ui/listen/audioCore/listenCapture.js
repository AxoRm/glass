const capture = window.api.listenCapture;
let current;

capture.onMute(muted => {
    if (!current) return;
    for (const [channel, input] of Object.entries(current.inputs)) {
        if (current.muted[channel] === muted[channel]) continue;
        input.track.enabled = !muted[channel];
        input.clear();
    }
    current.muted = muted;
});

function stopCapture() {
    const run = current;
    current = null;
    if (!run) return;
    for (const track of run.tracks) track.stop();
    for (const processor of run.processors) {
        processor.onaudioprocess = null;
        processor.disconnect();
    }
    run.context?.close().catch(() => {});
}

function fail(run, message) {
    if (run !== current) return;
    stopCapture();
    capture.failed(run.id, message);
}

async function startInput(run, mic) {
    const stream = mic
        ? await navigator.mediaDevices.getUserMedia({
              audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          })
        : await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    if (run !== current) {
        stream.getTracks().forEach(track => track.stop());
        return;
    }
    run.tracks.push(...stream.getTracks());
    const [track] = stream.getAudioTracks();
    if (!track) throw new Error('No audio track');
    const channel = mic ? 'mic' : 'system';
    track.enabled = !run.muted[channel];
    track.onended = () => fail(run, mic ? 'Microphone disconnected.' : 'System audio stopped.');
    stream.getVideoTracks().forEach(video => {
        video.enabled = false;
    });
    const input = run.context.createMediaStreamSource(stream);
    const processor = run.context.createScriptProcessor(2048, 1, 1);
    run.processors.push(processor);
    const pcm = new Int16Array(2400);
    let offset = 0;
    run.inputs[channel] = {
        track,
        clear() {
            pcm.fill(0);
            offset = 0;
        },
    };
    processor.onaudioprocess = event => {
        if (current !== run) return;
        for (const sample of event.inputBuffer.getChannelData(0)) {
            pcm[offset++] = run.muted[channel] ? 0 : Math.round(Math.max(-1, Math.min(1, sample)) * 32767);
            if (offset === pcm.length) {
                const data = btoa(String.fromCharCode(...new Uint8Array(pcm.buffer)));
                const send = mic ? capture.sendMicAudioContent : capture.sendSystemAudioContent;
                send({ data, id: run.id }).catch(() => fail(run, 'The audio connection was interrupted.'));
                offset = 0;
            }
        }
    };
    input.connect(processor);
    processor.connect(run.context.destination);
}

async function startCapture(source, id, muted) {
    stopCapture();
    const run = { tracks: [], processors: [], inputs: {}, id, muted };
    current = run;
    let message = 'Cannot open the microphone. Check microphone permissions.';
    try {
        if (source === 'system' && !window.api.platform.isWindows) return;
        run.context = new AudioContext({ sampleRate: 24000 });
        await run.context.resume();
        if (current !== run) return;
        if (source !== 'system') await startInput(run, true);
        if (current !== run) return;
        if (source !== 'mic' && window.api.platform.isWindows) {
            message = 'Cannot capture system audio. Check the output device or choose Microphone.';
            await startInput(run, false);
        }
    } catch {
        fail(run, message);
    }
}

module.exports = { startCapture, stopCapture };
