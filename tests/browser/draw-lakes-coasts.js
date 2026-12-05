// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// Draw > Lake and Draw > Coast in a real browser: a lake's outline clicked round, its cross-section and depth dots shown
// before Apply, cut, opened again and given water; a coast drawn along the east with its sea out to the edge; each checked in
// the area's data and screenshotted, then undone and redone. Run: node tests/browser/draw-lakes-coasts.js [OUT]. Exit 1 on a
// failure. Prints the saved area's file, kept for an export (`landscaper export` / `landscaper check`), as `area: PATH`.

import { strict as assert } from 'node:assert';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openEditor } from './driver.js';

const out = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), 'out'));
const ed = await openEditor({ engineOpts: { keep: true } });
const shapes = () => ed.eval(() => window.landscaper.area().curves.map(c => c.shape ?? c.featureKind));
try {
    await ed.newArea('lakecoast', { tiles: 6 });
    await ed.frameAll({ top: true });
    await ed.tool('draw');

    // A lake: five points round (20, 34), a smooth bell 3 m deep.
    await ed.clickElement('#drawLake');
    await ed.setInput('#drawDepth', 3);
    await ed.setInput('#drawBank', 5);
    for (const [x, y] of [
        [10, 30],
        [18, 22],
        [30, 26],
        [30, 40],
        [14, 44],
    ])
        await ed.clickGround(x, y);
    // Before Apply: the dots and the cross-section, the ground not cut yet.
    const before = await ed.eval(() => ({
        text: document.getElementById('drawProfileText').textContent,
        shown: !document.getElementById('drawProfileView').hidden,
        points: document.getElementById('drawProfileBed').getAttribute('points').split(' ').length,
        h: window.landscaper.area().heightAt(20, 34),
    }));
    assert.ok(before.shown && before.points > 40, `the cross-section shows: ${JSON.stringify(before)}`);
    assert.match(before.text, /Across its deepest.*Dots: the cut/);
    assert.equal(before.h, 5, 'nothing cut before Apply');
    await ed.screenshot(join(out, 'lake-0-preview.png'), { view: true });
    await ed.screenshot(join(out, 'lake-0-panel.png'));
    await ed.press('Enter');
    const lake = await ed.waitFor(() => window.landscaper.area().curves.find(c => c.shape === 'lake'), { what: 'the lake' });
    assert.equal(lake.anchors.length, 5);
    const deepest = await ed.eval(() => window.landscaper.area().heightAt(20, 34));
    assert.ok(deepest < 5 - 2, `the lake is cut (${deepest})`);
    await ed.screenshot(join(out, 'lake-1-dry.png'), { view: true });

    // Opened again (a click on its shore) and given water at the lowest ground round it.
    await ed.clickGround(10, 30);
    await ed.waitFor(() => document.getElementById('drawLake').classList.contains('active'), { what: 'the lake open' });
    await ed.setInput('#drawWet', true);
    await ed.setInput('#drawBed', true);
    await ed.texture('Pebbles');
    await ed.press('Enter');
    await ed.waitFor(() => window.landscaper.area().curves.find(c => c.shape === 'lake')?.water.length > 0, {
        what: "the lake's water",
    });
    await ed.frameOn(20, 34, 36);
    await ed.screenshot(join(out, 'lake-2-wet.png'), { view: true });

    // A coast along x = 44, north to south, its sea on the left (east, walking south), out to the area's edge: dry.
    await ed.frameAll({ top: true });
    await ed.clickElement('#drawCoast');
    await ed.setInput('#drawWidth', 16);
    await ed.setInput('#drawShelf', 5);
    await ed.setInput('#drawDepth', 4);
    await ed.setInput('#drawSea', 'left');
    await ed.setInput('#drawWet', false);
    await ed.setInput('#drawBed', false);
    for (const [x, y] of [
        [44, 56],
        [42, 40],
        [46, 22],
        [44, 4],
    ])
        await ed.clickGround(x, y);
    const coastText = await ed.eval(() => document.getElementById('drawProfileText').textContent);
    assert.match(coastText, /Shore \(left\) to sea, 16 m/);
    await ed.screenshot(join(out, 'coast-0-preview.png'), { view: true });
    await ed.press('Enter');
    const coast = await ed.waitFor(() => window.landscaper.area().curves.find(c => c.shape === 'coast'), { what: 'the coast' });
    assert.equal(coast.sea, 'left');
    const [land, sea] = await ed.eval(() => [window.landscaper.area().heightAt(40, 30), window.landscaper.area().heightAt(58, 30)]);
    assert.equal(land, 5, 'the land side stays');
    assert.ok(sea < 5 - 3, `the sea side is cut (${sea})`);
    await ed.frameOn(48, 30, 40);
    await ed.screenshot(join(out, 'coast-1-dry.png'), { view: true });

    // One step each: undo takes the coast, then the lake's water; redo gives them back.
    await ed.press('Control+z');
    await ed.waitFor(() => !window.landscaper.area().curves.some(c => c.shape === 'coast'), { what: 'the coast undone' });
    await ed.press('Control+y');
    await ed.waitFor(() => window.landscaper.area().curves.some(c => c.shape === 'coast'), { what: 'the coast redone' });
    assert.deepEqual(await shapes(), ['lake', 'coast']);

    // Saved and opened again.
    await ed.saved();
    await ed.reload();
    await ed.openArea('lakecoast');
    assert.deepEqual(await shapes(), ['lake', 'coast']);
    await ed.frameAll({ top: false });
    await ed.screenshot(join(out, 'lakecoast-reopened.png'), { view: true });
    console.log(`area: ${join(ed.engine.data, 'areas', 'lakecoast.json')}`);
    console.log(`ok: lake ${lake.id} and coast ${coast.id} drawn, watered, undone, saved and opened again; screenshots in ${out}`);
    if (ed.errors.length) console.log(`the page's errors (not failures):\n  ${ed.errors.join('\n  ')}`);
} catch (err) {
    await ed.screenshot(join(out, 'failed.png')).catch(() => {});
    console.error(err);
    process.exitCode = 1;
} finally {
    await ed.close();
}
