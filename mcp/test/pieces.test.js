// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// An import's baked pieces by kind, and the cliffs a brush would reach: a stroke over an import's cliff tile is caught, one on
// its flat ground or on an area that isn't an import isn't.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../modules.js';

const { Area, SPACING } = await import('../../js/area.js');
const { kindOf, describePiece, cliffTilesUnder } = await import('../pieces.js');

test('a piece is a tile’s fixed part, or what most of its textures say it is', () => {
    assert.equal(kindOf({ fixed: true, groups: [['ttr01_bark01', 0, 9]] }), 'tile');
    const palm = {
        groups: [
            ['ttr01_dirt01', 0, 2],
            ['ttz01_palmbark01', 2, 40],
            ['ttz01_palmfrond', 42, 70],
        ],
        min: [-2, -3, 0],
        max: [3, 2, 6.5],
    };
    assert.deepEqual(describePiece(palm), {
        kind: 'tree',
        size_m: [5, 5, 6.5],
        textures: ['ttr01_dirt01', 'ttz01_palmbark01', 'ttz01_palmfrond'],
    });
    assert.equal(
        kindOf({
            groups: [
                ['ttr01_metaltop', 0, 48],
                ['ttr01_wdfence', 48, 24],
            ],
        }),
        'structure',
    );
    assert.equal(kindOf({ groups: [['ttr01_rock00', 0, 4]] }), 'rock');
    assert.equal(kindOf({ groups: [['xyz_unknown', 0, 4]] }), 'other');
});

test('a brush over an import’s cliff reaches that tile; on its flat ground, a cleared tile, or an area not imported, none', () => {
    const a = Area.create('bay', 3, 'flat', 1);
    // A 5 m cliff along x = 15 m, in tile 01 across: everything east of it 5 m up.
    for (let j = 0; j < a.ny; j++) for (let i = 0; i < a.nx; i++) if (i * SPACING > 15) a.heights[j * a.nx + i] += 5;
    const along = [{ x: 15, y: 5 }];
    assert.deepEqual(cliffTilesUnder(a, along, 2), [], 'not an import: brushes go where they like');
    a.palette = ['@import:bay'];
    assert.deepEqual(cliffTilesUnder(a, along, 2), [], 'its tiles cleared for a rebuild: no pieces left to stretch');
    a.objects = ['0100', '0102'].map((key, id) => ({ id, model: `@import:bay:${key}`, x: 15, y: 5 }));
    assert.deepEqual(cliffTilesUnder(a, along, 2), ['0100']);
    a.objects[0].fixed = true;
    assert.deepEqual(cliffTilesUnder(a, along, 2), [], 'a kept piece holding its height');
    a.objects[0].fixed = false;
    assert.deepEqual(
        cliffTilesUnder(
            a,
            [
                { x: 15, y: 5 },
                { x: 15, y: 25 },
            ],
            2,
        ),
        ['0100', '0102'],
    );
    assert.deepEqual(cliffTilesUnder(a, [{ x: 5, y: 5 }], 3), [], 'flat ground beside it');
});
