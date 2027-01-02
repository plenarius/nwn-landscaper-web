// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../modules.js';

const { treesIn, looseWeeds, oldTrees, forestUnder, replant, roofArea, seededRandom, treePlaceables } = await import('../modernise.js');
const { patchesOf } = await import('../ground.js');
const { kindOf } = await import('../pieces.js');

/** A model of `parts`, `[texture, triangles]` each. */
const model = (...parts) => {
    const m = { positions: [], groups: [], min: [0, 0, 0], max: [0, 0, 0] };
    for (const [texture, tris] of parts) {
        m.groups.push([texture, m.positions.length / 3, tris.length]);
        m.positions.push(...tris.flat());
    }
    for (const p of m.positions) for (const k of [0, 1, 2]) [m.min[k], m.max[k]] = [Math.min(m.min[k], p[k]), Math.max(m.max[k], p[k])];
    return m;
};
/** A trunk from `z0` up to `z1` at (x, y): three sides. */
const trunk = (x, y, z0, z1) => {
    const c = [0, 1, 2].map(k => [x + 0.3 * Math.cos(2.1 * k), y + 0.3 * Math.sin(2.1 * k)]);
    return [0, 1, 2].map(k => [
        [...c[k], z0],
        [...c[(k + 1) % 3], z0],
        [...c[k], z1],
    ]);
};
/** A crown round (x, y): `n` rings of small leaves from `z0` to `z1`, as wide as `r(t)` (t 0 at its foot to 1). */
const crown = (x, y, z0, z1, r, n = 12) =>
    Array.from({ length: n * 8 }, (_, k) => {
        const t = Math.floor(k / 8) / (n - 1),
            a = (k * Math.PI) / 4;
        const [u, v, z] = [x + r(t) * Math.cos(a), y + r(t) * Math.sin(a), z0 + t * (z1 - z0)];
        return [
            [u, v, z],
            [u + 0.3, v, z],
            [u, v + 0.3, z + 0.2],
        ];
    });

test('each tree of a piece is found by its trunk, with its height and kind; a log is none', () => {
    const m = model(
        [
            'ttf01_bark01',
            [...trunk(-3, 0, 0, 9), ...trunk(3, 1, 0, 14), ...trunk(0, 4, 0, 16), ...trunk(0, -4, 0, 0.8), ...trunk(-3, 3, 5, 7)],
        ],
        ['ttr01_treefol02', [...crown(-3, 0, 4, 10, t => 3.5 * Math.sin(0.6 + 2 * t)), ...crown(3, 1, 2, 15, t => 3 * (1 - t) + 0.2)]],
        ['ttf01_rock00', trunk(6, 6, 0, 1)],
    );
    const { trees, roof } = treesIn(m, () => 0);
    assert.deepEqual(
        trees.map(t => [Math.round(t.x), Math.round(t.y) + 0, Math.round(t.height), t.kind]),
        [
            [-3, 0, 10, 'broadleaf'],
            [3, 1, 15, 'conifer'],
            [0, 4, 16, 'bare'],
        ],
    );
    assert.equal(roof.length, 0);
});

test('a forest wall’s painted roof becomes trees under it, clear of those that stand', () => {
    const flat = (x, y) => [
        [
            [x, y, 5],
            [x + 5, y, 5],
            [x + 5, y + 5, 5],
        ],
        [
            [x, y, 5],
            [x + 5, y + 5, 5],
            [x, y + 5, 5],
        ],
    ];
    const wall = model(
        ['ttr01_bark01', trunk(1, 1, 0, 12)],
        ['ttr01_treefol01', [...flat(0, 0), ...flat(5, 0), ...flat(0, 5), ...flat(5, 5)]],
    );
    const a = { groundAt: () => 2 };
    const old = oldTrees(a, [
        { object: { id: 4, x: 10, y: 20, z: 2 }, model: wall },
        { object: { id: 5, x: 0, y: 0, z: 2 }, model: model(['ttr01_leaf01', trunk(0, 0, 0, 1)]) },
    ]);
    assert.deepEqual([old.gone, old.left, old.trees.length], [[4], [5], 1]);
    assert.ok(Math.abs(old.trees[0].x - 11) < 0.1 && Math.abs(old.trees[0].y - 21) < 0.1);
    assert.equal(Math.round(roofArea(old.roof)), 100);
    const wood = forestUnder(old.roof, old.trees, 3, 100, 100, seededRandom(3));
    assert.ok(wood.length >= 5 && wood.length <= 16, `${wood.length} trees`);
    for (const p of wood) {
        assert.ok(p.x >= 10 && p.x <= 20 && p.y >= 20 && p.y <= 30, 'under the roof');
        assert.ok(Math.hypot(p.x - old.trees[0].x, p.y - old.trees[0].y) >= 2.1, 'clear of the tree');
    }
});

test('a new tree is of the old one’s kind and as tall as its model goes; the same seed plants the same', () => {
    const models = [
        { model: 'maple', kind: 'broadleaf', height: 10 },
        { model: 'oak', kind: 'broadleaf', height: 11 },
        { model: 'shrub', kind: 'broadleaf', height: 4 },
        { model: 'spruce', kind: 'conifer', height: 16 },
    ];
    const old = [
        { x: 1, y: 2, height: 12, kind: 'broadleaf' },
        { x: 3, y: 4, height: 40, kind: 'conifer' },
        { x: 5, y: 6, height: 16, kind: 'bare' },
    ];
    const plant = seed => replant(old, models, { min: 0.7, max: 1.35, rand: seededRandom(seed) });
    const [a, b, c] = plant(1);
    assert.ok(a.model === 'maple' || a.model === 'oak');
    assert.ok(Math.abs(a.scale * models.find(m => m.model === a.model).height - 12) < 0.01);
    assert.deepEqual([b.model, b.scale, c.model, c.scale], ['spruce', 1.35, 'spruce', 1]);
    assert.deepEqual(plant(1), plant(1));
    assert.ok(new Set([...Array(20).keys()].map(s => plant(s)[0].model)).size === 2, 'not always the same one');
});

test('a tree placeable a player harvests is told as in use', async () => {
    const tree = model(['bark', trunk(0, 0, 0, 6)], ['leaf', crown(0, 0, 3, 8, () => 2)]);
    const list = [
        { key: 'a', kind: 'placeable', model: 't', name: 'Tree', tag: 'Tree_Apple', x: 1, y: 1, fields: { OnUsed: '', Useable: 0 } },
        {
            key: 'b',
            kind: 'placeable',
            model: 't',
            name: 'Orange Tree',
            tag: 'x',
            x: 2,
            y: 1,
            fields: { OnUsed: 'pick_fruit', Useable: 1 },
        },
        { key: 'c', kind: 'placeable', model: 'f', name: 'Fence', tag: 'street', x: 2, y: 1, fields: {} },
        { key: 'd', kind: 'creature', model: 't', name: 'Tree', x: 2, y: 1, fields: {} },
    ];
    const found = await treePlaceables(list, async m => (m === 't' ? tree : model(['wood', trunk(0, 0, 0, 3)])));
    assert.deepEqual(
        found.map(t => [t.key, t.in_use]),
        [
            ['a', false],
            ['b', true],
        ],
    );
});

test('a house with ivy and a tree against it is a structure', () => {
    const groups = ['tcn01_bark02', 'tcn01_leaf01', 'tcn01_treefol02', 'tcn01_plstr06', 'tcn01_roof01'].map(t => [t, 0, 1]);
    assert.equal(kindOf({ groups }), 'structure');
    assert.equal(kindOf({ groups: groups.slice(0, 3) }), 'tree');
});

test('a garden bed shows in an import’s ground as one whole patch, where it is', () => {
    const a = { nx: 33, ny: 17 };
    const texture = new Uint8Array(a.nx * a.ny).fill(1);
    // (a bed of 9 by 5 samples, its middle at sample 12, 6; and its texture once more, alone)
    for (let j = 4; j <= 8; j++) for (let i = 8; i <= 16; i++) texture[j * a.nx + i] = 2;
    texture[15 * a.nx + 30] = 2;
    const ground = { texture, textures: [{ name: 'grass' }, { name: 'soil' }, { name: 'nowhere' }] };
    const [grass, soil, none] = patchesOf(ground, a);
    assert.equal(grass.patches, 1);
    assert.deepEqual(soil, { patches: 2, largest: { m2: 18, x: 7.5, y: 3.8 } });
    assert.deepEqual(none, { patches: 0, largest: null });
    assert.deepEqual(patchesOf({ textures: [{ name: 'grass' }], texture: null }, a), [{ patches: 0, largest: null }], 'an older engine');
});

test('loose weeds go; crops in a kept bed, and a rock with a weed on it, stay', () => {
    const tuft = [
        [
            [0, 0, 0],
            [0.5, 0, 0],
            [0, 0, 1],
        ],
    ];
    const at = (id, x, m) => ({ object: { id, x, y: 0, z: 0 }, model: m });
    const pieces = [
        at(1, 2, model(['ttr01_leaf01', tuft])),
        at(2, 20, model(['ttr01_leaf02', tuft])),
        at(3, 2, model(['ttr01_leaf01', tuft], ['ttr01_rock00', tuft])),
        at(4, 2, model(['ttf01_black', tuft], ['ttf01_leaf01', tuft])),
        at(5, 2, model()),
    ];
    assert.deepEqual(
        looseWeeds(pieces, x => x > 10),
        [1, 4],
    );
});
