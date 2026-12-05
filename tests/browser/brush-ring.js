// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// The brush ring under the pointer stays drawn as the pointer and the camera move (plenarius/nwn-landscaper#247): the ring's
// first place must not decide whether three.js draws it later. Run: node tests/browser/brush-ring.js [OUT]. Exit 1 on a failure.

import { strict as assert } from 'node:assert';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openEditor } from './driver.js';

const out = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), 'out'));
const ed = await openEditor();
// Is the ring drawn: shown, and drawn by three.js in the last frames (onBeforeRender runs only for what passes its culling).
const ring = async () => {
    await ed.eval(() => {
        const c = window.landscaper.view.cursor;
        c.userData.frames = 0;
        c.onBeforeRender = () => c.userData.frames++;
    });
    await ed.settle(4);
    return ed.eval(() => {
        const v = window.landscaper.view,
            c = v.cursor,
            s = c.geometry.boundingSphere;
        return { visible: c.visible, drawnFrames: c.userData.frames, sphere: s && [s.center.x, s.center.z, s.radius].map(Math.round) };
    });
};
try {
    await ed.newArea('ringtest', { tiles: 8 });
    await ed.tool('raise');
    // The ring at the area's south-west, then the camera on the north-east corner and the pointer there.
    for (const [x, y] of [
        [12, 12],
        [68, 68],
        [40, 12],
        [12, 68],
    ]) {
        await ed.frameOn(x, y, 30, { top: true });
        const p = await ed.screenPoint(x, y);
        await ed.page.mouse.move(p.x, p.y);
        await ed.settle(4);
        const r = await ring();
        await ed.screenshot(join(out, `ring-${x}-${y}.png`), { view: true });
        assert.ok(r.visible && r.drawnFrames > 0, `the ring is drawn at ${x}, ${y}: ${JSON.stringify(r)}`);
        // A stroke there, then the ring is still drawn.
        await ed.dragGround([
            [x - 3, y],
            [x + 3, y],
        ]);
        await ed.page.mouse.move(p.x + 5, p.y + 5);
        await ed.settle(4);
        const s = await ring();
        assert.ok(s.visible && s.drawnFrames > 0, `the ring is drawn after a stroke at ${x}, ${y}: ${JSON.stringify(s)}`);
    }
    console.log('brush ring: ok');
} catch (e) {
    await ed.screenshot(join(out, 'ring-failed.png'), { view: true }).catch(() => {});
    console.error(e.message);
    process.exitCode = 1;
} finally {
    await ed.close();
}
