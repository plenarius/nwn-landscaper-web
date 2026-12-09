// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// The area's pictures as an AI is shown them (the references tool, review_area): the underlay's pictures (pictures.js), each a
// map laid on the ground to trace, with where it lies, or a look to match, with what to take from it.

import { MAIN } from '../js/pictures.js';

/** The largest picture shown to the AI as it is: an image in a tool's answer must stay under the model's limit. */
export const SHOWN_MAX = 3 * 2 ** 20;
/** The widest side, in pixels, of a picture shown to the AI. */
export const SHOWN_SIDE = 8000;
/** The largest picture add_reference keeps (the engine's body_max::UNDERLAY). */
export const KEPT_MAX = 16 * 2 ** 20;

const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

/** The engine's path of area `name`'s picture `id`. */
export const picturePath = (name, id) => `/api/underlay?name=${encodeURIComponent(name)}${id === MAIN ? '' : `&picture=${id}`}`;

/** What image `b` (bytes) is, and its size in pixels: `{ mime, w, h }`, or null when it is none of PNG, JPEG, GIF or WebP. */
export function imageOf(b) {
    if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)
        return { mime: 'image/png', w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    if (b.length > 10 && b.toString('latin1', 0, 3) === 'GIF') return { mime: 'image/gif', w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
    if (b.length > 30 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
        const kind = b.toString('latin1', 12, 16);
        if (kind === 'VP8X') return { mime: 'image/webp', w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
        if (kind === 'VP8L') {
            const v = b.readUInt32LE(21);
            return { mime: 'image/webp', w: 1 + (v & 0x3fff), h: 1 + ((v >> 14) & 0x3fff) };
        }
        return { mime: 'image/webp', w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    }
    if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
        // (the size is in the first start-of-frame marker)
        for (let k = 2; k + 9 < b.length; ) {
            if (b[k] !== 0xff) return null;
            const m = b[k + 1],
                len = b.readUInt16BE(k + 2);
            if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
                return { mime: 'image/jpeg', w: b.readUInt16BE(k + 7), h: b.readUInt16BE(k + 5) };
            k += 2 + len;
        }
    }
    return null;
}

/** Area `a`'s pictures as the AI is told of them, top first: each its `n` (the order its image comes in), id, name, note, and for
 *  a map on the ground where it lies (centre, size in metres, turn in degrees) and whether it is shown. */
export function picturesOf(a) {
    return [...(a.underlays ?? [])].reverse().map((u, k) => ({
        n: k + 1,
        id: u.id,
        kind: u.look ? 'look to match' : 'map on the ground',
        ...(u.name ? { name: u.name } : {}),
        ...(u.note ? { note: u.note } : {}),
        ...(u.look
            ? {}
            : {
                  centre: [round(u.x), round(u.y)],
                  size: [round(u.w), round(u.h)],
                  turn: round(((u.angle ?? 0) * 180) / Math.PI),
                  shown: u.shown,
              }),
    }));
}
