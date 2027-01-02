// SPDX-FileCopyrightText: Copyright (C) 2027 plenarius
// SPDX-License-Identifier: MIT

// On an area with a chasm, where the view draws the ground from its own copy of the heights: a lake cut with its water shows
// that water at once, and Ctrl+Z takes it away again. Run: node tests/browser/water-by-chasm.js [OUT]. Exit 1 on a failure.

import { strict as assert } from 'node:assert';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openEditor } from './driver.js';

const out = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), 'out'));
const ed = await openEditor();
// (the water's points deeper than the ground as drawn: laid on stale ground, they are all hidden)
const water = () =>
    ed.eval(() => {
        const d = window.landscaper.view.water?.geometry.attributes.aDepth;
        let n = 0;
        for (let i = 0; i < (d?.count ?? 0); i++) if (d.getX(i) > 0) n++;
        return n;
    });
try {
    await ed.newArea('wetchasm', { tiles: 4 });
    await ed.frameOn(20, 20, 40);
    await ed.tool('chasm');
    await ed.dragGround([
        [4, 34],
        [8, 34],
    ]);
    await ed.waitFor(() => window.landscaper.area().hasChasm(), { what: 'the chasm' });

    await ed.tool('draw');
    await ed.clickElement('#drawLake');
    await ed.setInput('#drawDepth', 2);
    await ed.setInput('#drawWet', true);
    for (const [x, y] of [
        [16, 12],
        [26, 12],
        [28, 20],
        [22, 26],
        [14, 20],
    ])
        await ed.clickGround(x, y);
    await ed.press('Enter');
    await ed.waitFor(() => window.landscaper.area().curves.find(c => c.shape === 'lake')?.water.length > 0, { what: "the lake's water" });
    await ed.settle(5);
    assert.ok((await water()) > 0, 'the lake shows its water');
    await ed.screenshot(join(out, 'water-by-chasm.png'), { view: true });

    await ed.press('Control+z');
    await ed.waitFor(() => !window.landscaper.area().curves.some(c => c.shape === 'lake'), { what: 'undone' });
    await ed.settle(5);
    assert.equal(await water(), 0, 'undone, no water is left');
    console.log('ok: water by a chasm shows when cut and goes when undone');
} catch (err) {
    await ed.screenshot(join(out, 'failed.png')).catch(() => {});
    console.error(err);
    process.exitCode = 1;
} finally {
    await ed.close();
}
