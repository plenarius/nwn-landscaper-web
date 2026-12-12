// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// The ground's relief from its textures' normal maps (triplanar.js relief, turn.js turnNormals, textures.js meanFacing,
// ground.js reliefTiles): the game's whiteout blend side by side, the brightness it keeps, turned textures, and which paints of
// a tile the export gives normal maps. tests/browser/relief.js checks the view's shader against the same formula.

import './importmap.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './browser.js';

const { relief, whiteout, weights } = await import('../js/triplanar.js');
const { turnNormals, turnPixels } = await import('../js/turn.js');
const { meanFacing } = await import('../js/textures.js');
const { reliefBand, reliefTiles, reliefCap } = await import('../js/ground.js');
const { SoftGrid } = await import('../js/softpaint.js');
const { Area, SPACING } = await import('../js/area.js');

const unit = v => {
    const l = Math.hypot(...v);
    return v.map(c => c / l);
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const near = (a, b, eps = 1e-9) => a.every((c, k) => Math.abs(c - b[k]) < eps);

test('each side tilts the ground as the engine says: from above x east and y north, from the sides u along and v up', () => {
    // The engine's formula (API.md, `whiteout per projection`), written out for each side: t = (nm.xy + N.ab, |nm.z| N.c), then
    // turned back to the world.
    const nm = unit([0.3, -0.2, 0.9]),
        n = unit([0.2, -0.4, 0.8]);
    const top = [nm[0] + n[0], nm[1] + n[1], Math.abs(nm[2]) * n[2]];
    const alongX = [Math.abs(nm[2]) * n[0], nm[0] + n[1], nm[1] + n[2]];
    const alongY = [nm[0] + n[0], Math.abs(nm[2]) * n[1], nm[1] + n[2]];
    assert.ok(near(whiteout(nm, n, 2), top));
    assert.ok(near(whiteout(nm, n, 0), alongX));
    assert.ok(near(whiteout(nm, n, 1), alongY));
    // Flat ground, the normal map leaning east: the ground leans east, whatever its strength.
    assert.ok(near(unit(whiteout(nm, [0, 0, 1], 2)), nm));
    // A wall facing west, read along x: the map's x leans it north, its y up; its z stays the wall's way.
    const w = unit(whiteout(nm, [-1, 0, 0], 0));
    assert.ok(w[0] < 0 && Math.abs(w[1] - nm[0]) < 1e-9 && Math.abs(w[2] - nm[1]) < 1e-9, `${w}`);
});

test('a flat normal map changes nothing, on any slope', () => {
    for (const n of [[0, 0, 1], unit([0.3, 0.1, 0.9]), unit([1, 0.2, 0.1]), unit([-0.4, -0.7, 0.4])]) {
        const r = relief(
            [
                [0, 0, 1],
                [0, 0, 1],
                [0, 0, 1],
            ],
            n,
            weights(n),
            1,
        );
        assert.ok(near(r, n, 1e-12), `${n}: ${r}`);
    }
});

test('the relief keeps flat ground as bright on average as without it, under any sun that lights all of it', () => {
    // A normal map of bumps: x and y a ripple each way, z made from them, as the shader decodes it (64 by 64 pixels).
    const size = 64,
        px = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
            const nx = 0.35 * Math.sin((2 * Math.PI * x) / 16),
                ny = 0.25 * Math.cos((2 * Math.PI * y) / 8);
            px.set([Math.round((nx + 1) * 127.5), Math.round((ny + 1) * 127.5), 255, 255], (y * size + x) * 4);
        }
    const facing = meanFacing(px);
    assert.ok(facing > 0.9 && facing < 0.99, `${facing}`);
    const up = [0, 0, 1];
    for (const sun of [unit([-0.5, 0, 1]), unit([0.3, 0.4, 1]), [0, 0, 1]]) {
        let lit = 0;
        for (let p = 0; p < px.length; p += 4) {
            const x = px[p] / 127.5 - 1,
                y = px[p + 1] / 127.5 - 1;
            const t = [x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))];
            lit += Math.max(0, dot(relief([t, t, t], up, weights(up), facing), sun));
        }
        lit /= size * size;
        assert.ok(Math.abs(lit - dot(up, sun)) < 0.002 * dot(up, sun), `${sun}: ${lit} against ${dot(up, sun)}`);
    }
});

test('a turned texture’s normal map turns its directions with its pixels', () => {
    // One pixel leaning north (green high), in the middle of a 3 by 3 picture of flat pixels.
    const size = 3,
        px = new Uint8ClampedArray(size * size * 4);
    for (let p = 0; p < px.length; p += 4) px.set([128, 128, 255, 255], p);
    px.set([128, 230, 200, 255], 4 * 4);
    // (a pixel's lean east and north: -1, 0 or 1; flat within a level)
    const at = (q, k) => [q[k * 4] - 127.5, q[k * 4 + 1] - 127.5].map(v => (Math.abs(v) < 2 ? 0 : Math.sign(v)));
    // A quarter turn clockwise (seen from above) takes north to east, and a mirror east to west.
    assert.deepEqual(at(turnNormals(turnPixels(px, size, 90, false), 90, false), 4), [1, 0]);
    assert.deepEqual(at(turnNormals(turnPixels(px, size, 180, false), 180, false), 4), [0, -1]);
    assert.deepEqual(at(turnNormals(turnPixels(px, size, 270, false), 270, false), 4), [-1, 0]);
    const east = new Uint8ClampedArray(px);
    east.set([230, 128, 200, 255], 4 * 4);
    assert.deepEqual(at(turnNormals(turnPixels(east, size, 0, true), 0, true), 4), [-1, 0]);
    // Mirrored, then turned 90: east to west to north.
    assert.deepEqual(at(turnNormals(turnPixels(east, size, 90, true), 90, true), 4), [0, 1]);
    // A flat pixel stays flat (within a level).
    const flat = turnNormals(turnPixels(px, size, 90, true), 90, true);
    assert.ok(Math.abs(flat[0] - 128) <= 1 && Math.abs(flat[1] - 128) <= 1);
});

test('the paints a tile shows relief for are those the export gives normal maps', () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(reliefCap), [1, 2, 3, 4, 2, 2, 1, 0]);
    /** A flat 2 x 1 area with `paint` (texture, samples i0..i1, j0..j1) over its grass: tile (x, y)'s byte and paints (the
     *  first tile when not given; past the edge, a square of the band). */
    const at = (blended, has, paint, x = 0, y = 0) => {
        const a = Area.create('rt', 2, 'flat', 5, 1);
        for (const [id, i0, i1, j0, j1] of paint) {
            const m = a.materialIndex(id);
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) a.materials[j * a.nx + i] = m;
        }
        const g = new SoftGrid(a, SPACING);
        const k = reliefBand(g),
            w = 2 + 2 * k;
        const t = reliefTiles(a, g, m => has.includes(a.palette[m]), blended);
        const o = ((y + k) * w + x + k) * 4;
        return [...t.slice(o, o + 3)].map((v, n) => (n > 0 && v !== 255 ? a.palette[v] : v));
    };
    const tile = (blended, has, ...paint) => at(blended, has, paint);
    // One texture: its relief, baked or blended.
    assert.deepEqual(tile(false, []), [1, 255, 255]);
    // Two: blended, every paint's; baked, none.
    const two = ['gravelPebbles', 2, 8, 2, 8];
    assert.deepEqual(tile(true, ['gravelPebbles'], two), [1, 255, 255]);
    assert.deepEqual(tile(false, ['gravelPebbles'], two), [0, 255, 255]);
    // Five: the two with a normal map that cover most of the tile, the most first.
    const five = [
        ['gravelPebbles', 0, 9, 0, 9],
        ['dirt', 11, 15, 1, 15],
        ['floorCobble', 1, 9, 11, 15],
        ['sandFine', 0, 3, 11, 13],
    ];
    assert.deepEqual(tile(true, ['dirt', 'floorCobble', 'gravelPebbles'], ...five), [2, 'gravelPebbles', 'dirt']);
    assert.deepEqual(tile(true, ['floorCobble', 'sandFine'], ...five), [2, 'floorCobble', 'sandFine']);
    // An imported area's ground: none.
    assert.deepEqual(tile(true, ['gravelPebbles'], ['@import:bay1', 2, 8, 2, 8]), [0, 255, 255]);
    // Past the edge, the band's squares: baked pictures (no relief) unless the ground is blended, even in one texture.
    assert.equal(reliefBand(new SoftGrid(Area.create('rt', 2, 'flat', 5, 1), SPACING)), 5, "a new area's band, 50 m");
    assert.deepEqual(at(false, [], [], -1, 0), [0, 255, 255]);
    assert.deepEqual(at(true, [], [], -1, 0), [1, 255, 255]);
    assert.deepEqual(at(true, [], [], -5, -5), [1, 255, 255]);
});
