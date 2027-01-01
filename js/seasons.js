// SPDX-FileCopyrightText: Copyright (C) 2026 plenarius
// SPDX-License-Identifier: MIT

// The seasons in look.html's pictures (mcp look_around and review_area): a sketch of how the area wears them, to judge its trees,
// ground and edges by. A season tree's own picture comes from the engine in the season's colours (`/api/texture?season=`); what
// stands the same all year stays as it is. Snow lies on what faces up, patchy where it is thin, and the ground's greens turn.

import * as THREE from 'three';

/** What every dressed material reads: how much snow lies, and the tint the ground's greens take (its strength in w). */
const uniforms = { uSnow: { value: 0 }, uGreens: { value: new THREE.Vector4(1, 1, 1, 0) } };
/** Whether anything has been dressed: summer needs nothing until then. */
let dressed = false;
const LOOKS = {
    spring: { snow: 0, greens: [0.92, 1.25, 0.7, 0.8] },
    summer: { snow: 0, greens: [1, 1, 1, 0] },
    autumn: { snow: 0, greens: [1.35, 0.95, 0.6, 0.85] },
    winter: { snow: 1, greens: [1.05, 0.95, 0.8, 0.6] },
};

const COMMON = `
uniform float uSnow;
uniform vec4 uGreens;
varying vec3 vSeasonAt;
float seasonHash(vec2 p) { vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float seasonNoise(vec2 p) {
    vec2 c = floor(p), f = p - c;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(seasonHash(c), seasonHash(c + vec2(1.0, 0.0)), f.x), mix(seasonHash(c + vec2(0.0, 1.0)), seasonHash(c + 1.0), f.x), f.y);
}
`;

/** Snow and turned greens over a material's colour, before it is lit. `ground`: its greens turn. */
const fragment = ground => `
{
    vec3 seasonUp = normalize(cross(dFdx(vSeasonAt), dFdy(vSeasonAt)));
    ${
        ground
            ? `float green = smoothstep(0.72, 0.9, diffuseColor.g / max(diffuseColor.r, 0.001)) * smoothstep(1.1, 1.5, diffuseColor.g / max(diffuseColor.b, 0.001));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uGreens.rgb, green * uGreens.w);`
            : ''
    }
    float patchy = 0.6 * seasonNoise(vSeasonAt.xz * 0.9) + 0.4 * seasonNoise(vSeasonAt.xz * 3.7);
    float lies = smoothstep(0.35, 0.75, abs(seasonUp.y) + 0.35 * (patchy - 0.5)) * uSnow;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.84, 0.92) * (0.9 + 0.15 * patchy), lies * ${ground ? '0.94' : '0.85'});
}
`;

/** Gives material `m` the season's uniforms and code, once; its own shader changes stay. */
function dress(m) {
    if (m.userData.seasoned || !m.isMeshLambertMaterial) return;
    m.userData.seasoned = true;
    const own = m.onBeforeCompile,
        key = m.customProgramCacheKey.call(m);
    const ground = key.startsWith('landscaper-splat');
    m.onBeforeCompile = function (shader, renderer) {
        own.call(this, shader, renderer);
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeasonAt;').replace(
            '#include <project_vertex>',
            `#include <project_vertex>
{
    vec4 seasonAt = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
        seasonAt = instanceMatrix * seasonAt;
    #endif
    vSeasonAt = (modelMatrix * seasonAt).xyz;
}`,
        );
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>${COMMON}`)
            .replace('#include <normal_fragment_begin>', `${fragment(ground)}\n#include <normal_fragment_begin>`);
    };
    m.customProgramCacheKey = () => `${key}-season`;
    m.needsUpdate = true;
}

/** Shows `season` on everything in `scene` (materials new since the last call too), with the trees' pictures from `models`. */
export function wear(scene, models, season) {
    const look = LOOKS[season] ?? LOOKS.summer;
    uniforms.uSnow.value = look.snow;
    uniforms.uGreens.value.fromArray(look.greens);
    if (season !== 'summer' || dressed)
        scene.traverse(o => {
            for (const m of [o.material].flat()) if (m) dress(m);
        });
    if (season !== 'summer') dressed = true;
    models.setSeason(season);
}
