const test = require('node:test');
const assert = require('node:assert/strict');
const { refineBounds } = require('../src/features/listen/guideBounds');
const { parseStep } = require('../src/features/listen/liveGuide');

function makeRows(width, height, dark = false, expanded = false) {
    const pixels = Buffer.alloc(width * height * 4, dark ? 24 : 251);
    const left = Math.round(width * (expanded ? .042 : .275));
    const right = Math.round(width * (expanded ? .85 : .663));
    const rows = [];
    function border(x, y) {
        const offset = (y * width + x) * 4;
        pixels.fill(dark ? 84 : 223, offset, offset + 3);
    }
    for (let n = 0; n < 4; n++) {
        const top = Math.round(height * (expanded ? .426 + .108 * n : .304 + .045 * n));
        const bottom = top + Math.round(height * (expanded ? .089 : .037));
        for (let x = left + 6; x <= right - 6; x++) {
            border(x, top);
            border(x, bottom);
        }
        for (let y = top + 5; y < bottom - 4; y++) {
            border(left, y);
            border(right, y);
        }
        rows.push([left / width, top / height, right / width, bottom / height].map(v => 1000 * v));
    }
    return { width, height, bitmap: () => pixels, rows };
}

function checkBounds(actual, expected, tolerance = 3) {
    assert.ok(actual.every((n, i) => Math.abs(n - expected[i]) < tolerance), JSON.stringify({ actual, expected }));
}

test('Guide fits a wide estimate to the intended row across display sizes', () => {
    for (const [width, height] of [[1994,1172],[1280,720],[1920,1080],[1366,768],[1600,1200]]) {
        const frame = makeRows(width, height);
        checkBounds(refineBounds(frame, [105,416,849,470], [4,4]), frame.rows[3]);
        checkBounds(refineBounds(frame, [105,416,849,470]), frame.rows[3]);
        checkBounds(refineBounds(frame, [107,396,815,455], [4,4]), frame.rows[3]);
        checkBounds(refineBounds(frame, [135,297,815,356], [1,4]), frame.rows[0]);
    }
});

test('Guide matches a zoomed group on a dark background and avoids unrelated groups', () => {
    const frame = makeRows(1902,978,true,true);
    checkBounds(refineBounds(frame,[40,550,910,650],[2,4]),frame.rows[1]);
    const unrelated = [50,70,900,120];
    assert.deepEqual(refineBounds(frame,unrelated,[2,4]),unrelated);
    const small = [128,297,160,343];
    assert.deepEqual(refineBounds(frame,small,[1,4]),small);
    const flat = {width:1000,height:500,bitmap:()=>Buffer.alloc(2000000)};
    assert.deepEqual(refineBounds(flat,unrelated,[1,4]),unrelated);
});

test('A numbered row wins over a box one line away or a small marker near the list', () => {
    const frame = makeRows(1920,1080);
    checkBounds(refineBounds(frame, [255,305,730,342], [2,4]), frame.rows[1]);
    checkBounds(refineBounds(frame, [255,393,730,428], [4,4]), frame.rows[3]);
    checkBounds(refineBounds(frame, [195,284,213,303], [1,4]), frame.rows[0]);
    checkBounds(refineBounds(frame, [111,360,662,389], [4,4]), frame.rows[3]);
    const unrelated = [50,70,900,120];
    assert.deepEqual(refineBounds(frame,unrelated,[2,4]), unrelated);
    const ambiguous = [255,305,730,342];
    assert.deepEqual(refineBounds(frame,ambiguous,[1,3]), ambiguous);
});

test('Invalid row hints cannot select a different row', () => {
    for (const row of [[0,3], [3,2], [1,1], [1,99], [1.5,2], ['2',3], [], 1]) {
        assert.equal(parseStep(JSON.stringify({hint:'Save',row})).row,null);
    }
});

test('A matching row width and height can recover a vertical offset outside the list', () => {
    const frame = makeRows(1920,1080);
    checkBounds(refineBounds(frame, [276,16,668,52], [3,4]), frame.rows[2]);
    const button = [276,16,344,52];
    assert.deepEqual(refineBounds(frame, button, [3,4]), button);
});

test('A narrow list in a wider card does not count the card header or footer as extra rows', () => {
    const width = 1920;
    const height = 1080;
    const pixels = Buffer.alloc(width * height * 4, 250);
    function rectangle(left, top, right, bottom) {
        for (const y of [top, bottom]) {
            pixels.fill(200, (y * width + left) * 4, (y * width + right + 1) * 4);
        }
        for (let y = top; y <= bottom; y++) {
            for (const x of [left, right]) pixels.fill(200, (y * width + x) * 4, (y * width + x + 1) * 4);
        }
    }
    rectangle(774, 40, 1146, 259);
    for (let i = 0; i < 4; i++) rectangle(786, 121 + i * 24, 1134, 141 + i * 24);
    const frame = { width, height, bitmap: () => pixels };
    checkBounds(refineBounds(frame, [409,12,591,31], [4,4]), [409,179,591,198]);
    for (const y of [145, 169, 193]) {
        for (const [i, shade] of [218, 243, 250, 243, 218].entries()) {
            const start = ((y - 4 + i) * width + 786) * 4;
            pixels.fill(shade, start, start + 349 * 4);
        }
    }
    checkBounds(refineBounds(frame, [409,12,591,31], [3,4]), [409.4,156.5,591,175], 1.1);
});
