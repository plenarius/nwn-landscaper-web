// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// Draw > Megalith on a new flat area with the default Show list (Placeables not ticked): a circle clicked as centre and rim,
// placed with Enter; the stones must still be in view after, Placeables ticked in the Show menu, and one Ctrl+Z takes them
// and their group back. The panel's fields fit its width, a long placeable name too. Run: node tests/browser/draw-megalith.js
// [OUT] [WIDTHxHEIGHT] (README.md here). Exit 1 on a failure.

import { strict as assert } from 'node:assert';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openEditor } from './driver.js';

const out = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), 'out'));
const [width, height] = (process.argv[3] ?? '').split('x').map(Number);
const ed = await openEditor(width && height ? { width, height } : {});
const L = (f, arg) => ed.eval(f, arg);
const shownStones = () => L(() => window.landscaper.view.lastThings?.[0].filter(t => t.kind === 'placeable').length ?? 0);
try {
    await ed.newArea('stones', { tiles: 4 });
    assert.equal(await L(() => document.querySelector('#menuShow input[data-kind="placeable"]').checked), false, 'default Show');
    await ed.tool('draw');
    await ed.clickElement('#drawMegalith');
    await ed.waitFor(() => document.getElementById('drawStoneBlueprint').options.length > 0, { what: 'placeables found' });
    await ed.setInput('#drawStoneCount', 9);
    // (a long name shortens in its box: nothing in the panel scrolls sideways)
    await L(() => {
        const box = document.getElementById('drawStoneBlueprint');
        box.prepend(new Option('A very long placeable name that would never fit in the Draw panel', box.value));
        box.selectedIndex = 0;
    });
    const fit = await L(() => {
        const p = document.getElementById('palette'),
            s = document.getElementById('drawStoneBlueprint').getBoundingClientRect(),
            r = p.getBoundingClientRect();
        return { scroll: p.scrollWidth - p.clientWidth, right: r.right - s.right };
    });
    assert.ok(fit.scroll <= 0 && fit.right > 0, `the panel fits: ${JSON.stringify(fit)}`);
    const panel = await L(() => {
        const r = document.getElementById('palette').getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: Math.min(r.height, 420) };
    });
    await ed.screenshot(join(out, `megalith-panel-${width || 'default'}.png`), { clip: panel });
    await ed.frameOn(20, 20, 30, { top: true });
    await ed.clickGround(20, 20);
    await ed.clickGround(27, 20);
    await ed.press('Enter');
    const things = await ed.waitFor(() => window.landscaper.area().things.length && window.landscaper.area().things, {
        what: 'stones placed',
    });
    assert.equal(things.length, 9);
    assert.ok(
        things.every(t => t.kind === 'placeable' && t.label),
        JSON.stringify(things[0]),
    );
    assert.equal(await shownStones(), 9, 'the stones are in view after Apply');
    assert.equal(await L(() => document.querySelector('#menuShow input[data-kind="placeable"]').checked), true, 'Show ticked');
    await ed.frameOn(20, 20, 26);
    await ed.settle(20);
    await ed.screenshot(join(out, `megalith-placed-${width || 'default'}.png`), { view: true });

    await ed.press('Control+z');
    await ed.waitFor(() => !window.landscaper.area().things.length && !window.landscaper.area().groups.length, { what: 'undone' });
    console.log('ok: stones placed and shown with the default Show list; one undo takes them back');
} catch (err) {
    await ed.screenshot(join(out, 'failed.png')).catch(() => {});
    console.error(err);
    process.exitCode = 1;
} finally {
    await ed.close();
}
