// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// The camera's orbit point put back on the ground before each move (camanchor.js, view.js anchorTarget): after a long session
// it had drifted a metre from the camera, in the air, and the wheel, a drag and a turn all barely moved the view.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anchorDistance } from '../js/camanchor.js';

const down45 = -Math.SQRT1_2;

test('the orbit point goes where the view meets the ground', () => {
    assert.equal(anchorDistance({ hit: 42.5, camY: 30, dirY: down45, level: 0, min: 1, max: 500 }), 42.5);
});

test('a point that drifted a metre off the camera goes back to the ground in view', () => {
    // The ground at the view's centre is 60 m away: the wheel and a drag move by that again, not by a metre.
    assert.equal(anchorDistance({ hit: 60, camY: 40, dirY: -0.6, level: 5, min: 1, max: 500 }), 60);
});

test('past the ground, the level under the camera stands in for it', () => {
    // 30 m up looking 45 degrees down at a level 10 m up: 20 m down, so 20√2 along the line.
    const d = anchorDistance({ hit: null, camY: 30, dirY: down45, level: 10, min: 1, max: 500 });
    assert.ok(Math.abs(d - 20 * Math.SQRT2) < 1e-9, `${d}`);
});

test('kept within the zoom limits', () => {
    assert.equal(anchorDistance({ hit: 0.2, camY: 6, dirY: -1, level: 5, min: 1, max: 500 }), 1);
    assert.equal(anchorDistance({ hit: 2000, camY: 6, dirY: -0.01, level: 5, min: 1, max: 500 }), 500);
    assert.equal(anchorDistance({ hit: null, camY: 6, dirY: -0.001, level: 5, min: 1, max: 500 }), 500);
});

test('a view that meets no ground and looks level or up leaves the point where it is', () => {
    assert.equal(anchorDistance({ hit: null, camY: 30, dirY: 0, level: 10, min: 1, max: 500 }), null);
    assert.equal(anchorDistance({ hit: null, camY: 30, dirY: 0.2, level: 10, min: 1, max: 500 }), null);
    // (below the level, looking down: it is behind the camera)
    assert.equal(anchorDistance({ hit: null, camY: 3, dirY: down45, level: 10, min: 1, max: 500 }), null);
});
