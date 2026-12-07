// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// The shared fall areas (tests/fixtures/falls, the same files as the engine's tests/data/falls): the view's columns
// (sheetColumns) are the ones the engine's curtain draws, as [i, j, dx, dy, wet].

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import './browser.js';

const { Area } = await import('../js/area.js');
const { sheetColumns } = await import('../js/falls.js');

const dir = new URL('./fixtures/falls/', import.meta.url);

for (const name of readdirSync(dir)
    .filter(f => f.endsWith('.json'))
    .sort())
    test(`the shared fall area ${name} falls where the engine falls`, () => {
        const fx = JSON.parse(readFileSync(new URL(name, dir), 'utf8'));
        const a = Area.create('fx', (fx.nx - 1) / 16, 'flat', 5);
        a.heights.set(fx.heights);
        a.surfaceLevel = Float32Array.from(fx.water, v => (v === null ? Number.NaN : v));
        a.water = [{ i: 0, j: 0, level: 0, id: 1 }];
        const key = c => c.map(v => (typeof v === 'number' ? v.toFixed(2) : v)).join(','),
            got = sheetColumns(a)
                .map(c =>
                    key([Math.round(c.start[0] / fx.spacing), Math.round(c.start[1] / fx.spacing), c.dir[0] + 0, c.dir[1] + 0, c.wet]),
                )
                .sort(),
            want = fx.columns.map(key).sort();
        assert.deepEqual(got, want, fx.about);
    });
