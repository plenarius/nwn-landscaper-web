// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as dm from '../js/dmath.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const f64 = new Float64Array(1);
const b64 = new BigInt64Array(f64.buffer);
/** How many doubles lie between a and b. */
function ulps(a, b) {
    if (Object.is(a, b) || (Number.isNaN(a) && Number.isNaN(b))) return 0;
    f64[0] = a;
    const x = b64[0];
    f64[0] = b;
    const y = b64[0];
    return Number(x > y ? x - y : y - x);
}

/** A seeded stream of numbers in [0, 1). */
function stream(seed) {
    return () => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed / 2147483648;
    };
}

test('the deterministic maths agree with the true values (fdlibm, as V8 has them) on the angles and sizes edits use', () => {
    const rnd = stream(7);
    const worst = { sin: 0, cos: 0, atan: 0, atan2: 0, exp: 0, log: 0, hypot: 0 };
    const at = (name, got, want) => (worst[name] = Math.max(worst[name], ulps(got, want)));
    for (let k = 0; k < 50_000; k++) {
        const e = Math.floor(rnd() * 40) - 20;
        const x = (rnd() * 2 - 1) * 2 ** e;
        const y = (rnd() * 2 - 1) * 2 ** (Math.floor(rnd() * 40) - 20);
        const angle = (x * 8e5) / 2 ** Math.max(e, 0);
        at('sin', dm.sin(angle), Math.sin(angle));
        at('cos', dm.cos(angle), Math.cos(angle));
        at('atan', dm.atan(x), Math.atan(x));
        at('atan2', dm.atan2(y, x), Math.atan2(y, x));
        const ex = (x * 700) / 2 ** Math.max(e, 0);
        at('exp', dm.exp(ex), Math.exp(ex));
        at('log', dm.log(Math.abs(x)), Math.log(Math.abs(x)));
        at('hypot', dm.hypot(x, y), Math.sqrt(x * x + y * y));
    }
    for (const name of ['sin', 'cos', 'atan', 'atan2', 'exp', 'log', 'hypot']) assert.equal(worst[name], 0, name);
});

test('pow is close to the true value, and exact for the small whole powers', () => {
    const rnd = stream(11);
    let worst = 0;
    for (let k = 0; k < 50_000; k++) {
        const x = rnd() * 2 ** (Math.floor(rnd() * 40) - 20);
        const p = rnd() * 4 - 2;
        worst = Math.max(worst, ulps(dm.pow(x, p), x ** p));
        assert.equal(dm.pow(x, 2), x * x);
        assert.equal(dm.pow(x, 4), x * x * (x * x));
    }
    assert.ok(worst < 64, `${worst} units in the last place`);
    assert.equal(dm.pow(0, 0.75), 0);
    assert.equal(dm.pow(5, 0), 1);
});

test('the edge cases are as Math has them', () => {
    for (const v of [0, -0, 1, -1, Math.PI, -Math.PI / 2, 1e-300, 5e-324, 709.7, -745, Infinity, -Infinity, NaN]) {
        const pairs = [
            ['sin', dm.sin, Math.sin],
            ['cos', dm.cos, Math.cos],
            ['atan', dm.atan, Math.atan],
            ['exp', dm.exp, Math.exp],
            ['log', dm.log, Math.log],
        ];
        for (const [name, ours, theirs] of pairs) {
            if (name === 'exp' && v === 1) continue;
            assert.equal(ulps(ours(v), theirs(v)), 0, `${name}(${v})`);
        }
    }
    assert.ok(ulps(dm.exp(1), Math.E) <= 1);
    for (const a of [0, -0, 1, -1, Infinity, -Infinity]) {
        for (const b of [0, -0, 1, -1, Infinity, -Infinity]) assert.ok(Object.is(dm.atan2(a, b), Math.atan2(a, b)), `atan2(${a}, ${b})`);
    }
});

/** The modules an edit's code runs: those commands.js, revert.js, share.js and edits.js import, and theirs. */
function editModules() {
    const seen = new Set();
    const queue = ['js/commands.js', 'js/revert.js', 'js/share.js', 'js/edits.js'];
    while (queue.length) {
        const f = queue.pop();
        if (seen.has(f)) continue;
        seen.add(f);
        const text = readFileSync(join(root, f), 'utf8');
        for (const m of text.matchAll(/(?:import|export)\s[^;]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
            const spec = m[1] ?? m[2];
            const path =
                spec === 'simplex-noise'
                    ? 'vendor/simplex-noise/simplex-noise.js'
                    : spec.startsWith('.')
                      ? normalize(join(dirname(f), spec))
                      : null;
            assert.ok(path, `${f} imports ${spec}: say here where it is, so its code is checked too`);
            if (existsSync(join(root, path))) queue.push(path);
        }
    }
    return [...seen];
}

test('the code an edit runs uses only maths every browser works out the same', () => {
    const loose =
        /\bMath\.(sin|cos|tan|asin|acos|atan2?|sinh|cosh|tanh|asinh|acosh|atanh|exp|expm1|log|log1p|log2|log10|pow|cbrt|hypot)\b|\*\*/;
    const found = [];
    const modules = editModules();
    assert.ok(modules.length > 30 && modules.includes('js/roads.js'), 'the edit modules are found');
    for (const f of modules) {
        if (f === 'js/dmath.js') continue;
        // Comments may say what they like: block comments, then a // that starts a line or follows a space.
        const code = readFileSync(join(root, f), 'utf8')
            .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
            .split('\n')
            .map(l => l.replace(/(^|\s)\/\/.*$/, '$1'));
        code.forEach((l, k) => {
            if (loose.test(l)) found.push(`${f}:${k + 1}: ${l.trim()}`);
        });
    }
    assert.deepEqual(found, [], 'use js/dmath.js instead: browsers may differ in the last bit, and editors in a session must not');
});
