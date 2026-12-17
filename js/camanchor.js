// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// Where the camera's orbit point goes before each move (view.js anchorTarget). The orbit controls zoom toward that point, pan
// in steps of the distance to it and turn round it, but never move it onto the ground: after a while of zooming and panning it
// was a metre from the camera, up in the air or under the ground, and the wheel, a drag and a turn all barely moved the view.

/**
 * How far from the camera, along the line it looks down, the orbit point goes: where that line meets the ground (`hit`, its
 * distance; null when it misses), else where it meets the level `level` metres up, kept within the zoom's `min` and `max`.
 * `camY` is the camera's height and `dirY` the line's upward part (a unit line). Null leaves the point where it is: the line
 * meets neither (it looks level or up).
 */
export function anchorDistance({ hit, camY, dirY, level, min, max }) {
    let d = hit;
    if (d == null) {
        if (!(dirY < -1e-6)) return null;
        d = (level - camY) / dirY;
        if (!(d > 0)) return null;
    }
    return Math.min(max, Math.max(min, d));
}
