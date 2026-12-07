// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// A narrow stream running diagonally over a cliff falls down it (falls.js, as the engine's falls.rs): along the grid its every
// way is into a bank or more stream.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import './browser.js';

const { Area } = await import('../js/area.js');
const { fallColumns, sheetColumns } = await import('../js/falls.js');

const S = 0.625;

test('a narrow stream running diagonally over a cliff falls down it, a column a sample, not sideways along the grid', () => {
    // A stream a sample or two wide along x = y, over a cliff at x + y = 30 into a pool.
    const a = Area.create('fs', 4, 'flat', 5);
    a.created = 'test';
    for (let j = 0; j < a.ny; j++)
        for (let i = 0; i < a.nx; i++) {
            const d = i * S + j * S,
                inside = Math.abs(i * S - j * S) < 0.7;
            a.heights[j * a.nx + i] = d < 30 ? (inside ? 7 : 8) : d < 30.7 ? (inside ? 7.52 : 8) : inside && d > 31.5 ? 0.3 : 1;
        }
    for (let j = 0; j < a.ny; j++)
        for (let i = 0; i < a.nx; i++) {
            const d = i * S + j * S,
                off = Math.abs(i * S - j * S);
            if (off >= 3 || d <= 32) continue;
            a.heights[j * a.nx + i] = Math.min(a.heights[j * a.nx + i], 0.3);
        }
    a.water = [
        { i: 12, j: 12, level: 7.5, id: 1 },
        { i: 28, j: 28, level: 0.8, id: 2 },
    ];
    a.floodWater();
    assert.equal(a.surfaceLevel[23 * a.nx + 23], 7.5, 'the stream reaches its lip');
    const found = fallColumns(a),
        cols = sheetColumns(a, found);
    assert.ok(cols.length > 0, 'no fall down the stream');
    for (const c of cols) {
        assert.ok(c.wet && Math.abs(c.foot[2] - 0.8) < 1e-3, `lands at ${c.foot}`);
        assert.ok(c.dir[0] > 0.5 && c.dir[1] > 0.5, `falls ${c.dir}, not down the stream`);
    }
    const at = new Set(cols.map(c => `${c.start}`));
    assert.equal(at.size, cols.length, 'one a sample');
    // (its sound and spray too: the middle of its lip finds none along the grid)
    assert.ok(found.some(c => c.start[0] === c.start[1] && c.wet && c.dir[0] > 0.5 && c.dir[1] > 0.5));
});

// A square pond: its floor at 7 in samples 20 to 30 each way, its water at 7.5; `edge(i, j)`: the ground round it; a cliff
// outside into a pool at 1.
function pond(edge) {
    const a = Area.create('fs', 4, 'flat', 5);
    a.created = 'test';
    for (let j = 0; j < a.ny; j++)
        for (let i = 0; i < a.nx; i++) {
            const inP = i >= 20 && i <= 30 && j >= 20 && j <= 30;
            a.heights[j * a.nx + i] = inP ? 7 : (edge(i, j) ?? (i < 17 || i > 33 || j < 17 || j > 33 ? 0.3 : 3));
        }
    a.water = [
        { i: 25, j: 25, level: 7.5, id: 1 },
        { i: 5, j: 5, level: 1, id: 2 },
    ];
    a.floodWater();
    return a;
}

test('no fall runs diagonally between two samples of a bank standing over the water', () => {
    // A bank a sample thick a metre over the water, its corners open diagonally.
    const gap = pond((i, j) =>
        i >= 19 && i <= 31 && j >= 19 && j <= 31 && !((i === 19 || i === 31) && (j === 19 || j === 31)) ? 8.5 : null,
    );
    assert.deepEqual(sheetColumns(gap), []);
    assert.deepEqual(fallColumns(gap), []);
    // (a round rim 0.7 m thick: between its samples every way)
    const rim = Area.create('fs', 4, 'flat', 5);
    rim.created = 'test';
    for (let j = 0; j < rim.ny; j++)
        for (let i = 0; i < rim.nx; i++) {
            const r = Math.hypot(i * S - 20, j * S - 20);
            rim.heights[j * rim.nx + i] = r < 6 ? 7 : r < 6.7 ? 8.5 : r < 10 ? 3 : 0.3;
        }
    rim.water = [
        { i: 32, j: 32, level: 7.5, id: 1 },
        { i: 2, j: 2, level: 1, id: 2 },
    ];
    rim.floodWater();
    assert.deepEqual(sheetColumns(rim), []);
});

test("a square pond's straight edges fall straight off them right up to its corners", () => {
    // Over a sill on every side: its edges' normals turn towards each corner, but each sample finds its fall straight out.
    const a = pond((i, j) => (i >= 19 && i <= 31 && j >= 19 && j <= 31 ? 7.52 : null)),
        cols = sheetColumns(a);
    assert.equal(cols.length, 40);
    for (const c of cols) {
        const i = Math.round(c.start[0] / S),
            j = Math.round(c.start[1] / S),
            corner = (i === 20 || i === 30) && (j === 20 || j === 30);
        if (corner) continue;
        const out = i === 20 ? [-1, 0] : i === 30 ? [1, 0] : j === 20 ? [0, -1] : [0, 1];
        assert.deepEqual([c.dir[0] + 0, c.dir[1] + 0], out, `${i},${j} falls ${c.dir}`);
    }
});
