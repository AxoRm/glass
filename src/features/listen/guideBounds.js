function edge(pixels, i, offset) {
    return Math.max(Math.abs(pixels[i] - pixels[i - offset]),
        Math.abs(pixels[i+1] - pixels[i+1 - offset]),
        Math.abs(pixels[i+2] - pixels[i+2 - offset]));
}

function detectRows(pixels, width, height, center, top, bottom, minLength) {
    const stride = width * 4;
    const lines = [];
    for (let y = top; y < bottom; y++) {
        const offset = y * stride;
        if (edge(pixels, offset + center * 4, stride) < 6) continue;
        let left = center;
        let right = center;
        while (left > 0 && edge(pixels, offset + (left - 1) * 4, stride) >= 6) left--;
        while (right + 1 < width && edge(pixels, offset + (right + 1) * 4, stride) >= 6) right++;
        if (right - left < minLength) continue;
        const last = lines.at(-1);
        if (last && last.end + 2 >= y && Math.abs(last.left - left) + Math.abs(last.right - right) < width * .04) {
            last.end = y;
            last.y = (last.start + y) / 2;
            last.left = Math.min(last.left, left);
            last.right = Math.max(last.right, right);
        } else lines.push({ left, right, y, start:y, end:y });
    }

    const side = (x, y1, y2, direction) => {
        const distance = Math.min(32, Math.ceil((y2 - y1) / 2));
        for (let j = -2; j < distance; j++) {
            const col = x + j * direction;
            if (col < 1 || col >= width) continue;
            let hits = 0;
            for (let y = y1; y <= y2; y++) {
                if (edge(pixels, y * stride + col * 4, 4) >= 6) hits++;
            }
            if (hits >= (y2 - y1 + 1) * .75) return col;
        }
    };
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
        const a = lines[i-1], b = lines[i];
        const dy = b.y - a.y;
        if (dy < Math.max(9, height * .012) || dy > height * .16) continue;
        if (Math.abs(a.left - b.left) + Math.abs(a.right - b.right) > Math.min(width * .025, (b.right - b.left) * .04)) continue;
        const y1 = Math.ceil(a.y + dy * .22);
        const y2 = Math.floor(b.y - dy * .22);
        const left = side(Math.min(a.left,b.left), y1, y2, -1);
        const right = side(Math.max(a.right,b.right), y1, y2, 1);
        const rowTop = Math.max(a.y, a.end - 1);
        const rowBottom = Math.min(b.y, b.start + 1);
        if (left != null && right != null && rowBottom > rowTop) {
            rows.push({left, right, top:rowTop, bottom:rowBottom, height:rowBottom - rowTop, center:(rowTop + rowBottom)/2});
        }
    }
    return rows;
}

function refineBounds(frame, box, row) {
    if (!box || !frame.bitmap || !frame.width || !frame.height) return box;
    const { width, height } = frame;
    const [left, top, right, bottom] = box;
    const w = right - left, h = bottom - top;
    if ((!row && w < 120) || h > 200 || h < 6) return box;
    const pixels = frame.bitmap();
    if (pixels.length !== width * height * 4) return box;
    const cx = Math.floor((left + right) * width / 2000);
    const cy = (top + bottom) * height / 2000;
    const radius = Math.max(height * .07, h * height * .0015);
    const scan = x => detectRows(pixels, width, height, x, row ? 1 : Math.max(1, Math.floor(cy - radius)),
        row ? height : Math.min(height, Math.ceil(cy + radius)), width * (row ? .1 : Math.max(.1, w / 3000)));
    const normalized = r => [r.left / width, r.top / height, r.right / width, r.bottom / height].map(n => n * 1000);
    if (row) {
        const matches = [];
        const probes = new Set([cx, Math.floor(width / 2)]);
        for (const x of probes) {
            const groups = [];
            for (const r of scan(x)) {
                const prev = groups.at(-1)?.at(-1);
                if (!prev || r.top - prev.bottom > Math.max(prev.height, r.height) * .85 ||
                    Math.abs(r.left - prev.left) + Math.abs(r.right - prev.right) > Math.min(width * .025, (r.right - r.left) * .04)) groups.push([]);
                groups.at(-1).push(r);
            }
            for (const group of groups) {
                if (group.length !== row[1]) continue;
                const r = group[row[0] - 1];
                const rw = r.right - r.left;
                if (cx < r.left - rw * .25 || cx > r.right + rw * .25) continue;
                const tolerance = Math.min(width * .03, rw * .12);
                const aligned = Math.abs(left * width / 1000 - r.left) <= tolerance &&
                    Math.abs(right * width / 1000 - r.right) <= tolerance &&
                    h * height / 1000 >= r.height * .55 && h * height / 1000 <= r.height * 1.8;
                if (!aligned && (cy < group[0].top - r.height * .8 || cy > group.at(-1).bottom + r.height * .8)) continue;
                if (!matches.some(m => m.left === r.left && m.top === r.top)) matches.push(r);
            }
        }
        return matches.length === 1 ? normalized(matches[0]) : box;
    }
    const lines = scan(cx);
    const candidates = lines.filter(r => r.right - r.left <= w * width / 550 &&
        Math.abs((r.left + r.right) / 2 - cx) <= (r.right - r.left) * .34 && r.height > h * height / 3000 &&
        r.height < h * height / 500 && cy >= r.top && cy <= r.bottom);
    if (candidates.length === 1) return normalized(candidates[0]);
    return box;
}

module.exports = { refineBounds };
