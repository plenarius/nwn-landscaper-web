// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// What an imported area's baked pieces are. An import cuts each tile into its fixed part (`@import:<area>:<xx><yy>`: what the
// tile keeps in place, the rocks, rims and tufts along its cliffs, at its own heights) and the things standing on it
// (`<xx><yy>_<k>`: a tree, a rock, a house, each standing on the ground). The tile's cliffs themselves are its ground: steep
// heights painted with its cliff texture. Moving that ground stretches the cliff and leaves the fixed part hanging or buried,
// which an AI can't tell from the names alone; this says which is which, and where the cliffs are.

import { SPACING, TILE } from '../js/area.js';

/** Words in a piece's texture names, and the kind they make it: the first that matches wins. */
const KINDS = [
    ['tree', ['bark', 'leaf', 'leaves', 'palm', 'frond', 'trunk', 'branch', 'tree', 'pine']],
    ['plant', ['bush', 'shrub', 'fern', 'flower', 'grass', 'reed', 'vine', 'weed', 'moss', 'hedge']],
    ['rock', ['rock', 'stone', 'boulder', 'cliff', 'crag', 'pebble']],
    [
        'structure',
        [
            'wood',
            'fence',
            'metal',
            'roof',
            'wall',
            'brick',
            'door',
            'plank',
            'thatch',
            'window',
            'beam',
            'shingle',
            'tile',
            'plaster',
            'iron',
            'rope',
            'cloth',
            'sail',
            'plstr',
            'hrdwd',
            'glas',
        ],
    ],
];
/** What only a building has: a house with ivy and a tree against it is a house. */
const BUILDING = ['roof', 'doorway', 'window', 'glas', 'plaster', 'plstr', 'chimney', 'thatch'];

/** Samples of steep ground in a brush's reach of a tile before it counts as its cliffs (a few: one odd sample isn't a cliff). */
const STEEP_SAMPLES = 4;

const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

/** Whether area `a` is an import's (its ground or objects from one). */
export const isImport = a => a.palette.some(p => p.startsWith('@import:'));

/** A piece's kind from what the engine says of its model (`fixed`, its texture groups). */
export function kindOf(model) {
    if (model.fixed) return 'tile';
    const words = (model.groups ?? []).map(([tex]) => String(tex).toLowerCase());
    if (words.some(w => BUILDING.some(k => w.includes(k)))) return 'structure';
    // (the kind most of its textures say, so a tree on a rock base is a tree)
    let best = 'other',
        most = 0;
    for (const [kind, keys] of KINDS) {
        const n = words.filter(w => keys.some(k => w.includes(k))).length;
        if (n > most) [best, most] = [kind, n];
    }
    return best;
}

/** What the tools say of a piece: its kind, size (metres east, north, up) and textures. */
export function describePiece(model) {
    const [x0, y0, z0] = model.min ?? [0, 0, 0],
        [x1, y1, z1] = model.max ?? [0, 0, 0];
    return {
        kind: kindOf(model),
        size_m: [round(x1 - x0), round(y1 - y0), round(z1 - z0)],
        textures: [...new Set((model.groups ?? []).map(([tex]) => tex))],
    };
}

/** The pieces among `objects` described, by object id (others left out). */
export async function piecesOf(lib, objects) {
    const out = new Map();
    await Promise.all(
        objects
            .filter(o => o.model?.startsWith('@import:'))
            .map(async o => {
                const m = await lib.model(o.model);
                if (m) out.set(o.id, describePiece(m));
            }),
    );
    return out;
}

/** How many of each kind among `pieces` (piecesOf's). */
export function countKinds(pieces) {
    const n = {};
    for (const p of pieces.values()) n[p.kind] = (n[p.kind] ?? 0) + 1;
    return n;
}

/** How far the ground falls within this many samples of a cliff's (1.25 m): a pond's bank is steep but not a cliff. */
const NEAR = 2;
const CLIFF_DROP = 1.5;

/** Whether ground sample (i, j) is a cliff's: steep, dry, not a chasm's, and falling at least CLIFF_DROP m close by. */
export function steep(a, i, j) {
    if (a.walkable(i, j) || a.depth(i, j) > 0.15 || a.isChasm(i, j)) return false;
    let lo = Infinity,
        hi = -Infinity;
    for (let y = Math.max(0, j - NEAR); y <= Math.min(a.ny - 1, j + NEAR); y++)
        for (let x = Math.max(0, i - NEAR); x <= Math.min(a.nx - 1, i + NEAR); x++) {
            const h = a.heights[y * a.nx + x];
            lo = Math.min(lo, h);
            hi = Math.max(hi, h);
        }
    return hi - lo >= CLIFF_DROP;
}

/**
 * The tiles of import `a` whose cliffs (steep ground) a brush of `radius` along `points` would reach: their keys (`<xx><yy>`, as
 * their pieces are named), at most one each, those whose pieces still stand. Empty for an area that isn't an import.
 */
export function cliffTilesUnder(a, points, radius) {
    if (!isImport(a)) return [];
    const hits = new Map();
    const seen = new Set();
    for (const p of points) {
        const i0 = Math.max(0, Math.floor((p.x - radius) / SPACING)),
            i1 = Math.min(a.nx - 1, Math.ceil((p.x + radius) / SPACING)),
            j0 = Math.max(0, Math.floor((p.y - radius) / SPACING)),
            j1 = Math.min(a.ny - 1, Math.ceil((p.y + radius) / SPACING));
        for (let j = j0; j <= j1; j++)
            for (let i = i0; i <= i1; i++) {
                const k = j * a.nx + i;
                if (seen.has(k)) continue;
                const dx = i * SPACING - p.x,
                    dy = j * SPACING - p.y;
                if (dx * dx + dy * dy > radius * radius) continue;
                seen.add(k);
                if (!steep(a, i, j)) continue;
                const tx = Math.min(a.tiles - 1, Math.floor((i * SPACING) / TILE)),
                    ty = Math.min(a.tilesY - 1, Math.floor((j * SPACING) / TILE));
                const key = `${String(tx).padStart(2, '0')}${String(ty).padStart(2, '0')}`;
                hits.set(key, (hits.get(key) ?? 0) + 1);
            }
    }
    // (a tile cleared for a rebuild has no pieces left to stretch, and a kept one holding its height doesn't move: its ground is free)
    const standing = new Set(
        a.objects
            .filter(o => !o.fixed)
            .map(o => /^@import:[^:]+:(\d{4})/.exec(String(o.model))?.[1])
            .filter(Boolean),
    );
    return [...hits].filter(([key, n]) => n >= STEEP_SAMPLES && standing.has(key)).map(([key]) => key);
}
