// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// Entrances (entrance.js): an entrance from before kinds is the cave it was; each kind's shape and dressing are landscaper's
// (src/generator/entrance.rs, `the_kinds_shapes_and_dressing_are_the_editors`, prints the same); a new one of each kind is
// planned with its options.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import './browser.js';

const { Area } = await import('../js/area.js');
const { scenery, dressing, under, top, options, plan, partsOf, checkEntrance, carve, at: entranceAt } = await import('../js/entrance.js');

const h = (x, _y) => Math.max(0, x - 20);
const base = { id: 1, x: 20, y: 30, dir: 0, width: 4, depth: 4, floor: 0 };

/** Its parts and their triangles, the rock's, the sum of every corner of them (to 10 m) and its dressing. */
function signature(e) {
    const sc = scenery(e, h);
    const parts = Object.entries(sc.parts)
        .map(([p, t]) => `${p}:${t.length / 9}`)
        .join(',');
    const sum = Object.values(sc.parts)
        .flat()
        .concat(sc.rock)
        .reduce((a, v) => a + v, 0);
    const d = dressing(e)
        .map(o => `${o.model}@${o.x.toFixed(2)},${o.y.toFixed(2)},${o.z.toFixed(2)}`)
        .join(' ');
    return `${parts} rock:${sc.rock.length / 9} sum:${Math.round(sum / 10) * 10} | ${d}`;
}

test('an entrance from before kinds is the cave it was, its arch as landscaper builds it', () => {
    const e = { ...base, x: 20, y: 30 };
    assert.deepEqual(options(e), { kind: 'cave', height: 2.9, closure: 'open', approach: 'level', rise: 0, dressing: [] });
    // (landscaper's the_roof_follows_the_hill_and_the_editor_agrees)
    assert.equal([under(e, 2, 0), top(e, 2, 0, h), top(e, 3.9, 0, h)].map(v => v.toFixed(4)).join(' '), '2.8969 3.5969 4.5433');
    assert.equal(Object.keys(scenery(e, h).parts).length, 0);
});

test("each kind's shape and dressing are landscaper's", () => {
    assert.equal(
        signature({ ...base, kind: 'gate', width: 4.4, rise: 1.5 }),
        'face:28,lintel:20,pillars:60,steps:50 rock:252 sum:66200 | plc_l09@18.75,34.00,0.00 plc_l10@18.75,26.00,0.00',
    );
    assert.equal(
        signature({ ...base, kind: 'adit', width: 3 }),
        'timbers:60,rails:130 rock:208 sum:63010 | plc_rock03@17.00,33.10,-0.10 plc_rock01@17.90,32.70,0.00 plc_rock03@17.60,27.20,0.00',
    );
    assert.equal(signature({ ...base, kind: 'stairwell', width: 2.4, depth: 2.5, rise: 3 }), 'steps:100,walls:116 rock:116 sum:49800 | ');
    assert.equal(signature({ ...base, kind: 'choked', closure: 'vines' }), 'vines:76 rock:220 sum:47150 | ');
});

test('a new entrance of each kind takes its options; a gate climbs steps, a stair goes down, a sinkhole is a pit', () => {
    const a = Area.create('ek', 6, 'flat', 0);
    for (let j = 0; j < a.ny; j++) for (let i = 0; i < a.nx; i++) a.heights[j * a.nx + i] = Math.min(9, Math.max(0, j * 0.625 - 30));
    const N = Math.PI / 2;
    const gate = plan(a, { x: 25, y: 33 }, N, { kind: 'gate' }).entrance;
    assert.equal(gate.closure, 'double');
    assert.ok(gate.rise >= 0.9 && gate.rise <= 3, `${gate.rise}`);
    assert.deepEqual(
        partsOf(gate).map(([p]) => p),
        ['face', 'pillars', 'lintel', 'steps'],
    );
    const stair = plan(a, { x: 25, y: 15 }, N, { kind: 'stairwell' }).entrance;
    assert.ok(stair.floor < -2.5, `a stair down's floor ${stair.floor}`);
    const sink = plan(a, { x: 25, y: 15 }, N, { kind: 'sinkhole' }).entrance;
    assert.ok(sink.floor <= -4 && sink.rise >= 4, `a sinkhole's floor ${sink.floor}, rise ${sink.rise}`);
    // (its pit and its mouth in one tile: the game can't route from a pit in one tile to a mouth in the next)
    const tileOf = u => [entranceAt(sink, u, 0)].map(([x, y]) => `${Math.floor(x / 10)},${Math.floor(y / 10)}`)[0];
    assert.equal(tileOf(-6), tileOf(sink.depth));
    // (a maw's floor and apron rock: a cave, not a lawn)
    const maw = { ...plan(a, { x: 30, y: 33 }, N, { kind: 'cave', size: 'maw' }).entrance, x: 30, y: 30, floor: 0 };
    const g = Area.create('ep', 6, 'flat', 0);
    carve(g, maw, 7);
    const paintAt = (u, v) => [entranceAt(maw, u, v)].map(([x, y]) => g.materials[Math.round(y / 0.625) * g.nx + Math.round(x / 0.625)])[0];
    assert.deepEqual([paintAt(0, 0), paintAt(-1.2, 0), paintAt(1, 4)], [7, 7, 7]);
    const crawl = plan(a, { x: 5, y: 33 }, N, { kind: 'cave', size: 'crawl' }).entrance;
    assert.deepEqual([crawl.width, crawl.height, crawl.depth], [1.4, 1.2, 3]);
    assert.doesNotThrow(() => checkEntrance(gate));
    assert.throws(() => checkEntrance({ ...gate, textures: { steps: 'Not a name' } }), /texture's name/);
});
