// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// An imported area's own objects (its doors, transitions, waypoints, creatures, placeables...), which the editor draws from the
// kept original (things.js loadOriginals) and the area's `originals` edits (taken out, moved) say where they are now. The AI
// needs them as much as a person does: transitions are where paths lead, doors where buildings open.

import { linkedAreas } from '../js/arealinks.js';

const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

/** The originals of area `a` and the builder's links, asked of the engine once per area joined and kept on `ctx`. */
export async function originalsOf(ctx, a) {
    if (ctx.originals?.name !== a.name) {
        const [o, l] = await Promise.all([
            ctx.engine.get(`/api/originals?name=${encodeURIComponent(a.name)}`),
            ctx.engine.get('/api/links?all=1'),
        ]);
        ctx.originals = {
            name: a.name,
            list: o.status === 200 ? (o.body.originals ?? []) : [],
            links: l.status === 200 ? (l.body.links ?? []) : [],
        };
    }
    return now(ctx.originals, a).map(g => describe(g, ctx.originals.links, a.name));
}

/** The originals of area `a` still in it, where it now has them, as the engine gives them (`key`, `kind`, `x`, `y`,
 *  `bearing`, `outline`, `fields`...): what a move starts from. */
export async function placedOriginals(ctx, a) {
    await originalsOf(ctx, a);
    return now(ctx.originals, a);
}

/** Whether original `g` (as the engine gives it) leads to another area: a transition. */
export const leadsAway = g => typeof g.fields?.LinkedTo === 'string' && !!g.fields.LinkedTo;

/** The originals still in the area, where it now has them (things.js ghosts()). */
function now({ list }, a) {
    const ed = a.originals ?? { removed: [], moved: {} };
    return list
        .filter(g => !ed.removed.includes(g.key))
        .map(g => {
            const m = ed.moved[g.key];
            if (!m) return g;
            const dx = m.x - g.x,
                dy = m.y - g.y;
            return {
                ...g,
                x: m.x,
                y: m.y,
                bearing: m.bearing ?? g.bearing,
                outline: m.outline ?? g.outline?.map(([x, y]) => [x + dx, y + dy]),
            };
        });
}

/** One original as the tools give it: a transition's `leads_to` the tag it links to and the areas that have it. */
function describe(g, links, here) {
    const f = g.fields ?? {};
    const d = { key: g.key, kind: g.kind, tag: g.tag || undefined, name: g.name || undefined, x: round(g.x), y: round(g.y) };
    if (Array.isArray(g.outline) && g.outline.length > 2) d.outline = g.outline.map(([x, y]) => [round(x, 1), round(y, 1)]);
    if (g.model) d.model = g.model;
    if (typeof f.LinkedTo === 'string' && f.LinkedTo) {
        const to = { 1: 'door', 2: 'waypoint' }[f.LinkedToFlags];
        d.leads_to = { tag: f.LinkedTo, to: to ?? 'nowhere', areas: linkedAreas(f, links, here).map(x => x.area) };
    }
    return d;
}

/** Doors and triggers that lead somewhere: the area's transitions. */
export const transitions = list => list.filter(o => o.leads_to);

/** How many of each kind. */
export function byKind(list) {
    const n = {};
    for (const o of list) n[o.kind] = (n[o.kind] ?? 0) + 1;
    return n;
}
