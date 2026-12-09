// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../modules.js';

const { edgeOf, approaches, smoothed, groupsOf } = await import('../rebuild.js');

const area = { sizeX: 100, sizeY: 60 };

test('a place near an edge is on it; one in the middle is on none', () => {
    assert.equal(edgeOf(area, 2, 30), 'west');
    assert.equal(edgeOf(area, 97, 30), 'east');
    assert.equal(edgeOf(area, 50, 57), 'north');
    assert.equal(edgeOf(area, 50, 30), null);
});

test('a trigger is reached at its middle, in from the edge; a door from rings round it', () => {
    const [[x, y]] = approaches(area, {
        kind: 'trigger',
        outline: [
            [99, 10],
            [100, 10],
            [100, 14],
            [99, 14],
        ],
    });
    assert.equal(x, 98);
    assert.equal(y, 12);
    const door = approaches(area, { kind: 'door', x: 50, y: 30, bearing: 0 });
    assert.equal(door.length, 33);
    assert.ok(door.some(([px, py]) => Math.abs(px - 54) < 1e-9 && Math.abs(py - 30) < 1e-9));
});

test('smoothing rounds off a step and keeps a flat area flat', () => {
    const nx = 21,
        ny = 3;
    const h = new Float32Array(nx * ny).map((_, k) => (k % nx < 10 ? 0 : 6));
    const s = smoothed(h, nx, ny, 2);
    assert.equal(s[0], 0);
    assert.equal(s[nx - 1], 6);
    assert.ok(s[10] > 0 && s[10] < 6, 'the step is a slope');
    assert.ok(smoothed(new Float32Array(9).fill(3), 3, 3, 1).every(v => Math.abs(v - 3) < 1e-6));
});

test('places joined by pairs share a group', () => {
    assert.deepEqual(
        groupsOf(5, [
            [0, 1],
            [3, 4],
            [1, 2],
        ]),
        [1, 1, 1, 2, 2],
    );
});
