const express = require('express');
const router = express.Router();
const { ipcRequest } = require('../ipcBridge');

router.get('/', async (req, res) => {
    try {
        const presets = await ipcRequest(req, 'get-presets');
        res.json(presets);
    } catch (error) {
        console.error('Failed to get presets via IPC:', error);
        res.status(500).json({ error: 'Failed to retrieve presets' });
    }
});

function validate(req, res, next) {
    const { title, prompt } = req.body || {};
    if (typeof title !== 'string' || typeof prompt !== 'string' || !title.trim() || !prompt.trim()
        || title.length > 100 || prompt.length > 20000) return res.status(400).json({ error: 'Invalid instruction.' });
    req.body = { title: title.trim(), prompt: prompt.trim() };
    next();
}

router.post('/', validate, async (req, res) => {
    try {
        const result = await ipcRequest(req, 'create-preset', req.body);
        res.status(201).json({ ...result, message: 'Preset created successfully' });
    } catch (error) {
        console.error('Failed to create preset via IPC:', error);
        res.status(500).json({ error: 'Failed to create preset' });
    }
});

router.put('/:id', validate, async (req, res) => {
    try {
        await ipcRequest(req, 'update-preset', { id: req.params.id, data: req.body });
        res.json({ message: 'Preset updated successfully' });
    } catch (error) {
        console.error('Failed to update preset via IPC:', error);
        res.status(500).json({ error: 'Failed to update preset' });
    }
});

router.delete('/:id', async (req, res) => {
    try {
        await ipcRequest(req, 'delete-preset', req.params.id);
        res.json({ message: 'Preset deleted successfully' });
    } catch (error) {
        console.error('Failed to delete preset via IPC:', error);
        res.status(500).json({ error: 'Failed to delete preset' });
    }
});

module.exports = router;
