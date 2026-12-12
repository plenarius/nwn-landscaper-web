// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// The ground's relief from its textures' normal maps, as a builder sees it: a square of a texture with a normal map painted on
// grass, lit by a low sun from the west, with the Show menu's Ground relief ticked and unticked. Checks the relief changes the
// painted square and not the grass beside it, and that it keeps the square's mean brightness under a high sun.
// Run: node tests/browser/relief.js [OUT] [--texture NAME] (README.md here). Needs a library whose texture NAME (default Pebbles)
// has a normal map (LANDSCAPER_TEXTURES, catalog `normal`). Exit 1 on a failure.

import { strict as assert } from 'node:assert';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openEditor } from './driver.js';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const value = f => (args.includes(f) ? args[args.indexOf(f) + 1] : undefined);
const out = resolve(args.find((a, k) => !a.startsWith('--') && args[k - 1] !== '--texture') ?? join(here, 'out'));
const name = value('--texture') ?? 'Pebbles';

/** The view's pixels' brightness ((r + g + b) / 3, 0 to 255) in a box of `half` pixels round page point `p`, drawn afresh. */
const pixels = (ed, p, half) =>
    ed.eval(
        ([x, y, h]) => {
            const v = window.landscaper.view;
            v.renderer.render(v.scene, v.camera);
            const gl = v.renderer.getContext();
            const r = v.renderer.domElement.getBoundingClientRect();
            const k = gl.drawingBufferWidth / r.width;
            const px = new Uint8Array(4 * (2 * h) * (2 * h));
            gl.readPixels(
                Math.round((x - r.left - h) * k),
                Math.round(gl.drawingBufferHeight - (y - r.top + h) * k),
                2 * h,
                2 * h,
                gl.RGBA,
                gl.UNSIGNED_BYTE,
                px,
            );
            const out = [];
            for (let i = 0; i < px.length; i += 4) out.push((px[i] + px[i + 1] + px[i + 2]) / 3);
            return out;
        },
        [p.x, p.y, half],
    );
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
/** The mean difference, pixel by pixel, between two reads of the same box. */
const change = (a, b) => mean(a.map((v, k) => Math.abs(v - b[k])));

/** Lights the view with its working sun `up` degrees over the western horizon, its sky at `sky` of its strength. */
const sun = (ed, up, sky) =>
    ed.eval(
        ([up, sky]) => {
            const v = window.landscaper.view;
            const a = (up * Math.PI) / 180;
            v.workSun.position.set(-Math.cos(a), Math.sin(a), 0);
            v.workSky.intensity = sky;
        },
        [up, sky],
    );

const ed = await openEditor();
try {
    await ed.newArea('relief', { tiles: 3 });
    await ed.tool('paint');
    const picked = await ed.texture(name);
    await ed.clickElement('#paintShapeMode');
    await ed.setInput('#brushSoftness', 0);
    await ed.frameAll({ top: true });
    // The square: 15 m a side in the area's middle, on its starting grass.
    await ed.dragGround(
        [
            [7.5, 7.5],
            [22.5, 22.5],
        ],
        { modifiers: ['Shift'] },
    );
    const laid = await ed.eval(() => window.landscaper.area().textureAt(15, 15));
    const has = await ed.eval(id => !!window.landscaper.view.library.byId.get(id)?.normal, laid);
    assert.ok(has, `${picked} (${laid}) has no normal map in this library`);
    await ed.waitFor(() => window.landscaper.view.normalsShown === window.landscaper.view.paletteShown, { what: 'the normal maps' });
    // A low sun from the west (14 degrees up), the sky dimmed: relief shows most at a slant.
    await sun(ed, 14, 0.35);
    await ed.frameOn(15, 18, 12);
    const on = join(out, 'relief-on.png'),
        off = join(out, 'relief-off.png');
    await ed.screenshot(on, { view: true });
    const inside = await ed.screenPoint(15, 15),
        outside = await ed.screenPoint(26, 18);
    const relief = async on => {
        await ed.setInput('#showRelief', on);
        return { inside: await pixels(ed, inside, 40), outside: await pixels(ed, outside, 20) };
    };
    const low = { on: await relief(true), off: await relief(false) };
    await ed.screenshot(off, { view: true });
    const moved = { inside: change(low.on.inside, low.off.inside), outside: change(low.on.outside, low.off.outside) };
    console.log(
        `${picked}, sun 14 degrees up: relief changes the square's pixels by ${moved.inside.toFixed(1)} on average, the grass's by ${moved.outside.toFixed(2)}`,
    );
    assert.ok(moved.inside > 3, 'relief adds light and shade to the stones');
    assert.ok(moved.outside < 0.5, 'grass without a normal map is unchanged');
    // Its mean brightness is kept under a high sun (60 degrees up), where little of it turns from the light.
    await sun(ed, 60, 1);
    const high = { on: await relief(true), off: await relief(false) };
    const [m1, m0] = [mean(high.on.inside), mean(high.off.inside)];
    console.log(`sun 60 degrees up: the square's mean brightness ${m1.toFixed(1)} with relief, ${m0.toFixed(1)} without`);
    assert.ok(Math.abs(m1 - m0) < 0.015 * m0, 'relief keeps the mean brightness');
    assert.ok(change(high.on.inside, high.off.inside) > 1, 'and still shows');
    // Parity with the engine's formula: the painted texture's normal map made one lean everywhere, the sky off, so a pixel's
    // light is the sun's alone and its colour, the baked shade and the texture's own light cancel between relief on and off. The
    // engine's light on flat ground leaning `t`: dot(normalize(t.x, t.y, |t.z|) / meanZ, sun) with meanZ = t.z (API.md), against
    // the flat ground's sun.z.
    const k = await ed.eval(id => window.landscaper.area().palette.indexOf(id), laid);
    for (const [t, up, toward] of [
        [[0.4, 0, 0.9165], 30, 'west'],
        [[-0.3, 0.3, 0.9055], 45, 'west'],
        [[0, -0.5, 0.866], 35, 'north'],
    ]) {
        await ed.eval(
            ([k, t, up, toward]) => {
                const v = window.landscaper.view;
                const n = v.area.palette.length;
                const data = new Uint8Array(4 * n);
                for (let m = 0; m < n; m++)
                    data.set(m === k ? [...t.map(c => Math.round((c + 1) * 127.5)), 255] : [128, 128, 255, 255], 4 * m);
                const old = v.uniforms.uNorm.value;
                // (a DataArrayTexture, as textures.js makes it)
                const tex = new old.constructor(data, 1, 1, n);
                tex.needsUpdate = true;
                v.uniforms.uNorm.value = tex;
                old.dispose();
                v.normalFacing = Float32Array.from({ length: n }, (_, m) => (m === k ? t[2] : 0));
                v.setFacing();
                const a = (up * Math.PI) / 180;
                // (three.js's world: x east, y up, z south)
                if (toward === 'west') v.workSun.position.set(-Math.cos(a), Math.sin(a), 0);
                else v.workSun.position.set(0, Math.sin(a), -Math.cos(a));
                v.workSky.intensity = 0;
            },
            [k, t, up, toward],
        );
        const sunDir =
            toward === 'west'
                ? [-Math.cos((up * Math.PI) / 180), 0, Math.sin((up * Math.PI) / 180)]
                : [0, Math.cos((up * Math.PI) / 180), Math.sin((up * Math.PI) / 180)];
        // (the lean as the shader reads it: 8-bit, z made from x and y; its read length at most 1, see triplanar.js reliefGlsl)
        const q = t.map(c => Math.round((c + 1) * 127.5) / 127.5 - 1);
        const z = Math.sqrt(1 - q[0] ** 2 - q[1] ** 2);
        const length = Math.min(1, Math.hypot(...q));
        const want = ((q[0] * sunDir[0] + q[1] * sunDir[1] + z * sunDir[2]) * length) / t[2] / sunDir[2];
        const linear = v => {
            const c = v / 255;
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        };
        for (const [x, y] of [
            [12, 12],
            [15, 15],
            [18, 17],
        ]) {
            const p = await ed.screenPoint(x, y);
            await ed.setInput('#showRelief', true);
            const lit = mean((await pixels(ed, p, 3)).map(linear));
            await ed.setInput('#showRelief', false);
            const flat = mean((await pixels(ed, p, 3)).map(linear));
            const got = lit / flat;
            console.log(
                `lean ${t.join(', ')}, sun ${up} degrees from the ${toward}, at (${x}, ${y}): ${got.toFixed(3)} of flat, the engine's formula ${want.toFixed(3)}`,
            );
            assert.ok(Math.abs(got - want) < 0.03 * want, `the view's light at (${x}, ${y}) is the engine's`);
        }
    }
    assert.deepEqual(ed.errors, [], 'no errors in the page');
    console.log(`ok: ${on}, ${off}`);
} catch (err) {
    await ed.screenshot(join(out, 'failed.png')).catch(() => {});
    console.error(err);
    process.exitCode = 1;
} finally {
    await ed.close();
}
