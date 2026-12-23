const { startCapture, stopCapture } = require('./listenCapture');

if (new URLSearchParams(location.search).get('view') === 'listen') {
    window.api.renderer.onChangeListenCaptureState((_event, { status, source, id, muted }) => {
        if (status === 'stop') stopCapture();
        else startCapture(source, id, muted);
    });
    window.addEventListener('pagehide', stopCapture);
}
