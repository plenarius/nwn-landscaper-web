// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// Where a lake goes in the stack among levelled roads (commands.js underRoads), checked by drawing in every order (orders.js):
// under a ford it crosses, under a road beside it, but over a causeway it crosses, and a lake changed to cross a causeway it
// was under for being beside it goes back over it, as if drawn after it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawn, differ, orderFree } from './orders.js';

const { Area } = await import('../js/area.js');

const S = 0.625;
/** Ground at 5 m or more, gently rolling: 5.4 + 0.4 sin(x / 2.5) + 0.03 y. */
const make = () => {
    const a = Area.create('lo', 4, 'flat', 5);
    a.created = 'test';
    for (let j = 0; j < a.ny; j++)
        for (let i = 0; i < a.nx; i++) a.heights[j * a.nx + i] = 5.4 + 0.4 * Math.sin((i * S) / 2.5) + 0.03 * j * S;
    a.floodWater();
    a.undoStack = [];
    a.redoStack = [];
    return Area.fromJSON(JSON.parse(JSON.stringify(a.toJSON())));
};
const k = (a, x, y) => Math.round(y / S) * a.nx + Math.round(x / S);
/** A lake from (5, 5) to (35, `y1`), water at 4.8 m. */
const lake = (y1 = 14, more = {}) => ({
    type: 'curve',
    featureKind: 'stream',
    shape: 'lake',
    anchors: [
        { x: 5, y: 5 },
        { x: 35, y: 5 },
        { x: 35, y: y1 },
        { x: 5, y: y1 },
    ],
    depth: 2,
    bank: 4,
    level: 4.8,
    ...more,
});
/** Lake `l` again in the place of the area's lake (its id). */
const changed = l => a => ({ ...l, id: a.curves.find(c => c.shape).id });
const road = (anchors, ford = false) => ({
    type: 'curve',
    featureKind: 'road',
    anchors: anchors.map(([x, y]) => ({ x, y })),
    width: 4,
    texture: 'floorCobble',
    fade: 1,
    level: true,
    ...(ford && { ford }),
});
const across = ford =>
    road(
        [
            [20, 2],
            [20, 38],
        ],
        ford,
    );
const beside = ford =>
    road(
        [
            [3, 17],
            [37, 17],
        ],
        ford,
    );

test('a lake goes under a ford it crosses, whichever was drawn first: bending along it, straight over its edge, to its shore', () => {
    for (const [what, ford] of [
        [
            'bending along then across',
            road(
                [
                    [3, 17],
                    [15, 17],
                    [25, 8],
                    [37, 8],
                ],
                true,
            ),
        ],
        [
            'along its edge',
            road(
                [
                    [3, 15.5],
                    [37, 15.5],
                ],
                true,
            ),
        ],
        [
            'ending at its shore',
            road(
                [
                    [20, 38],
                    [20, 16],
                ],
                true,
            ),
        ],
    ])
        assert.deepEqual(orderFree(make, [lake(), ford]), [], what);
    assert.deepEqual(orderFree(make, [lake(14, { anchors: lobe }), beside(true)]), [], 'a lobe under the middle of a ford beside it');
});
const lobe = [
    { x: 5, y: 5 },
    { x: 35, y: 5 },
    { x: 35, y: 13 },
    { x: 22, y: 13 },
    { x: 20, y: 17 },
    { x: 18, y: 13 },
    { x: 5, y: 13 },
];

test('a lake drawn after a road beside it and one across it stays over the one across, and goes under the one beside', () => {
    const list = [beside(), across(), lake()];
    // The causeway across drawn before the lake: the lake cuts it, so its water stands where the road crosses it.
    for (const o of [
        [0, 1, 2],
        [1, 0, 2],
        [1, 2, 0],
    ]) {
        const a = drawn(
            make,
            o.map(i => list[i]),
        );
        assert.equal(a.surfaceLevel[k(a, 20, 10)], Math.fround(4.8), `${o}: water where the lake meets the road across`);
        assert.ok(a.heights[k(a, 20, 10)] < 4, `${o}: the road across cut down to the lake's bed`);
    }
    // The road beside drawn before or after the lake: the same.
    assert.deepEqual(
        orderFree(make, list, [
            [1, 0, 2],
            [1, 2, 0],
        ]),
        [],
    );
    // Fords: the lake goes under both, whichever was drawn first; only the two roads' own order shows.
    const fords = [beside(true), across(true), lake()];
    assert.deepEqual(
        orderFree(make, fords, [
            [0, 1, 2],
            [0, 2, 1],
            [2, 0, 1],
        ]),
        [],
    );
    for (const o of [
        [0, 1, 2],
        [1, 0, 2],
    ]) {
        const a = drawn(
            make,
            o.map(i => fords[i]),
        );
        assert.equal(a.heights[k(a, 20, 10)], Math.fround(4.5), `${o}: the ford wading through the lake`);
    }
});

test('a lake changed to cross a causeway it was under for being beside it goes over it, as if drawn after it', () => {
    for (const [what, next] of [
        ['moved across its middle', lake(18)],
        ['a lobe under its middle', lake(14, { anchors: lobe })],
    ]) {
        // The causeway drawn first: as if the lake were drawn as it is now, after it.
        const a = drawn(make, [beside(), lake(), changed(next)]);
        assert.equal(differ(a, drawn(make, [beside(), next])), null, `${what}: causeway, lake`);
        // The lake drawn first: the causeway still over it.
        assert.equal(
            differ(drawn(make, [lake(), beside(), changed(next)]), drawn(make, [next, beside()])),
            null,
            `${what}: lake, causeway`,
        );
        // Undone, as before; redone, as changed.
        const before = drawn(make, [beside(), lake()]);
        a.undo();
        assert.equal(differ(a, before), null, `${what}: undone`);
        a.redo();
        assert.equal(differ(a, drawn(make, [beside(), next])), null, `${what}: redone`);
    }
});
