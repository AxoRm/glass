async function toggleCursor({ id: tabId }) {
    let text, title;
    try {
        const [frame] = await chrome.scripting.executeScript({ target: { tabId }, files: ['cursor.js'] });
        if (typeof frame?.result !== 'boolean') throw new Error('No cursor state');
        text = frame.result ? 'ON' : '';
        title = frame.result ? 'Disable Glass Cursor on this page' : 'Enable Glass Cursor on this page';
    } catch {
        text = '!';
        title = 'Glass Cursor cannot run on this page';
    }
    await Promise.all([chrome.action.setBadgeText({ tabId, text }), chrome.action.setTitle({ tabId, title })]);
}

chrome.action.onClicked.addListener(toggleCursor);
