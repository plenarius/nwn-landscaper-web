// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// What an imported area's ground was before anyone painted it: the surface each sample of its original tiles walked as. The
// editor draws an import's ground as one picture, so a dock's planks, a paved square and a sandy beach are all `@import` to
// the area's materials; this tells them apart, for rules that keep off what was built or follow the old roads.

import { fromBase64, SPACING } from '../js/area.js';
import { isImport } from './pieces.js';

/** The surfaces by name, as their surfacemat.2da rows. */
export const SURFACES = {
    dirt: 1,
    grass: 3,
    stone: 4,
    wood: 5,
    water: 6,
    carpet: 9,
    metal: 10,
    puddles: 11,
    swamp: 12,
    mud: 13,
    leaves: 14,
    deep_water: 17,
    snow: 19,
    sand: 20,
};

/** What was built, which a rule keeps off on an import unless told otherwise: planks, paving, metal, carpet. */
export const BUILT = ['wood', 'stone', 'metal', 'carpet'];

/** The surfacemat row of each sample of import `a`'s original ground (0: unknown), asked of the engine once per area; null when
 * `a` isn't an import or the engine can't say (an import made before it kept its texture map). */
export async function originalGround(ctx, a) {
    if (!isImport(a)) return null;
    if (ctx.ground?.name !== a.name) {
        const r = await ctx.engine.get(`/api/import-ground?name=${encodeURIComponent(a.name)}`);
        const ok = r.status === 200 && r.body.nx === a.nx && r.body.ny === a.ny;
        ctx.ground = {
            name: a.name,
            rows: ok ? fromBase64(r.body.surface) : null,
            // (which of `textures` each sample shows, from 1; null from an engine that doesn't say)
            texture: ok && r.body.texture ? fromBase64(r.body.texture) : null,
            why: ok ? null : (r.body.error ?? 'its size differs'),
            // (the tileset and its textures by share, for a rebuild's brief: what the area looked like)
            tileset: r.body.tileset ?? null,
            textures: ok ? (r.body.textures ?? []) : [],
        };
    }
    return ctx.ground;
}

/** A surfacemat row's name (SURFACES), its number when unnamed, or `none` (0: not walked). */
export const surfaceName = row => (row ? (Object.keys(SURFACES).find(k => SURFACES[k] === row) ?? String(row)) : 'none');

/** The separate patches of each original texture of import `a`'s `ground` (originalGround's), by its place in `ground.textures`:
 * how many, and the largest, its area and its middle sample. A garden bed is a small share of an area, and one whole patch. */
export function patchesOf(ground, a) {
    const out = (ground?.textures ?? []).map(() => ({ patches: 0, largest: null }));
    if (!ground?.texture) return out;
    const of = ground.texture,
        seen = new Uint8Array(of.length);
    for (let k = 0; k < of.length; k++) {
        if (seen[k] || !of[k]) continue;
        const patch = [k];
        seen[k] = 1;
        let [x, y] = [0, 0];
        for (let n = 0; n < patch.length; n++) {
            const i = patch[n] % a.nx,
                j = Math.floor(patch[n] / a.nx);
            x += i;
            y += j;
            for (let v = Math.max(0, j - 1); v <= Math.min(a.ny - 1, j + 1); v++)
                for (let u = Math.max(0, i - 1); u <= Math.min(a.nx - 1, i + 1); u++) {
                    const q = v * a.nx + u;
                    if (seen[q] || of[q] !== of[k]) continue;
                    seen[q] = 1;
                    patch.push(q);
                }
        }
        const to = out[of[k] - 1];
        if (!to) continue;
        to.patches++;
        if (patch.length <= (to.largest?.samples ?? 0)) continue;
        const at = v => Math.round((v / patch.length) * SPACING * 10) / 10;
        to.largest = { samples: patch.length, m2: Math.round(patch.length * SPACING * SPACING), x: at(x), y: at(y) };
    }
    for (const t of out) if (t.largest) delete t.largest.samples;
    return out;
}
