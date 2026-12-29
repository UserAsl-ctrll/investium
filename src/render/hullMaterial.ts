import * as THREE from 'three';
import type { Atmosphere } from './atmosphere';
import type { PlatingMaps } from './textures';
import { CAUSTICS } from './glsl/shared';

/** 0 draws everything, 1 only what is above the water, -1 only what is below. Set per render pass. */
export const hullClip = { value: 0 };

/**
 * PBR ship steel. Plating maps give seams and roughness; a triplanar layer in ship space adds
 * grime, salt streaks, rust and wet steel at the waterline, chipped paint, and light bouncing off the waves.
 */
export function hullMaterial(tint: string, maps: PlatingMaps, atmosphere: Atmosphere, waterline: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true, color: tint, map: maps.albedo, normalMap: maps.normal, roughnessMap: maps.roughness,
    normalScale: new THREE.Vector2(0.55, 0.55), roughness: 1, metalness: 0.18, side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uClip: hullClip, uWaterline: { value: waterline ? 1 : 0 },
      uSea: atmosphere.uniforms.uSea, uTime: atmosphere.uniforms.uTime, uSunColor: atmosphere.uniforms.uSunColor,
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vShip, vShipNormal, vSite;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vShip = position; vShipNormal = normal; vSite = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vShip, vShipNormal, vSite;
        uniform float uClip, uWaterline, uTime; uniform sampler2D uSea; uniform vec3 uSunColor;
        ${CAUSTICS}
        float triplanar(vec3 w, float k) {
          return texture2D(uSea, vShip.zy * k).a * w.x + texture2D(uSea, vShip.xz * k).a * w.y + texture2D(uSea, vShip.xy * k).a * w.z;
        }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (uClip > 0.5 && vSite.y < -0.4) discard;
        if (uClip < -0.5 && vSite.y > 1.6) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 w = pow(abs(normalize(vShipNormal)), vec3(4.0)); w /= w.x + w.y + w.z;
        float wall = 1.0 - w.y, y = vShip.y;
        float grime = triplanar(w, 0.031), fine = triplanar(w, 0.19);
        float along = mix(vShip.x, vShip.z, step(w.z, w.x));
        float streak = texture2D(uSea, vec2(along * 0.16, y * 0.012)).a;
        float wet = uWaterline * smoothstep(1.3 + fine, 0.2, y);
        float salt = wall * smoothstep(0.5, 0.68, streak) * (0.35 + 0.65 * uWaterline * smoothstep(9.0, 1.5, y));
        float rust = wall * uWaterline * smoothstep(0.44, 0.6, fine * 0.6 + streak * 0.45) * smoothstep(3.2, 0.6, y);
        float chip = smoothstep(0.66, 0.7, triplanar(w, 0.61)) * smoothstep(0.5, 0.62, grime);
        diffuseColor.rgb *= mix(0.94, 1.06, smoothstep(0.3, 0.65, grime));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.65, 0.66), salt * 0.06);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.075, 0.028), clamp(rust, 0.0, 1.0) * 0.1);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.57, 0.58), chip * 0.07);
        diffuseColor.rgb *= 1.0 - 0.28 * wet;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + salt * 0.2 + rust * 0.25 - chip * 0.08 - wet * 0.45, 0.12, 1.0);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * uSunColor * uWaterline * wall * exp(-max(y, 0.0) * 0.16) * 0.09 * caustics(vSite.xz * 1.7 + y * 1.3);`);
  };
  m.customProgramCacheKey = () => 'hull';
  return m;
}
