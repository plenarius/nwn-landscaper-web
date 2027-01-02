// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// Modernising an imported area: its layout stays, and its old trees and ground picture give way to new models and painted
// textures. An import's "tree" piece is whatever stood together on its tile: often two or three trees with a rock and a tuft
// of fern, or the forest wall along the area's edge. This finds each tree in a piece by its trunk, so each new tree stands
// where an old one did, as tall and of its kind, and a forest wall becomes forest over the ground it roofed.

import { seededRandom } from '../js/rules.js';

const BARK = ['bark', 'trunk'];
const LEAVES = ['treefol', 'leaf', 'leaves', 'foliage', 'branch', 'palm', 'frond', 'pine', 'needle'];
/** How near the ground a trunk starts, and how far up it still counts as its foot (m). */
const FOOT = 0.6;
/** Feet closer than this are one tree's roots (m). */
const ONE_TREE = 1.3;
/** Shorter than this is a log or a stump (m). */
const TALL = 2.5;
/** Wood that rises less than this is lying down (m). */
const STANDS = 1.5;
/** How far a leaf may be from its trunk (m). */
const REACH = 7;
/** A leaf triangle this big (m²) and lying this flat is a forest's painted roof, not a tree's leaves. */
const ROOF_AREA = 3;
const ROOF_FLAT = 0.7;
/** Roof triangles joined to less than this (m²) are a leafy clump's, not a forest's. */
const ROOF_WHOLE = 50;
/** Fewer leaf triangles than this for each metre of its height, and a tree is bare. */
const BARE = 1.5;
/** A conifer's crown: its top third this much narrower than its bottom third, and the tree this many crown radii tall. */
const TAPER = 0.72;
const SLIM = 2.3;

const has = (name, words) => words.some(w => name.toLowerCase().includes(w));
const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

/** Groups of `pts` ([x, y, ...]) joined where two are within `reach` of each other. */
function near(pts, reach) {
    const groups = [];
    for (const p of pts) {
        const hit = groups.filter(g => g.some(q => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 <= reach * reach));
        const all = hit[0] ?? [];
        if (!hit.length) groups.push(all);
        for (const g of hit.slice(1)) {
            all.push(...g);
            groups.splice(groups.indexOf(g), 1);
        }
        all.push(p);
    }
    return groups;
}

/** Triangles (`[a, b, c]`, each `[x, y, z]`) parted into those joined by their corners (5 cm). */
function joined(tris) {
    const up = new Map();
    const root = k => {
        while (up.get(k) !== k) {
            up.set(k, up.get(up.get(k)));
            k = up.get(k);
        }
        return k;
    };
    const keyed = tris.map(t => {
        const keys = t.map(p => p.map(v => Math.round(v * 20)).join());
        for (const k of keys) if (!up.has(k)) up.set(k, k);
        up.set(root(keys[1]), root(keys[0]));
        up.set(root(keys[2]), root(keys[0]));
        return [keys[0], t];
    });
    const out = new Map();
    for (const [k, t] of keyed) {
        const r = root(k);
        if (!out.has(r)) out.set(r, []);
        out.get(r).push(t);
    }
    return [...out.values()];
}

/** The triangles of the groups of `flat` whose texture has one of `words` in its name. */
function trianglesOf(flat, words) {
    const P = flat.positions ?? [],
        out = [];
    for (const [name, first, count] of flat.groups ?? [])
        if (has(name, words)) for (let t = first; t < first + count; t++) out.push([P[3 * t], P[3 * t + 1], P[3 * t + 2]]);
    return out;
}

/**
 * The trees in a piece's model `flat` (`/api/model`'s), whose ground is `ground(x, y)` in the model's own heights: `trees`,
 * `[{ x, y, z, height, crown, kind }]` (model metres; `kind` `broadleaf`, `conifer` or `bare`), and `roof`, the
 * triangles of a forest wall's painted roof.
 */
export function treesIn(flat, ground) {
    const wood = trianglesOf(flat, BARK),
        feet = [];
    for (const part of joined(wood)) {
        const pts = part.flat();
        const low = pts.reduce((a, b) => (b[2] < a[2] ? b : a));
        if (low[2] > ground(low[0], low[1]) + FOOT) continue;
        const foot = pts.filter(p => p[2] <= low[2] + FOOT);
        feet.push([foot.reduce((s, p) => s + p[0], 0) / foot.length, foot.reduce((s, p) => s + p[1], 0) / foot.length, low[2]]);
    }
    const leaves = [],
        flats = [];
    for (const [a, b, c] of trianglesOf(flat, LEAVES)) {
        const u = a.map((v, k) => b[k] - v),
            v = a.map((w, k) => c[k] - w);
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const size = Math.hypot(...n) / 2;
        const mid = a.map((w, k) => (w + b[k] + c[k]) / 3);
        if (size >= ROOF_AREA && Math.abs(n[2]) >= ROOF_FLAT * 2 * size && mid[2] > ground(mid[0], mid[1]) + TALL) flats.push([a, b, c]);
        leaves.push(mid);
    }
    const roof = joined(flats).filter(part => part.reduce((s, t) => s + flatArea(t), 0) >= ROOF_WHOLE);
    let spots = near(feet, ONE_TREE).map(g => ({
        x: g.reduce((s, p) => s + p[0], 0) / g.length,
        y: g.reduce((s, p) => s + p[1], 0) / g.length,
        z: Math.min(...g.map(p => p[2])),
        top: -Infinity,
        leaves: [],
    }));
    const owner = (x, y) => {
        let best = null,
            d = REACH * REACH;
        for (const s of spots) {
            const e = (s.x - x) ** 2 + (s.y - y) ** 2;
            if (e < d) [best, d] = [s, e];
        }
        return best;
    };
    for (const p of wood.flat()) {
        const s = owner(p[0], p[1]);
        if (s) s.top = Math.max(s.top, p[2]);
    }
    // (a log or a stump under a neighbour's crown has none of its own)
    spots = spots.filter(s => s.top - s.z >= STANDS);
    for (const l of leaves) owner(l[0], l[1])?.leaves.push(l);
    const trees = [];
    for (const s of spots) {
        const crown = s.leaves.filter(l => l[2] > s.z + 1);
        const height = Math.max(s.top, ...crown.map(l => l[2])) - s.z;
        if (!(height >= TALL)) continue;
        trees.push({ x: s.x, y: s.y, z: s.z, height, ...shapeOf(s, crown, height) });
    }
    return { trees, roof: roof.flat() };
}

/** Triangle `t`'s area seen from above (m²). */
const flatArea = ([a, b, c]) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;

/** The ground under roof triangles `roof` (m²). */
export const roofArea = roof => roof.reduce((s, t) => s + flatArea(t), 0);

/** A tree's crown radius (m) and its kind by shape: bare with hardly a leaf, a conifer when its crown narrows to the top. */
function shapeOf(s, crown, height) {
    if (crown.length < BARE * height) return { crown: 0, kind: 'bare' };
    const r = l => Math.hypot(l[0] - s.x, l[1] - s.y);
    const lo = Math.min(...crown.map(l => l[2])),
        hi = Math.max(...crown.map(l => l[2]));
    const mean = ls => (ls.length ? ls.reduce((t, l) => t + r(l), 0) / ls.length : 0);
    const low = mean(crown.filter(l => l[2] < lo + (hi - lo) / 3)),
        high = mean(crown.filter(l => l[2] > hi - (hi - lo) / 3));
    const wide = Math.max(...crown.map(r));
    return { crown: wide, kind: high < TAPER * low && height > SLIM * wide ? 'conifer' : 'broadleaf' };
}

/** What a placeable or door runs when something happens to it: one of these set, and the world may depend on it. */
const RUNS = /^(On[A-Z]|Conversation$)/;

/**
 * The trees among the area's own placeables `list` (originals.js placedOriginals), with `model(name)` the engine's model of each:
 * `[{ key, name, tag, x, y, height, crown, kind, in_use }]`. `in_use`: it has a script, a conversation or things in it, or can be used.
 */
export async function treePlaceables(list, model) {
    const out = [];
    for (const g of list) {
        if (g.kind !== 'placeable' || !g.model) continue;
        const m = await model(g.model);
        if (!m?.max) continue;
        const [t] = treesIn(m, () => Math.max(0, m.min[2])).trees.sort((p, q) => q.height - p.height);
        const named = /(^|[^a-z])tree([^a-z]|$)/i.test(`${g.name} ${g.tag}`);
        if (!t && !(named && m.max[2] >= TALL)) continue;
        const f = g.fields ?? {};
        out.push({
            key: g.key,
            name: g.name,
            tag: g.tag,
            x: g.x,
            y: g.y,
            height: m.max[2],
            crown: t?.crown ?? 0,
            kind: t?.kind ?? 'broadleaf',
            in_use: !!f.Useable || Object.entries(f).some(([k, v]) => RUNS.test(k) && !!v) || !!g.contents?.items?.length,
        });
    }
    return out;
}

/** How much further from an old tree's height than the best model another may be and still be chosen. */
const NEAR_ENOUGH = 1.2;

/** Point (x, y, z) of placed object `o`'s model, where the area has it. */
export function placedAt(o, [x, y, z]) {
    const s = o.scale ?? 1,
        c = Math.cos(o.bearing ?? 0),
        n = Math.sin(o.bearing ?? 0);
    return [o.x + s * (x * c - y * n), o.y + s * (x * n + y * c), (o.z ?? 0) + s * z];
}

/**
 * The old trees of area `a`, from its objects `pieces` (`[{ object, model }]`, the tree ones): `trees`, `[{ x, y, height, crown,
 * kind }]` in the area's metres; `roof`, its forest walls' roofs (triangles of `[x, y, z]`); `gone`, the pieces' ids they came
 * from; `left`, those with no tree in them (a bush, a fallen log), which stay.
 */
export function oldTrees(a, pieces) {
    const out = { trees: [], roof: [], gone: [], left: [] };
    for (const { object: o, model } of pieces) {
        const s = o.scale ?? 1;
        const found = treesIn(model, (x, y) => {
            const [wx, wy] = placedAt(o, [x, y, 0]);
            return (a.groundAt(wx, wy) - (o.z ?? 0)) / s;
        });
        if (!found.trees.length && !found.roof.length) {
            out.left.push(o.id);
            continue;
        }
        out.gone.push(o.id);
        for (const t of found.trees) {
            const [x, y] = placedAt(o, [t.x, t.y, t.z]);
            out.trees.push({ x, y, height: t.height * s, crown: t.crown * s, kind: t.kind });
        }
        out.roof.push(...found.roof.map(t => t.map(p => placedAt(o, p))));
    }
    return out;
}

/** A tile's loose greenery by its textures: leaves and nothing else (the black one is its see-through back). */
const GREENERY = /leaf|leaves|treefol|foliage|grass|fern|reed|_black/;

/**
 * The ids of an import's loose weeds and reeds among `pieces` (`[{ object, model }]`): nothing but greenery, and most of it
 * outside the ground `bed(x, y)` says is kept. What grows in a garden bed is its crop, and stays with it.
 */
export function looseWeeds(pieces, bed) {
    return pieces
        .filter(({ object, model }) => {
            const on = (model?.groups ?? []).map(([t]) => String(t).toLowerCase());
            if (!on.length || !on.every(t => GREENERY.test(t)) || on.every(t => t.includes('_black'))) return false;
            const at = model.positions;
            return at.filter(p => bed(...placedAt(object, p))).length < at.length / 2;
        })
        .map(({ object }) => object.id);
}

const inside = (x, y, [a, b, c]) => {
    const side = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
    const d = [side(a, b), side(b, c), side(c, a)];
    return d.every(v => v >= 0) || d.every(v => v <= 0);
};

/**
 * Where a forest stands under the roofs `roof` (oldTrees'): points about `spacing` m apart, off the grid, none within `spacing`
 * x 0.7 of one of `trees`, in the area's `width` by `height` m.
 */
export function forestUnder(roof, trees, spacing, width, height, rand) {
    const out = [];
    const boxes = roof.map(t => [
        Math.min(...t.map(p => p[0])),
        Math.min(...t.map(p => p[1])),
        Math.max(...t.map(p => p[0])),
        Math.max(...t.map(p => p[1])),
    ]);
    const gap = (0.7 * spacing) ** 2;
    for (let gy = spacing / 2; gy < height; gy += spacing)
        for (let gx = spacing / 2; gx < width; gx += spacing) {
            const x = gx + (rand() - 0.5) * 0.6 * spacing,
                y = gy + (rand() - 0.5) * 0.6 * spacing;
            if (!roof.some((t, k) => x >= boxes[k][0] && x <= boxes[k][2] && y >= boxes[k][1] && y <= boxes[k][3] && inside(x, y, t)))
                continue;
            if ([...trees, ...out].some(t => (t.x - x) ** 2 + (t.y - y) ** 2 < gap)) continue;
            out.push({ x, y });
        }
    return out;
}

/**
 * A new tree for each of `trees`: `[{ x, y, model, scale, bearing }]`. `models` are `[{ model, kind, height }]` (`height` as made,
 * metres): of the old tree's kind (a bare one a conifer's when none is bare, and any kind when there is none of its own), one
 * that comes near its height within `min` to `max` of its own size. `rand` chooses among those.
 */
export function replant(trees, models, { min, max, rand }) {
    const of = kind => models.filter(m => m.kind === kind);
    return trees.map(t => {
        const kin = [of(t.kind), t.kind === 'bare' ? of('conifer') : [], models].find(l => l.length);
        const miss = m => {
            const s = t.height / m.height;
            return Math.max(min / s, s / max, 1);
        };
        const best = Math.min(...kin.map(miss));
        // (near enough for the choice to be one: no two neighbours the same)
        const fit = kin.filter(m => miss(m) <= best * NEAR_ENOUGH);
        const m = fit[Math.floor(rand() * fit.length)];
        const scale = Math.min(max, Math.max(min, t.height / m.height));
        return { x: t.x, y: t.y, model: m.model, scale: round(scale, 3), bearing: round(rand() * 2 * Math.PI, 3) };
    });
}

/**
 * Trees for the scenery past the edge of area `a` (its band), `density` for each 100 m² in the first `reach` m: in clumps, thicker
 * farther out, off its water and steep ground and `clear` m from ground painted one of `paths` (palette ids). `[{ x, y }]`.
 */
export function treesPast(a, { density, reach, clear, paths, rand }) {
    const b = a.band;
    if (!b) return [];
    const far = Math.min(reach, b.offset - 2);
    const step = 10 / Math.sqrt(density);
    const ids = new Set(paths.map(p => a.palette.indexOf(p)).filter(k => k >= 0));
    const spacing = b.offset / b.n;
    const near = Math.ceil(clear / spacing);
    const byPath = (x, y) => {
        const i = Math.round(x / spacing) + b.n,
            j = Math.round(y / spacing) + b.n;
        for (let v = -near; v <= near; v++)
            for (let u = -near; u <= near; u++) {
                const p = i + u,
                    q = j + v;
                if (p < 0 || q < 0 || p >= b.nx || q >= b.ny || u * u + v * v > near * near) continue;
                const m = b.inArea(p, q, a) ? a.materials[(q - b.n) * a.nx + p - b.n] : b.materials[q * b.nx + p];
                if (ids.has(m)) return true;
            }
        return false;
    };
    // (clumps: a slow wave either way, its own each time)
    const [pa, pb] = [rand() * 6.3, rand() * 6.3];
    const clump = (x, y) => 0.5 + 0.25 * (Math.sin(x / 9 + pa + Math.sin(y / 13)) + Math.sin(y / 8 + pb + Math.sin(x / 15)));
    const out = [];
    for (let gy = -far + step / 2; gy < a.sizeY + far; gy += step)
        for (let gx = -far + step / 2; gx < a.sizeX + far; gx += step) {
            const x = gx + (rand() - 0.5) * 0.8 * step,
                y = gy + (rand() - 0.5) * 0.8 * step,
                roll = rand();
            const away = Math.max(-x, x - a.sizeX, -y, y - a.sizeY);
            if (away < 1.5 || away > far) continue;
            if (roll > 0.25 + 0.5 * (away / far) + 0.6 * (clump(x, y) - 0.5)) continue;
            if (!b.firm(a, x, y) || byPath(x, y)) continue;
            out.push({ x, y });
        }
    return out;
}

export { round, seededRandom };
