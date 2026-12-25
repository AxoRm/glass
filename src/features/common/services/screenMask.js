const maskColor = Buffer.from([128, 128, 128, 255]);

function maskRegions(pixels, { width, height }, display, regions, sample = false) {
    for (const { x, y, width: w, height: h } of regions) {
        const left = Math.max(0, Math.floor((x - display.x) * width / display.width) - 1);
        const top = Math.max(0, Math.floor((y - display.y) * height / display.height) - 1);
        const right = Math.min(width, Math.ceil((x + w - display.x) * width / display.width) + 1);
        const bottom = Math.min(height, Math.ceil((y + h - display.y) * height / display.height) + 1);
        if (left >= right) continue;
        for (let row = top; row < bottom; row++) {
            const from = (row * width + left) * 4;
            const to = (row * width + right) * 4;
            if (sample) {
                for (let p = from + 3; p < to; p += 4) pixels[p] = 1;
            } else {
                pixels.fill(maskColor, from, to);
            }
        }
    }
}

module.exports = { maskRegions };
