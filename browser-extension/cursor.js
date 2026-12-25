(() => {
    if (globalThis.glassCursorStop) {
        globalThis.glassCursorStop();
        return false;
    }

    const shapes = new Set([
        'default', 'pointer', 'text', 'vertical-text', 'context-menu', 'help', 'progress', 'wait', 'crosshair', 'cell',
        'copy', 'alias', 'move', 'grab', 'grabbing', 'all-scroll', 'not-allowed', 'no-drop', 'zoom-in', 'zoom-out',
        'n-resize', 's-resize', 'w-resize', 'e-resize', 'ne-resize', 'nw-resize', 'se-resize', 'sw-resize',
        'ew-resize', 'ns-resize', 'nwse-resize', 'nesw-resize', 'col-resize', 'row-resize',
    ]);
    const visible = new Set();
    const marked = new Map();
    const events = new AbortController();
    let frame;

    function clear(element) {
        const prior = marked.get(element);
        if (!prior) return;
        marked.delete(element);
        if (element.getAttribute('class') === prior.written) {
            if (prior.original == null) element.removeAttribute('class');
            else element.setAttribute('class', prior.original);
        } else if (element.classList.contains(prior.token)) {
            element.classList.remove(prior.token);
        }
    }

    function refresh() {
        frame = null;
        const changes = [];
        for (const element of visible) {
            const cursor = getComputedStyle(element).cursor;
            const token = shapes.has(cursor) ? 'glass-cursor-v1-' + cursor : null;
            const prior = marked.get(element);
            if (prior?.token === token && element.classList.contains(token)) continue;
            if (token || prior) changes.push([element, token]);
        }
        for (const [element, token] of changes) {
            clear(element);
            if (!token || element.classList.contains(token)) continue;
            const original = element.getAttribute('class');
            const written = original ? original + ' ' + token : token;
            marked.set(element, { token, original, written });
            element.setAttribute('class', written);
        }
        mutations.takeRecords();
    }

    function schedule() {
        frame ??= requestAnimationFrame(refresh);
    }

    const visibility = new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
            if (isIntersecting && target.isConnected) visible.add(target);
            else {
                visible.delete(target);
                clear(target);
            }
        }
        schedule();
    });

    function watch(root) {
        if (root.nodeType !== Node.ELEMENT_NODE) return;
        visibility.observe(root);
        for (const element of root.querySelectorAll('*')) visibility.observe(element);
    }

    const mutations = new MutationObserver(records => {
        for (const record of records) {
            for (const added of record.addedNodes) watch(added);
            for (const removed of record.removedNodes) {
                if (removed.nodeType !== Node.ELEMENT_NODE || removed.isConnected) continue;
                for (const element of [removed, ...removed.querySelectorAll('*')]) {
                    visibility.unobserve(element);
                    visible.delete(element);
                    clear(element);
                }
            }
        }
        schedule();
    });

    function stop() {
        events.abort();
        mutations.disconnect();
        visibility.disconnect();
        cancelAnimationFrame(frame);
        for (const element of marked.keys()) clear(element);
        visible.clear();
        delete globalThis.glassCursorStop;
    }

    globalThis.glassCursorStop = stop;
    if (document.body) watch(document.body);
    mutations.observe(document.documentElement, {
        subtree: true, childList: true, attributes: true,
        attributeFilter: ['class', 'style', 'disabled', 'aria-disabled', 'open', 'hidden'],
    });
    const options = { capture: true, passive: true, signal: events.signal };
    for (const event of ['pointerover', 'pointerout', 'pointerdown', 'pointerup', 'pointercancel', 'focusin', 'focusout', 'resize', 'load']) {
        window.addEventListener(event, schedule, options);
    }
    window.addEventListener('pagehide', stop, options);
    return true;
})()
