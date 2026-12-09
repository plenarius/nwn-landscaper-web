// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// A levelled road that isn't a ford across a stream (commands.js `curve`, causewaysUnder): the stream cuts through it, its water
// running on across the road's line, whichever of the two was drawn first; a ford still dips through the stream.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import './browser.js';

const { Area } = await import('../js/area.js');
const { applyCommand } = await import('../js/commands.js');

const S = 0.625;
const area = f => {
    const a = Area.create('cc', 4, 'flat', 5);
    a.created = 'test';
    for (let j = 0; j < a.ny; j++) for (let i = 0; i < a.nx; i++) a.heights[j * a.nx + i] = f(i * S, j * S);
    a.floodWater();
    return a;
};
const k = (a, x, y) => Math.round(y / S) * a.nx + Math.round(x / S);
// A stream along y = 20 in a valley, or stepping down a cliff at x = 22 (section at x = 20); a road across it at x = `rx`.
const slope = (_x, y) => 10 + 0.5 * Math.abs(y - 20),
    cliff = (x, y) => (x < 20 ? 10 : x < 22 ? 10.5 : x < 24 ? 10.5 - 3.75 * (x - 22) : 3) + 0.5 * Math.abs(y - 20);
const plain = {
    type: 'curve',
    featureKind: 'stream',
    anchors: [
        { x: 5, y: 20 },
        { x: 35, y: 20 },
    ],
    width: 3,
    depth: 0.6,
    level: 9.6,
    texture: 'sand',
};
const stepped = {
    type: 'curve',
    featureKind: 'stream',
    anchors: [
        { x: 5, y: 20 },
        { x: 20, y: 20, section: { level: 2.5 } },
        { x: 35, y: 20 },
    ],
    width: 3,
    depth: 0.6,
    level: 9.5,
    texture: 'sand',
};
const road = (rx, more = {}) => ({
    type: 'curve',
    featureKind: 'road',
    anchors: [
        { x: rx, y: 5 },
        { x: rx, y: 35 },
    ],
    width: 4,
    texture: 'floorCobble',
    fade: 1,
    level: true,
    ...more,
});
const drawn = (ground, cmds) => {
    const a = area(ground);
    for (const c of cmds) applyCommand(a, structuredClone(c));
    return a;
};
const same = (a, b, what) => {
    for (let q = 0; q < a.heights.length; q++) {
        assert.equal(a.heights[q], b.heights[q], `${what}: ground at sample ${q}`);
        assert.ok(
            Object.is(a.surfaceLevel[q], b.surfaceLevel[q]),
            `${what}: water at sample ${q}: ${a.surfaceLevel[q]}, ${b.surfaceLevel[q]}`,
        );
        const paint = (g, x) => `${g.palette[g.materials[x]]} ${g.palette[g.blend[x] & 255]} ${g.blend[x] >> 8}`;
        assert.equal(paint(a, q), paint(b, q), `${what}: paint at sample ${q}`);
    }
};

test('a stream cuts through a causeway across it, its water running on across the road, whichever was drawn first', () => {
    for (const [name, ground, s, rx] of [
        ['a stream in a valley', slope, plain, 15],
        ['across a step', cliff, stepped, 15],
        ["across a step's top", cliff, stepped, 20],
    ]) {
        const after = drawn(ground, [s, road(rx)]),
            before = drawn(ground, [road(rx), s]);
        same(after, before, name);
        // (the stream's own water or its lip's dry pour on the road's line, not the road's level over it)
        const water = after.surfaceLevel[k(after, rx, 20)],
            up = after.surfaceLevel[k(after, rx - 2, 20)];
        assert.ok(!Number.isNaN(up), `${name}: water up the stream from the road`);
        if (!Number.isNaN(water)) assert.ok(Math.abs(water - up) < 0.5, `${name}: water ${water} on the road's line, ${up} above`);
        else assert.ok(after.heights[k(after, rx, 20)] < up + 0.05, `${name}: the road's line cut to the water's lip`);
        // (the road still crosses, levelled, beside the stream)
        assert.ok(after.heights[k(after, rx, 26)] > after.heights[k(after, rx, 20)] + 0.5, `${name}: the road beside the stream`);
    }
});

test('a causeway changed, moved or taken back over a stream stays cut by it; a ford still dips through it', () => {
    const a = drawn(slope, [plain, road(15)]),
        id = a.curves.find(c => c.featureKind === 'road').id;
    applyCommand(a, { ...road(17), id });
    same(a, drawn(slope, [road(17), plain]), 'moved');
    applyCommand(a, { type: 'undo' });
    same(a, drawn(slope, [road(15), plain]), 'undone');
    // (a ford: as before, the stream under it whichever was drawn first)
    same(drawn(slope, [plain, road(15, { ford: true })]), drawn(slope, [road(15, { ford: true }), plain]), 'ford');
});
