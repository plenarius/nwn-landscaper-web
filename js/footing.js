// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// Where a placed or scattered object meets the ground: its base, not its whole bounding box. A tree's crown can reach metres
// past its trunk; on a slope the lowest ground under the crown's box is far below the trunk, and the tree sank to its crown.

import * as dm from './dmath.js';

/** How far above a model's lowest point its drawn triangles still count as its base (m). Measured on the game's trees,
 *  bushes, rocks, ferns and flowers: by 0.3 m their stems and trunks are full width (a fern is 1.1 by 0.6 m at 0.2 m, 1.3 by
 *  0.9 m at 0.3 m), and above it drooping limbs start to count (a willow's base grows from 4.7 m at 0.3 m to 6.2 m at 0.4 m). */
export const BASE_BAND = 0.3;

const bases = new WeakMap();

/** The box an object of model `flat` (the engine's `/api/model`) stands on, in model metres: `{ min: [x, y], max: [x, y] }`, or
 *  null when the model has none. Its walkmesh's footprint when it has one (where it blocks walking: a tree's trunk); else its
 *  drawn triangles within BASE_BAND of its lowest point, cut at that height (a bush's stem, a rock's foot). */
export function baseOf(flat) {
    if (bases.has(flat)) return bases.get(flat);
    const box = { min: [Infinity, Infinity], max: [-Infinity, -Infinity] };
    const add = (x, y) => {
        box.min[0] = Math.min(box.min[0], x);
        box.min[1] = Math.min(box.min[1], y);
        box.max[0] = Math.max(box.max[0], x);
        box.max[1] = Math.max(box.max[1], y);
    };
    if (flat.footprint?.length) {
        for (const t of flat.footprint) for (const [x, y] of t) add(x, y);
    } else {
        const p = flat.positions ?? [];
        const cut = (flat.min?.[2] ?? 0) + BASE_BAND;
        for (let k = 0; k + 2 < p.length; k += 3) {
            const t = [p[k], p[k + 1], p[k + 2]];
            for (let e = 0; e < 3; e++) {
                const a = t[e],
                    b = t[(e + 1) % 3];
                if (a[2] <= cut) add(a[0], a[1]);
                // An edge crossing the cut adds where it crosses: a trunk drawn as one tall triangle still has its width there.
                if (a[2] <= cut !== b[2] <= cut) {
                    const f = (cut - a[2]) / (b[2] - a[2]);
                    add(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
                }
            }
        }
    }
    const base = box.min[0] <= box.max[0] ? box : null;
    bases.set(flat, base);
    return base;
}

/** The points (area metres, `[x, y]`) object `o` stands on: its base's four corners and middle, turned by its bearing and
 *  sized by its scale; its origin alone when its model has no base. */
export function basePoints(o, flat) {
    return pointsOnBase(o, baseOf(flat));
}

/** basePoints with the model's base (baseOf) already worked out: what an edit command carries in place of the model. */
export function pointsOnBase(o, base) {
    if (!base) return [[o.x, o.y]];
    const c = dm.cos(o.bearing),
        s = dm.sin(o.bearing);
    const [x0, y0] = base.min,
        [x1, y1] = base.max;
    const local = [
        [x0, y0],
        [x1, y0],
        [x0, y1],
        [x1, y1],
        [(x0 + x1) / 2, (y0 + y1) / 2],
    ];
    return local.map(([x, y]) => [o.x + (c * x - s * y) * o.scale, o.y + (s * x + c * y) * o.scale]);
}

/** Whether the ground under object `o` (its model's base `base`, baseOf) suits it: walkable and dry at every corner and the
 *  middle, not only under its origin (a bush at a lake's edge stood in the water). On the band, its own slopes and water. */
export function firmUnder(area, o, base) {
    return pointsOnBase(o, base).every(([x, y]) => area.firmAt(x, y));
}

/** The height object `o` stands at: the lowest ground (`heightAt(x, y)`) under its base, so no corner of it floats. */
export function groundUnder(o, flat, heightAt) {
    return Math.min(...basePoints(o, flat).map(([x, y]) => heightAt(x, y)));
}

/** (x, y) kept where placed object `o` may stand on `area`: a baked one anywhere on the area or its band (the engine draws it in
 *  the scenery past the edge), a placeable (object mode) inside the area, as the game has no objects past its edge. */
export function keepPlaced(area, o, x, y) {
    const r = o.baked === false ? 0 : (area.band?.offset ?? 0);
    const keep = (v, size) => Math.min(size + r, Math.max(r ? -r : 0, Number.isFinite(v) ? v : 0));
    return [keep(x, area.sizeX), keep(y, area.sizeY)];
}

/** How far (m) from its origin an object's base must reach for it to follow the ground under its whole base, not its origin
 *  alone: a movable rock formation an import keeps is metres across, and the ground a brush raises under it rises unevenly. */
export const WIDE = 1;

/** The bases (baseOf, as `[x0, y0, x1, y1]` to the centimetre, outward) of the models of `area`'s objects that reach past WIDE,
 *  by model, from `baseFor(model)` (null when not known): what a command that moves the ground carries (commands.js), so every
 *  editor of a live session moves them alike. Null when there are none. */
export function widesOf(area, baseFor) {
    const out = {};
    let any = false;
    for (const o of area.objects) {
        if (o.model in out) continue;
        const b = baseFor(o.model);
        if (!b || Math.max(...[...b.min, ...b.max].map(Math.abs)) * (o.scale ?? 1) <= WIDE) continue;
        out[o.model] = [
            Math.floor(b.min[0] * 100) / 100,
            Math.floor(b.min[1] * 100) / 100,
            Math.ceil(b.max[0] * 100) / 100,
            Math.ceil(b.max[1] * 100) / 100,
        ];
        any = true;
    }
    return any ? out : null;
}

/** The points (area metres) under object `o` whose ground it follows: a grid over its base (`box`, widesOf's) at most 1.25 m
 *  apart, turned and sized as it is; its origin alone without one. */
export function footPoints(o, box) {
    if (!box) return [[o.x, o.y]];
    const [x0, y0, x1, y1] = box,
        s = o.scale ?? 1;
    const n = v => Math.min(8, Math.ceil((v * s) / 1.25)) + 1;
    const nx = n(x1 - x0),
        ny = n(y1 - y0);
    const c = dm.cos(o.bearing),
        sn = dm.sin(o.bearing);
    const pts = [];
    for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
            const x = x0 + ((x1 - x0) * i) / (nx - 1),
                y = y0 + ((y1 - y0) * j) / (ny - 1);
            pts.push([o.x + (c * x - sn * y) * s, o.y + (sn * x + c * y) * s]);
        }
    return pts;
}

/** Each of `area`'s objects with the ground under its origin and its own height, as a Map from the object (its record) to
 *  `[ground, z, under, box]`: where they stand before the ground changes, for followFrom. For an object whose model has a base
 *  `box` in `bases` (widesOf's), `under` is the ground at each of its footPoints. */
export const standing = (area, bases = null) =>
    new Map(
        area.objects.map(o => {
            const box = bases?.[o.model];
            return [o, [area.groundAt(o.x, o.y), o.z, box ? footPoints(o, box).map(([x, y]) => area.groundAt(x, y)) : null, box]];
        }),
    );

/** Moves each of `area`'s objects up or down by as much as the ground under its origin moved since `start` (standing's), which
 *  may be several changes back, keeping its height above or below it (one on a bridge or hung on a wall too), as a new record
 *  (so the view and undo see it moved), its height to the millimetre a save keeps. A wide one (standing's `under`) moves by the
 *  least the ground under its base moved, so no part of its base is left hanging over ground that rose more than its origin's
 *  (it sinks a little where the ground rose more instead). One with `fixed` keeps its height. A brush stroke's objects follow
 *  from where they stood when it began, so its many points don't add up their rounding. `start` follows the records it
 *  replaces. Returns the moved objects. */
export function followFrom(area, start) {
    const out = [];
    area.objects = area.objects.map(o => {
        const s = start.get(o);
        // (one that keeps its height: a kept dock or ship deck, its own floor whatever the ground under it does)
        if (!s || o.fixed) return o;
        const d = s[2]
                ? Math.min(...footPoints(o, s[3]).map(([x, y], k) => area.groundAt(x, y) - s[2][k]))
                : area.groundAt(o.x, o.y) - s[0],
            z = d ? Math.round((s[1] + d) * 1000) / 1000 : s[1];
        if (z === o.z) return o;
        const next = { ...o, z };
        start.delete(o);
        start.set(next, s);
        out.push(next);
        return next;
    });
    return out;
}
