// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// What review_area measures of an area, as a player would object to it and the AI's own pictures may not show: the band past
// the edge in streaks, objects floating or buried, steep faces with no rock, and empty, one-texture ground. Each check is a
// number and the places it found; the AI weighs them with the pictures.

import { SPACING } from '../js/area.js';
import { slopes } from '../js/rules.js';

/** Samples out from the edge a streak check starts (the first ring is the edge's own copy). */
const STREAK_FROM = 2;
/** A side of the band is streaked when its paint repeats outward this much more often than along the edge. */
const STREAK_GAP = 0.05;
const STREAK_OUT = 0.97;
/** Metres an object's origin may stand off the ground before it counts as floating, or into it as buried. */
const FLOAT = 0.4;
const BURY = 0.6;
/** Degrees from which ground is a face, and how much of a 10 m cell before it counts. */
const FACE = 50;
const FACE_M2 = 8;
/** A 10 m cell is one texture when one has this share of it. */
const ONE_TEXTURE = 0.9;
const CELL = 10;
/** How many places each check lists. */
const LIST = 12;

const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

/**
 * How the band's paint runs on each side: `outward`, the share of its samples painted as the next one out, and `along`, as
 * the next one along the edge (dry samples only: paint under water isn't seen). The edge carried straight out has outward
 * near 1 and along lower: every detail on the edge a streak 50 m long.
 */
export function bandStreaks(a) {
    const b = a.band;
    if (!b) return null;
    b.sync(a);
    const { n, nx } = b,
        ax = a.nx,
        ay = a.ny;
    const dry = k => Number.isNaN(b.waterLevel[k]);
    const sides = {
        west: { out: [-1, 0], along: [0, 1], i: [0, n - STREAK_FROM], j: [n, n + ay - 2] },
        east: { out: [1, 0], along: [0, 1], i: [n + ax - 1 + STREAK_FROM, b.nx - 2], j: [n, n + ay - 2] },
        south: { out: [0, -1], along: [1, 0], i: [n, n + ax - 2], j: [1, n - STREAK_FROM] },
        north: { out: [0, 1], along: [1, 0], i: [n, n + ax - 2], j: [n + ay - 1 + STREAK_FROM, b.ny - 2] },
    };
    const out = {};
    for (const [side, s] of Object.entries(sides)) {
        let seen = 0,
            sameOut = 0,
            sameAlong = 0;
        for (let j = Math.max(1, s.j[0]); j <= s.j[1]; j++)
            for (let i = Math.max(1, s.i[0]); i <= s.i[1]; i++) {
                const k = j * nx + i,
                    ko = (j + s.out[1]) * nx + i + s.out[0],
                    ka = (j + s.along[1]) * nx + i + s.along[0];
                if (!dry(k)) continue;
                seen++;
                if (b.materials[ko] === b.materials[k]) sameOut++;
                if (b.materials[ka] === b.materials[k]) sameAlong++;
            }
        if (!seen) continue;
        const o = sameOut / seen,
            l = sameAlong / seen;
        out[side] = { outward: round(o, 2), along: round(l, 2), streaked: o > STREAK_OUT && o - l > STREAK_GAP };
    }
    return out;
}

/**
 * Objects (not an import's tile pieces, nor one holding its height) standing off the ground or sunk into it, by their
 * model's box (`boxOf(o)`: `{ min, max }`, or null when unknown: then by its origin alone). Floating: its base above the
 * highest ground under its corners. Sunk: its top below the ground under its corners on average (a wide plant set on a
 * slope at its lowest corner, mostly in the hill).
 */
export function offGround(a, boxOf = () => null) {
    const found = [];
    for (const o of a.objects) {
        if (o.fixed || String(o.model).startsWith('@import:')) continue;
        const m = boxOf(o),
            k = o.scale ?? 1;
        const under = m ? cornersOf(o, m, k).map(([x, y]) => a.groundAt(x, y)) : [a.groundAt(o.x, o.y)];
        const high = Math.max(...under),
            mean = under.reduce((s, v) => s + v, 0) / under.length,
            top = o.z + (m ? m.max[2] * k : 0);
        const lift = o.z + (m ? m.min[2] * k : 0) - high,
            sunk = top - mean;
        if (lift > FLOAT) found.push({ id: o.id, model: o.model, at: [round(o.x), round(o.y)], floats_m: round(lift, 2) });
        else if (sunk < (m ? 0 : -BURY)) found.push({ id: o.id, model: o.model, at: [round(o.x), round(o.y)], sunk_m: round(-sunk, 2) });
    }
    const size = f => f.floats_m ?? f.sunk_m;
    found.sort((p, q) => size(q) - size(p));
    return {
        floating: found.filter(f => f.floats_m).length,
        sunk: found.filter(f => f.sunk_m).length,
        worst: found.slice(0, LIST),
    };
}

/** The four corners of `m`'s box under object `o` (turned by its bearing, sized by `k`), in area metres. */
function cornersOf(o, m, k) {
    const c = Math.cos(o.bearing ?? 0),
        s = Math.sin(o.bearing ?? 0);
    return [
        [m.min[0], m.min[1]],
        [m.max[0], m.min[1]],
        [m.min[0], m.max[1]],
        [m.max[0], m.max[1]],
    ].map(([x, y]) => [o.x + (c * x - s * y) * k, o.y + (s * x + c * y) * k]);
}

/** Each 10 m cell's samples: `[i0, i1, j0, j1]` for cell (cx, cy) of area `a`. */
function cellSamples(a, cx, cy) {
    const per = Math.round(CELL / SPACING);
    return [cx * per, Math.min(a.nx - 1, (cx + 1) * per - 1), cy * per, Math.min(a.ny - 1, (cy + 1) * per - 1)];
}

/**
 * The 10 m cells with steep faces (FACE degrees or more, dry): their metres of face, the main texture on them and whether it
 * is a rock (`rocky`, from `category` of each texture id). A face painted grass, or a rock texture stretched up a lump, is
 * what a player sees as a smear.
 */
export function steepFaces(a, category) {
    const steep = slopes(a),
        cells = [];
    for (let cy = 0; cy * CELL < a.sizeY; cy++)
        for (let cx = 0; cx * CELL < a.sizeX; cx++) {
            const [i0, i1, j0, j1] = cellSamples(a, cx, cy);
            const paint = new Map();
            let n = 0;
            for (let j = j0; j <= j1; j++)
                for (let i = i0; i <= i1; i++) {
                    const k = j * a.nx + i;
                    if (steep[k] < FACE || a.depth(i, j) > 0.1) continue;
                    n++;
                    paint.set(a.materials[k], (paint.get(a.materials[k]) ?? 0) + 1);
                }
            const m2 = n * SPACING * SPACING;
            if (m2 < FACE_M2) continue;
            const main = [...paint].sort((p, q) => q[1] - p[1])[0][0],
                id = a.palette[main];
            cells.push({
                at: [cx * CELL + CELL / 2, cy * CELL + CELL / 2],
                m2: Math.round(m2),
                texture: id,
                rocky: category(id) === 'Rock',
            });
        }
    cells.sort((p, q) => q.m2 - p.m2);
    return { cells: cells.length, not_rock: cells.filter(c => !c.rocky).length, worst: cells.slice(0, LIST) };
}

/** The dry, walkable 10 m cells with one texture (ONE_TEXTURE of them) and nothing standing in them: ground with nothing to see. */
export function emptyCells(a) {
    const steep = slopes(a),
        has = new Set();
    for (const o of a.objects) has.add(`${Math.floor(o.x / CELL)},${Math.floor(o.y / CELL)}`);
    for (const t of a.things) if (Number.isFinite(t.x)) has.add(`${Math.floor(t.x / CELL)},${Math.floor(t.y / CELL)}`);
    let land = 0;
    const empty = [];
    for (let cy = 0; cy * CELL < a.sizeY; cy++)
        for (let cx = 0; cx * CELL < a.sizeX; cx++) {
            const [i0, i1, j0, j1] = cellSamples(a, cx, cy);
            const paint = new Map();
            let n = 0,
                wet = 0,
                faces = 0;
            for (let j = j0; j <= j1; j++)
                for (let i = i0; i <= i1; i++) {
                    const k = j * a.nx + i;
                    n++;
                    if (a.depth(i, j) > 0.1) wet++;
                    if (steep[k] >= FACE) faces++;
                    paint.set(a.materials[k], (paint.get(a.materials[k]) ?? 0) + 1);
                }
            if (wet > n / 2 || faces > n / 4) continue;
            land++;
            const top = Math.max(...paint.values());
            if (top / n >= ONE_TEXTURE && !has.has(`${cx},${cy}`)) empty.push([cx * CELL + CELL / 2, cy * CELL + CELL / 2]);
        }
    return { land_cells: land, empty: empty.length, share: round(empty.length / Math.max(1, land), 2), some: empty.slice(0, LIST) };
}

/** Where to look from, at a person's eye: each transition from 8 m inside, each edge's middle looking out across it, and
 *  along each road. `why` says what each is for. At most `most`. */
export function reviewShots(a, transitions, roads, most = 12) {
    const shots = [],
        cx = a.sizeX / 2,
        cy = a.sizeY / 2;
    const inside = (x, y) => ({ x: Math.min(a.sizeX - 1, Math.max(1, x)), y: Math.min(a.sizeY - 1, Math.max(1, y)) });
    for (const g of transitions) {
        const d = Math.hypot(cx - g.x, cy - g.y) || 1;
        shots.push({
            why: `the way to ${g.name}`,
            from: inside(g.x + ((cx - g.x) / d) * 8, g.y + ((cy - g.y) / d) * 8),
            to: inside(g.x, g.y),
        });
    }
    // (from just inside each edge's middle, a little up, looking 35 m out over the band: a hill inside can't block it)
    const m = 3,
        out = 35;
    for (const [side, from, to] of [
        ['north', [cx, a.sizeY - m], [cx, a.sizeY + out]],
        ['east', [a.sizeX - m, cy], [a.sizeX + out, cy]],
        ['south', [cx, m], [cx, -out]],
        ['west', [m, cy], [-out, cy]],
    ])
        shots.push({ why: `past the ${side} edge`, from: inside(...from), to: { x: to[0], y: to[1] }, height: 3 });
    for (const r of roads) {
        const p = r.anchors;
        if (p.length < 2) continue;
        const k = Math.floor((p.length - 1) / 2);
        shots.push({ why: `along road ${r.id}`, from: inside(p[k].x, p[k].y), to: inside(p[k + 1].x, p[k + 1].y) });
    }
    return shots.slice(0, most);
}

/** What the engine's game check (/api/game-check) is sent of area `a`, its import's placed `originals` among them: the sky as the
 *  export reads it, every door and transition that leads somewhere, and the area's own waypoint and door tags (a link to one of
 *  them stays inside the area). */
export function gameCheckBody(a, originals) {
    const links = [],
        waypoints = [],
        doors = [];
    const add = (g, original) => {
        const f = g.fields ?? {};
        if (g.kind === 'waypoint' && g.tag) waypoints.push(g.tag);
        if (g.kind === 'door' && g.tag) doors.push(g.tag);
        if (typeof f.LinkedTo === 'string' && f.LinkedTo)
            links.push({ what: g.tag || g.key || g.blueprint || g.kind, to: f.LinkedTo, flags: Number(f.LinkedToFlags) || 0, original });
    };
    for (const g of originals) add(g, true);
    for (const t of a.things) add(t, false);
    return { kind: a.kind, atmosphere: a.atmosphere ?? {}, links, waypoints, doors };
}
