// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../modules.js';

const { planCliffs, onRamp, nearestSpot, level } = await import('../recliff.js');
const { Area, SPACING } = await import('../../js/area.js');

/** An area `tiles` square, its ground `height(x, y)` metres. */
const ground = (tiles, height) => {
    const a = new Area('t', tiles);
    for (let j = 0; j < a.ny; j++) for (let i = 0; i < a.nx; i++) a.heights[j * a.nx + i] = height(i * SPACING, j * SPACING);
    return a;
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** A shelf 4 m high east of x 40, its edge in steps as tiles leave it, with a ramp 10 m wide up it round y 30. */
const shelf = (x, y) => {
    const edge = 40 + (Math.floor(y / 5) % 2);
    return Math.abs(y - 30) < 5 ? clamp((x - 35) * 0.4, 0, 4) : x > edge ? 4 : 0;
};

test('a tile shelf becomes one cliff as high, run past the area’s edge, with its ramp', () => {
    const plan = planCliffs(ground(8, shelf));
    assert.equal(plan.cliffs.length, 1);
    const [{ anchors, height }] = plan.cliffs;
    assert.equal(height, 4);
    assert.ok(Math.max(...anchors.map(p => p.x)) > 85 && Math.min(...anchors.map(p => p.y)) < -5);
    // its steps are gone: along the shelf's edge the line wanders under half a metre
    const edge = anchors.filter(p => p.x < 60 && p.y > 45 && p.y < 75).map(p => p.x);
    assert.ok(edge.length > 2 && Math.max(...edge) - Math.min(...edge) < 0.5, edge.join());
    assert.equal(plan.ramps.length, 1);
    const [r] = plan.ramps;
    assert.ok(r.from.x < 36 && r.to.x > 44 && r.from.y === r.to.y && Math.abs(r.from.y - 30) < 2 && r.rise === 4, JSON.stringify(r));
});

test('the shelf comes down, a low rise left on it; a mound away from any cliff stays', () => {
    const a = ground(8, (x, y) => Math.max(shelf(x, y), clamp(3 - Math.hypot(x - 15, y - 60) * 0.35, 0, 3)));
    const { heights } = planCliffs(a);
    const at = (x, y) => heights[Math.round(y / SPACING) * a.nx + Math.round(x / SPACING)];
    assert.ok(Math.abs(at(15, 60) - 3) < 0.1);
    assert.ok(at(42, 60) < 0.3 && at(65, 60) > 0.5 && at(65, 60) < 1.5, `${at(42, 60)} ${at(65, 60)}`);
});

test('a dent in a cliff too short to climb is no ramp', () => {
    const plan = planCliffs(ground(8, (x, y) => (Math.abs(y - 30) < 5 ? clamp((x - 39) * 1.1, 0, 4) : x > 40 ? 4 : 0)));
    assert.equal(plan.ramps.length, 0);
});

test('level ground has no cliffs to draw', () => {
    assert.equal(planCliffs(ground(4, () => 0)), null);
});

test('a tree goes to the nearest level spot off the ramps', () => {
    const a = ground(8, (x, _y) => (x > 40 ? 4 : 0)),
        ramps = [{ from: { x: 30, y: 30 }, to: { x: 45, y: 30 }, width: 8 }];
    assert.ok(onRamp(ramps, 38, 32) && !onRamp(ramps, 38, 36));
    const to = nearestSpot(40, 60, 8, (x, y) => level(a, x, y, 1.5, 0.5));
    assert.ok(to && Math.abs(to.x - 40) > 1.4 && Math.abs(to.x - 40) < 3, JSON.stringify(to));
});
