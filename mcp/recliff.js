// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// An import's tile cliffs drawn again as the Landscaper's own, on the same lines. Old tiles are flat shelves joined by a zigzag
// of steep ground and ramps: each shelf comes down to the one under it, a closed cliff round its smoothed outline puts it back,
// and ramps are laid where the old ground could be walked up. What is drawn stays a cliff a builder can change.

import { SPACING } from '../js/area.js';
import { steep } from './pieces.js';

/** Shelves closer than this (m) are one. */
const STEP = 1.5;
/** Flat ground counts to a shelf's height within this (m) of a cliff's face. */
const BESIDE = 3;
/** A level holds at least this many samples (about 12 m²): less is a rock's top. */
const LEVEL_MIN = 30;
/** Strip (m) of a shelf kept between its edge and the area's: the game's path search finds no way along a narrower one. */
const STRIP = 7;
/** An outline shorter than this (m) is a rock, not a shelf. */
const OUTLINE = 25;
/** The old ground is a ramp where it crosses an outline gentler than this, over this width (m), and takes this far (m) to climb. */
const GENTLE = 0.95;
const RAMP_WIDTH = [4, 8, 12];
const RAMP_RUN = 5;
/** How high (m) the low rise on a shelf's top is, that makes it a hill. */
const RISE = 1.3;
/** Samples the ground is followed past the area's edge, so a shelf that runs off it does too. */
const PAD = 20;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** `F` (nx by ny) averaged over `r` samples each way. */
function box(F, nx, ny, r) {
    const pass = (from, n, m, at) => {
        const out = new Float32Array(from.length);
        for (let q = 0; q < m; q++)
            for (let k = 0; k < n; k++) {
                let sum = 0,
                    count = 0;
                for (let d = Math.max(0, k - r); d <= Math.min(n - 1, k + r); d++) {
                    sum += from[at(d, q)];
                    count++;
                }
                out[at(k, q)] = sum / count;
            }
        return out;
    };
    return pass(
        pass(F, nx, ny, (i, j) => j * nx + i),
        ny,
        nx,
        (j, i) => j * nx + i,
    );
}

/** A closed line evened out over `m` metres each way, its points SPACING apart. */
function evened(line, m) {
    const r = Math.round(m / SPACING),
        n = line.length;
    return line.map((_, k) => {
        let x = 0,
            y = 0,
            w = 0;
        for (let d = -r; d <= r; d++) {
            const q = line[(((k + d) % n) + n) % n],
                g = Math.exp(-2 * (d / r) ** 2);
            x += q.x * g;
            y += q.y * g;
            w += g;
        }
        return { x: x / w, y: y / w };
    });
}

/** The outlines of the ground higher than `mid`, its inside on their left, as closed lines of points (m). */
function outlines(high, nx, ny) {
    const gx = nx + 2 * PAD,
        gy = ny + 2 * PAD,
        inside = (i, j) => i > 0 && j > 0 && i < gx - 1 && j < gy - 1 && high(clamp(i - PAD, 0, nx - 1), clamp(j - PAD, 0, ny - 1));
    const next = new Map(),
        key = (x, y) => y * gx * 2 + x;
    const edge = (x, y, X, Y) => {
        const k = key(x, y);
        if (!next.has(k)) next.set(k, []);
        next.get(k).push([x, y, X, Y]);
    };
    for (let j = 0; j < gy; j++)
        for (let i = 0; i < gx; i++) {
            if (!inside(i, j)) continue;
            if (!inside(i, j - 1)) edge(i, j, i + 1, j);
            if (!inside(i + 1, j)) edge(i + 1, j, i + 1, j + 1);
            if (!inside(i, j + 1)) edge(i + 1, j + 1, i, j + 1);
            if (!inside(i - 1, j)) edge(i, j + 1, i, j);
        }
    const lines = [];
    for (const [start, edges] of next)
        while (edges.length) {
            const line = [];
            for (let k = start; next.get(k)?.length; ) {
                const [x, y, X, Y] = next.get(k).pop();
                line.push({ x: (x - PAD - 0.5) * SPACING, y: (y - PAD - 0.5) * SPACING });
                k = key(X, Y);
                if (k === start) break;
            }
            if (line.length * SPACING >= OUTLINE) lines.push(line);
        }
    return lines;
}

/** The shelves' heights beside area `a`'s cliff faces (`face`), lowest first. */
function levelsOf(a, face) {
    const { nx, ny, heights: H } = a,
        near = box(Float32Array.from(face), nx, ny, Math.round(BESIDE / SPACING)),
        count = new Map();
    for (let j = 1; j < ny - 1; j++)
        for (let i = 1; i < nx - 1; i++) {
            const k = j * nx + i;
            if (!near[k] || Math.abs(H[k + 1] - H[k - 1]) + Math.abs(H[k + nx] - H[k - nx]) > 0.1) continue;
            const h = Math.round(H[k] * 4) / 4;
            count.set(h, (count.get(h) ?? 0) + 1);
        }
    const levels = [];
    for (const [h, n] of [...count].filter(([, n]) => n >= LEVEL_MIN).sort((p, q) => q[1] - p[1]))
        if (n && levels.every(l => Math.abs(l - h) >= STEP)) levels.push(h);
    return levels.sort((p, q) => p - q);
}

/**
 * How import `a`'s cliffs become the Landscaper's: null with none, else `{ heights, cliffs, ramps, face }`: the ground without
 * its shelves, the closed cliffs (`{ anchors, height }`) and `ramps` (`{ from, to, rise, width }`) that put them back, and the
 * samples that were a face.
 */
export function planCliffs(a) {
    const { nx, ny, sizeX, sizeY } = a,
        H = Float32Array.from(a.heights),
        face = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (steep(a, i, j)) face[j * nx + i] = 1;
    const levels = levelsOf(a, face);
    if (levels.length < 2) return null;
    const at = (x, y) => {
        const i = clamp(x / SPACING, 0, nx - 1.001),
            j = clamp(y / SPACING, 0, ny - 1.001),
            k = Math.floor(j) * nx + Math.floor(i),
            u = i % 1,
            v = j % 1;
        return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + nx] * (1 - u) + H[k + nx + 1] * u) * v;
    };
    // (only what is joined to a face: a farm's mound as high as a shelf is no shelf)
    const shelf = Uint8Array.from(face),
        todo = [];
    for (let k = 0; k < shelf.length; k++) if (shelf[k]) todo.push(k);
    while (todo.length) {
        const k = todo.pop(),
            i = k % nx;
        for (const q of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx])
            if (q >= 0 && q < H.length && !shelf[q] && H[q] > levels[0] + 0.25) {
                shelf[q] = 1;
                todo.push(q);
            }
    }

    const cliffs = [],
        ramps = [];
    for (let n = 1; n < levels.length; n++) {
        const [lo, hi] = [levels[n - 1], levels[n]],
            mid = (lo + hi) / 2;
        for (const raw of outlines((i, j) => shelf[j * nx + i] && H[j * nx + i] > mid, nx, ny)) {
            const line = evened(
                stripKept(evened(raw, 4), a, (x, y) => at(x, y) > mid),
                2,
            );
            ramps.push(...rampsOn(line, at, lo, hi, sizeX, sizeY));
            const step = Math.max(8, Math.ceil(line.length / 60)),
                anchors = [];
            for (let k = 0; k + step / 2 < line.length; k += step) anchors.push({ x: round(line[k].x), y: round(line[k].y) });
            if (anchors.length >= 3) cliffs.push({ anchors, height: round(hi - lo) });
        }
    }
    if (!cliffs.length) return null;

    // Each shelf down onto the lowest, its own small relief kept; smooth where the faces were; a low rise on the tops.
    const under = new Float32Array(H.length),
        raised = new Float32Array(H.length),
        top = new Float32Array(H.length);
    for (let k = 0; k < H.length; k++) {
        under[k] = H[k];
        if (!shelf[k]) continue;
        const l = levels.findLast(v => H[k] > v - 0.15) ?? levels[0];
        under[k] = levels[0] + Math.min(H[k] - l, l === levels.at(-1) ? Infinity : 0.25);
        raised[k] = H[k] > levels[0] + 1 ? 1 : 0;
        top[k] = H[k] > levels[1] - 0.5 ? 1 : 0;
    }
    const beside = box(raised, nx, ny, 4),
        soft = box(box(under, nx, ny, 2), nx, ny, 2),
        inner = box(box(top, nx, ny, 6), nx, ny, 6);
    const heights = under.map((h, k) => {
        const i = k % nx,
            j = Math.floor(k / nx),
            w = Math.max(0, (inner[k] - 0.72) / 0.28);
        return (
            (beside[k] > 0.02 ? soft[k] : h) + RISE * w * w * (3 - 2 * w) * (0.75 + 0.25 * Math.sin(i * 0.11 + 1.3 * Math.sin(j * 0.07)))
        );
    });
    return { heights, cliffs, ramps, face, was: at };
}

const round = v => Math.round(v * 100) / 100;

/** `line` with a shelf's strip between it and the area's edge at least STRIP wide, where it runs along the edge. */
function stripKept(line, a, high) {
    const n = line.length;
    const kept = (v, size, far, near) => (v > size - STRIP && v < size && far ? size - STRIP : v < STRIP && v > 0 && near ? STRIP : v);
    return line.map((p, k) => {
        const q = line[(k + 3) % n],
            o = line[(k - 3 + n) % n],
            l = Math.hypot(q.x - o.x, q.y - o.y) || 1;
        const on = p.x > 0 && p.y > 0 && p.x < a.sizeX && p.y < a.sizeY;
        if (!on) return p;
        return {
            x: Math.abs(q.y - o.y) / l > 0.5 ? kept(p.x, a.sizeX, high(a.sizeX, p.y), high(0, p.y)) : p.x,
            y: Math.abs(q.x - o.x) / l > 0.5 ? kept(p.y, a.sizeY, high(p.x, a.sizeY), high(p.x, 0)) : p.y,
        };
    });
}

/** The ramps across closed `line` from `lo` up to `hi`: where the ground `at` crosses it gently and takes RAMP_RUN m to climb. (A
 *  shorter gentle dent is a cove's end: a ramp there is a way up that never was.) */
function rampsOn(line, at, lo, hi, w, h) {
    const n = line.length,
        out = [];
    const grade = (p, s) => [at(p.x + s, p.y) - at(p.x - s, p.y), at(p.x, p.y + s) - at(p.x, p.y - s)].map(v => v / (2 * s));
    const gentle = line.map(p => p.x > 1 && p.y > 1 && p.x < w - 1 && p.y < h - 1 && Math.hypot(...grade(p, 1.5)) < GENTLE);
    const first = gentle.indexOf(false);
    if (first < 0) return out;
    let run = [];
    for (let d = 0; d <= n; d++) {
        const k = (first + d) % n;
        if (d < n && gentle[k]) {
            run.push(k);
            continue;
        }
        const was = run;
        run = [];
        if (was.length * SPACING <= RAMP_WIDTH[0]) continue;
        const m = line[was[was.length >> 1]],
            [A, B] = [line[was[0]], line[was.at(-1)]];
        let [ux, uy] = grade(m, 2);
        const g = Math.hypot(ux, uy);
        if (!(g > 0.12)) continue;
        // (along the grid where it nearly is: the game's tiles shut ramps at an angle)
        [ux, uy] = Math.abs(ux) > 0.8 * g ? [Math.sign(ux), 0] : Math.abs(uy) > 0.8 * g ? [0, Math.sign(uy)] : [ux / g, uy / g];
        let down = 0,
            up = 0;
        while (down < 12 && at(m.x - ux * down, m.y - uy * down) > lo + 0.25) down += 0.25;
        while (up < 12 && at(m.x + ux * up, m.y + uy * up) < hi - 0.25) up += 0.25;
        if (down + up < RAMP_RUN) continue;
        const spot = s => ({ x: round(clamp(m.x + ux * s, 0.5, w - 0.5)), y: round(clamp(m.y + uy * s, 0.5, h - 0.5)) });
        out.push({
            from: spot(-down - 1),
            to: spot(up + 1),
            rise: round(hi - lo),
            width: round(clamp(Math.hypot(B.x - A.x, B.y - A.y), RAMP_WIDTH[1], RAMP_WIDTH[2])),
        });
    }
    return out;
}

/** Whether (x, y) is on one of `ramps`, or a tree's width beside it. */
export function onRamp(ramps, x, y) {
    return ramps.some(r => {
        const l = Math.hypot(r.to.x - r.from.x, r.to.y - r.from.y),
            ux = (r.to.x - r.from.x) / l,
            uy = (r.to.y - r.from.y) / l,
            s = (x - r.from.x) * ux + (y - r.from.y) * uy,
            q = Math.abs((y - r.from.y) * ux - (x - r.from.x) * uy);
        return s > -2 && s < l + 2 && q < r.width / 2 + 0.5;
    });
}

/** The spot nearest (x, y) within `reach` metres that `good(x, y)`; null with none. */
export function nearestSpot(x, y, reach, good) {
    for (let r = 0; r <= reach; r += 0.5)
        for (let d = 0; d < (r ? 16 : 1); d++) {
            const p = { x: round(x + r * Math.cos((d * Math.PI) / 8)), y: round(y + r * Math.sin((d * Math.PI) / 8)) };
            if (good(p.x, p.y)) return p;
        }
    return null;
}

/** Whether the ground within `r` metres of (x, y) is within `most` metres of its height there. */
export function level(a, x, y, r, most, h = a.groundAt(x, y)) {
    if (!(x > r && y > r && x < a.sizeX - r && y < a.sizeY - r)) return false;
    for (let d = 0; d < 8; d++)
        if (Math.abs(a.groundAt(x + r * Math.cos((d * Math.PI) / 4), y + r * Math.sin((d * Math.PI) / 4)) - h) > most) return false;
    return Math.abs(a.groundAt(x, y) - h) <= most;
}
