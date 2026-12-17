// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// A wide object (an imported tile's rock formation, metres across) follows the ground under its whole base, not its origin
// alone (footing.js followFrom, the command's `bases`): ground raised unevenly under it leaves no part of its base hanging over
// the ground, where following its origin left a gap under its edge. The editor gives the edits that move the ground those bases
// (edits.js widesFrom), so a replay or another editor of a live session moves it alike.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import './browser.js';

const { Area } = await import('../js/area.js');
const { applyCommand } = await import('../js/commands.js');
const { edit, editsFor, editLog, widesFrom, replayEdits } = await import('../js/edits.js');
const { footPoints, widesOf } = await import('../js/footing.js');

/** A 6 by 6 m base around its origin: a formation. */
const BOX = [-3, -3, 3, 3];
const fresh = () => {
    const a = Area.create('wf', 4, 'flat', 5);
    a.created = 'test';
    a.undoStack = [];
    a.redoStack = [];
    const b = Area.fromJSON(JSON.parse(JSON.stringify(a.toJSON())));
    applyCommand(b, {
        type: 'add',
        list: 'objects',
        values: [
            { id: 1, model: 'formation', x: 20, y: 20, z: 5, bearing: 0.4, scale: 1, solid: true, baked: true },
            { id: 2, model: 'pebble', x: 30, y: 20, z: 5, bearing: 0, scale: 1, solid: true, baked: true },
        ],
    });
    return b;
};
/** A raise stroke over (x, y), its radius 4 m (unless `more` says): the ground rises most at its middle, less towards its edge. */
const raise = (x, y, more = {}) => ({
    type: 'stroke',
    tool: 'raise',
    radius: 4,
    strength: 1,
    points: Array.from({ length: 30 }, () => ({ x, y, dt: 0.05 })),
    ...more,
});
/** How far object `id`'s base hangs over the ground at worst (m; 0 or less: none of it does), its base `box`, against how it
 *  stood on the ground `before` (heights as they were) when it was at `z0`. */
function hangs(a, before, id, z0, box = BOX) {
    const o = a.objects.find(q => q.id === id);
    const was = Area.fromJSON(before);
    return Math.max(...footPoints(o, box).map(([x, y]) => o.z - z0 - (a.groundAt(x, y) - was.groundAt(x, y))));
}
const bases = { formation: BOX };

test('ground raised unevenly under a wide object leaves none of its base hanging; followed by its origin, its edge hung', () => {
    // (at the origin, the middle of the brush: the ground rises most there)
    const a = fresh(),
        before = a.toJSON();
    applyCommand(a, raise(20, 20, { radius: 9, bases }));
    const rose = a.groundAt(20, 20) - 5;
    assert.ok(rose > 1, `the ground rose: ${rose}`);
    const f = a.objects.find(o => o.id === 1);
    assert.ok(f.z > 6, `it rose too: ${f.z}`);
    assert.ok(f.z - 5 < rose, 'by less than at its origin');
    assert.ok(hangs(a, before, 1, 5) <= 1e-3, `no part of it hangs: ${hangs(a, before, 1, 5)}`);
    // (the narrow one, away from the brush, stays)
    assert.equal(a.objects.find(o => o.id === 2).z, 5);
    // Without its base, as before: it rose with its origin, and its edge hung over the ground.
    const b = fresh();
    applyCommand(b, raise(20, 20, { radius: 9 }));
    assert.ok(Math.abs(b.objects.find(o => o.id === 1).z - 5 - rose) < 2e-3);
    assert.ok(hangs(b, before, 1, 5) > 0.3, `followed by its origin it hung: ${hangs(b, before, 1, 5)}`);
});

test('a brush at its edge sinks that edge in, and the ground lowered under part of it brings it down with it', () => {
    const a = fresh(),
        before = a.toJSON();
    applyCommand(a, raise(23, 20, { bases }));
    assert.ok(a.groundAt(23, 20) > 6, 'the ground rose under its east edge');
    assert.ok(Math.abs(a.objects.find(o => o.id === 1).z - 5) < 2e-3, 'its west edge is where it was: it stays');
    const c = fresh(),
        was = c.toJSON();
    applyCommand(c, raise(17, 20, { tool: 'lower', bases }));
    assert.ok(c.objects.find(o => o.id === 1).z < 5 - 0.5, 'down by as much as the ground went down under it');
    assert.ok(hangs(c, was, 1, 5) <= 1e-3, `none of it hangs: ${hangs(c, was, 1, 5)}`);
});

test('a cliff drawn under a wide object leaves none of it hanging either', () => {
    const a = fresh(),
        before = a.toJSON();
    applyCommand(a, {
        type: 'curve',
        featureKind: 'cliff',
        anchors: [
            { x: 5, y: 18 },
            { x: 35, y: 18 },
        ],
        side: 'left',
        width: 10,
        height: 3,
        falloff: 4,
        rough: 0,
        bases,
    });
    assert.ok(a.groundAt(20, 22) > 6, 'the ground rose north of it');
    assert.ok(hangs(a, before, 1, 5) <= 1e-3, `none of it hangs: ${hangs(a, before, 1, 5)}`);
});

test('the editor gives an edit that moves the ground the wide objects’ bases, and its log replays to the same area', () => {
    // (as the editor opens it: from its JSON)
    const a = Area.fromJSON(JSON.parse(JSON.stringify(fresh().toJSON())));
    editsFor(a, { keepStart: true });
    widesFrom(area => widesOf(area, m => (m === 'formation' ? { min: [-3, -3], max: [3, 3] } : { min: [-0.2, -0.2], max: [0.2, 0.2] })));
    try {
        edit(a, raise(20, 20));
        edit(a, { type: 'add', list: 'objects', values: [{ id: 3, model: 'pebble', x: 5, y: 5, z: 5, bearing: 0, scale: 1 }] });
        const [stroke, add] = editLog();
        assert.deepEqual(stroke.bases, { formation: BOX }, 'the wide one alone');
        assert.ok(!('bases' in add), 'an edit that moves no ground carries none');
        assert.ok(hangs(a, fresh().toJSON(), 1, 5) <= 1e-3);
        const r = replayEdits();
        assert.equal(r.same, true, JSON.stringify(r));
    } finally {
        widesFrom(null);
    }
});
