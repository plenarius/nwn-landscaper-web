// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../modules.js';

const { imageOf, picturesOf } = await import('../references.js');
const { encodePng } = await import('../png.js');

test('a picture’s kind and size are read from its first bytes', () => {
    const png = encodePng(3, 2, new Uint8Array(3 * 2 * 3));
    assert.deepEqual(imageOf(Buffer.from(png)), { mime: 'image/png', w: 3, h: 2 });
    // (a JPEG: start of image, an APP0 segment, then the frame with height 480 and width 640)
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0x01, 0xe0, 0x02, 0x80, 3, 0, 0, 0]);
    assert.deepEqual(imageOf(jpeg), { mime: 'image/jpeg', w: 640, h: 480 });
    assert.equal(imageOf(Buffer.from('not a picture at all, just text')), null);
});

test('the AI is told of each picture top first: a look by its note, a map by where it lies', () => {
    const a = {
        underlays: [
            { id: 'main', order: 0, x: 50, y: 40, w: 100, h: 80, angle: Math.PI / 2, opacity: 0.6, shown: true },
            {
                id: 'p1',
                order: 1,
                x: 0,
                y: 0,
                w: 1,
                h: 1,
                angle: 0,
                opacity: 0.6,
                shown: true,
                look: true,
                note: 'hedged lanes',
                name: 'shire.jpg',
            },
        ],
    };
    assert.deepEqual(picturesOf(a), [
        { n: 1, id: 'p1', kind: 'look to match', name: 'shire.jpg', note: 'hedged lanes' },
        { n: 2, id: 'main', kind: 'map on the ground', centre: [50, 40], size: [100, 80], turn: 90, shown: true },
    ]);
});
