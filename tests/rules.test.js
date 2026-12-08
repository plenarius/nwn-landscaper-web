// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

import { test } from 'node:test';
import assert from 'node:assert/strict';
import './browser.js';

const { Area, SPACING } = await import('../js/area.js');
const { applyCommand } = await import('../js/commands.js');
const { within, distances, ruleWeights, sampleBits } = await import('../js/rules.js');

/** A 4 by 4 tile area, flat at 5 m but for a 6 m step up east of x = 20 (a cliff) and a pond round (10, 30). */
function ground() {
    const a = Area.create('rules', 4, 'flat', 5);
    for (let j = 0; j < a.ny; j++) for (let i = 0; i < a.nx; i++) if (i * SPACING > 20) a.heights[j * a.nx + i] = 11;
    applyCommand(a, { type: 'heights', heights: Buffer.from(a.heights.buffer).toString('base64') });
    for (let j = 0; j < a.ny; j++)
        for (let i = 0; i < a.nx; i++) if (Math.hypot(i * SPACING - 10, j * SPACING - 30) < 4) a.heights[j * a.nx + i] = 3;
    applyCommand(a, { type: 'heights', heights: Buffer.from(a.heights.buffer).toString('base64') });
    applyCommand(a, { type: 'waterAdd', i: Math.round(10 / SPACING), j: Math.round(30 / SPACING), level: 4.5 });
    return a;
}
const at = (a, x, y) => Math.round(y / SPACING) * a.nx + Math.round(x / SPACING);

test('a range is 0 outside, easing up to 1 over its soft margin inside', () => {
    assert.equal(within(5, { min: 2, max: 8 }), 1);
    assert.equal(within(1, { min: 2, max: 8 }), 0);
    assert.equal(within(1, { min: 2, soft: 2 }), 0);
    assert.equal(within(3, { min: 2, soft: 2 }), 0.5);
    assert.equal(within(7, { max: 8, soft: 2 }), 0.5);
    assert.equal(within(20, { min: 2 }), 1);
    assert.equal(within(0, { max: 0 }), 1, 'an end with no soft margin is in the range');
});

test('distances grow from the marked samples', () => {
    const d = distances(10, 1, k => k === 0);
    assert.equal(d[0], 0);
    assert.ok(Math.abs(d[4] - 4 * SPACING) < 1e-6);
});

test('a rule weighs the ground by its conditions', () => {
    const a = ground();
    const near = ruleWeights(a, { where: { water: { min: 0.5, max: 3, soft: 1 } } }).weights;
    assert.equal(near[at(a, 10, 30)], 0, 'in the pond');
    assert.equal(near[at(a, 10, 35.5)], 1, '1.5 m from its edge');
    assert.equal(near[at(a, 10, 10)], 0, 'far from it');
    const foot = ruleWeights(a, { where: { cliff: { max: 2, soft: 0 }, height: { max: 6 } } }).weights;
    assert.equal(foot[at(a, 19, 10)], 1, 'below the cliff, near it');
    assert.equal(foot[at(a, 22, 10)], 0, 'on top');
    assert.equal(foot[at(a, 5, 10)], 0, 'far from it');
    const steep = ruleWeights(a, { where: { slope: { min: 40 } } }).weights;
    assert.ok(steep[at(a, 20, 10)] > 0.9 && steep[at(a, 5, 10)] === 0);
});

test('a rule measures from the samples it is given, and leaves alone the ones it keeps', () => {
    const a = ground();
    const n = a.nx * a.ny;
    // (a dock's planks along y = 10, as an import's original ground marks them)
    const dock = sampleBits(n, k => Math.abs(Math.floor(k / a.nx) * SPACING - 10) < 0.5);
    const beside = ruleWeights(a, { where: { samples: { bits: dock, min: 0.5, max: 3 } } }).weights;
    assert.equal(beside[at(a, 5, 10)], 0, 'on the planks');
    assert.equal(beside[at(a, 5, 12)], 1, 'beside them');
    assert.equal(beside[at(a, 5, 20)], 0, 'far off');
    const kept = ruleWeights(a, { keep: dock }).weights;
    assert.equal(kept[at(a, 5, 10)], 0);
    assert.equal(kept[at(a, 5, 20)], 1);
    assert.throws(() => applyCommand(a, { type: 'rule', action: 'raise', amount: 1, keep: sampleBits(n - 9, () => false) }), /keep/);
});

test('noise keeps about its cover of the ground, the same for the same seed', () => {
    const a = ground();
    const rule = { region: { x0: 0, y0: 0, x1: 18, y1: 18 }, noise: { scale: 6, cover: 0.4, seed: 7 } };
    const { weights, rect } = ruleWeights(a, rule);
    let kept = 0,
        all = 0;
    for (let j = rect.j0; j <= rect.j1; j++)
        for (let i = rect.i0; i <= rect.i1; i++) {
            all++;
            kept += weights[j * a.nx + i];
        }
    assert.ok(kept / all > 0.25 && kept / all < 0.55, `kept ${kept / all}`);
    assert.deepEqual(ruleWeights(a, rule).weights, weights);
    assert.notDeepEqual(ruleWeights(a, { ...rule, noise: { ...rule.noise, seed: 8 } }).weights, weights);
});

test('a rule paints, raises and scatters only where its conditions hold, and undo takes it back', () => {
    const a = ground();
    const before = a.materials.slice();
    applyCommand(a, { type: 'rule', action: 'paint', texture: 'grassLong', where: { water: { min: 0.5, max: 3, soft: 1 } } });
    const grass = a.palette.indexOf('grassLong');
    assert.equal(a.materials[at(a, 10, 35.5)], grass);
    assert.notEqual(a.materials[at(a, 10, 10)], grass);
    a.undo();
    assert.deepEqual(a.materials, before);

    const h = a.heights[at(a, 5, 10)];
    applyCommand(a, { type: 'rule', action: 'raise', amount: 1, where: { cliff: { min: 6, soft: 0 }, height: { max: 6 } } });
    assert.ok(Math.abs(a.heights[at(a, 5, 10)] - h - 1) < 1e-5, 'flat ground far from the cliff');
    assert.equal(a.heights[at(a, 19, 10)], 5, 'the cliff foot stays');
    assert.equal(a.heights[at(a, 25, 10)], 11, 'the top stays');

    const models = [{ model: 'tree_a', appearance: 1 }];
    const cmd = { type: 'rule', action: 'scatter', models, density: 20, seed: 3, steep: false, region: { x0: 0, y0: 0, x1: 18, y1: 18 } };
    const n = a.objects.length;
    applyCommand(a, { ...cmd, where: { height: { min: 50 } } });
    assert.equal(a.objects.length, n, 'nowhere meets it');
    applyCommand(a, cmd);
    const placed = a.objects.slice(n);
    assert.ok(placed.length > 30, `${placed.length} placed`);
    assert.ok(placed.every(o => o.x <= 18 && o.y <= 18 && o.model === 'tree_a'));
    a.undo();
    applyCommand(a, cmd);
    assert.deepEqual(
        a.objects.slice(n).map(o => [o.x, o.y]),
        placed.map(o => [o.x, o.y]),
        'the same seed places the same',
    );
    a.undo();
    // (an import tile's fixed part spans its tile: the scatter places around its middle all the same; a thing there it keeps from)
    a.objects.push({ id: a.nextObjectId++, model: '@import:rules:0000', x: 5, y: 5, z: 5 });
    applyCommand(a, cmd);
    assert.ok(
        a.objects.some(o => o.model === 'tree_a' && Math.hypot(o.x - 5, o.y - 5) < 1.5),
        'beside a tile’s fixed part',
    );
    a.undo();
    a.objects.push({ id: a.nextObjectId++, model: '@import:rules:0000_0', x: 5, y: 5, z: 5 });
    applyCommand(a, cmd);
    assert.ok(!a.objects.some(o => o.model === 'tree_a' && Math.hypot(o.x - 5, o.y - 5) < 1.5), 'not on a thing');
    a.undo();
    // (nor is it a thing to measure from)
    const far = ruleWeights(a, { where: { objects: { min: 3 } } }).weights;
    assert.equal(far[at(a, 40, 40)], 1);
    const r = applyCommand(a, cmd);
    assert.ok(r.skipped.near > 0 && r.added.length > 0, 'it says what it skipped');
});

test('a rule that cannot be applied is refused', () => {
    const a = ground();
    assert.throws(() => applyCommand(a, { type: 'rule', action: 'melt' }), /action/);
    assert.throws(() => applyCommand(a, { type: 'rule', action: 'paint' }), /texture/);
    assert.throws(() => applyCommand(a, { type: 'rule', action: 'raise', amount: 50 }), /amount/);
    assert.throws(() => applyCommand(a, { type: 'rule', action: 'paint', texture: 'x', where: { wetness: { min: 1 } } }), /no condition/);
    assert.throws(() => applyCommand(a, { type: 'rule', action: 'paint', texture: 'x', where: { slope: {} } }), /min or a max/);
});
