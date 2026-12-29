import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { ATMOSPHERE } from './glsl/shared';

export type Sky = 'day' | 'dusk';
interface Preset {
  sun: [number, number, number]; sunColor: string; sunPower: number; zenith: string; horizon: string;
  fog: string; deep: string; mid: string; scatter: string; skyPower: number; clouds: number; exposure: number; lights: number;
}

const PRESETS: Record<Sky, Preset> = {
  day: {
    sun: [-0.6, 0.62, 0.42], sunColor: '#fff0dc', sunPower: 3.3, zenith: '#5f8dbd', horizon: '#b4cbdc',
    fog: '#86a9c1', deep: '#26476a', mid: '#426789', scatter: '#4f93a6', skyPower: 1, clouds: 0.38, exposure: 1, lights: 0,
  },
  dusk: {
    sun: [-0.78, 0.34, -0.5], sunColor: '#ffb27c', sunPower: 3.4, zenith: '#425c98', horizon: '#c99a92',
    fog: '#6c7398', deep: '#182f57', mid: '#2d4a78', scatter: '#4b8f9d', skyPower: 0.7, clouds: 0.5, exposure: 1.02, lights: 1,
  },
};

const LERPED = ['uSunColor', 'uZenith', 'uHorizon', 'uFogColor', 'uDeep', 'uMid', 'uScatter'] as const;

/** Owns the light of the scene: sun, HDR sky dome, image-based lighting and the uniforms shaders share. */
export class Atmosphere {
  /** Two soft shadow cascades fitted to the view. */
  readonly sun = new SunLight('#fff', 1);
  readonly dome: THREE.Mesh;
  readonly uniforms: Record<string, THREE.IUniform>;
  exposure = 1;
  lights = 0;
  private current: Sky = 'day';
  private blend = 1;
  private from: Record<string, THREE.Color> = {};
  private fromSun = new THREE.Vector3();
  private environments = {} as Record<Sky, THREE.WebGLRenderTarget>;
  private turned = false;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, sea: THREE.Texture) {
    this.uniforms = {
      uSunDir: { value: new THREE.Vector3() }, uTime: { value: 0 }, uClouds: { value: 0.5 }, uSea: { value: sea },
      ...Object.fromEntries(LERPED.map((n) => [n, { value: new THREE.Color() }])),
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 48, 24),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false,
        vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `${ATMOSPHERE} varying vec3 vDir; void main(){ gl_FragColor = vec4(skyColor(normalize(vDir)), 1.0); }`,
      }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.radius = 3.5;
    this.sun.shadow.normalBias = 0.6;
    this.sun.shadow.bias = -0.0006;
    this.sun.layers.enableAll();
    scene.add(this.sun);
    this.bake();
    this.apply(1);
  }

  /** Keeps the light on the same side of the picture when the battlefield is turned for upright screens. */
  setTurned(turned: boolean): void {
    if (turned === this.turned) return;
    this.turned = turned;
    this.blend = 1;
    this.bake();
    this.apply(1);
  }

  private direction(name: Sky): THREE.Vector3 {
    const [x, y, z] = PRESETS[name].sun;
    return (this.turned ? new THREE.Vector3(z, y, -x) : new THREE.Vector3(x, y, z)).normalize();
  }

  private values(name: Sky): Record<string, THREE.Color> {
    const p = PRESETS[name];
    const c = (hex: string, k = 1) => new THREE.Color(hex).multiplyScalar(k);
    return {
      uSunColor: c(p.sunColor, p.sunPower), uZenith: c(p.zenith, p.skyPower), uHorizon: c(p.horizon, p.skyPower),
      uFogColor: c(p.fog), uDeep: c(p.deep), uMid: c(p.mid), uScatter: c(p.scatter),
    };
  }

  /** Renders the procedural HDR sky into prefiltered cube maps, one per time of day. */
  private bake(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const stage = new THREE.Scene();
    const ground = new THREE.Mesh(new THREE.CircleGeometry(50, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
    ground.position.y = -0.4;
    stage.add(ground);
    const dome = this.dome.clone();
    dome.scale.setScalar(60);
    stage.add(dome);
    for (const name of ['day', 'dusk'] as Sky[]) {
      const v = this.values(name);
      for (const n of LERPED) (this.uniforms[n].value as THREE.Color).copy(v[n]);
      (this.uniforms.uSunDir.value as THREE.Vector3).copy(this.direction(name));
      // Light bounced from the sea fills the underside of the hulls.
      ground.material.color.copy(v.uMid).lerp(new THREE.Color(v.uMid.g, v.uMid.g, v.uMid.g), 0.45).multiplyScalar(1.8);
      this.environments[name]?.dispose();
      this.environments[name] = pmrem.fromScene(stage, 0.02);
    }
    pmrem.dispose();
    ground.geometry.dispose();
    ground.material.dispose();
  }

  get sky(): Sky { return this.current; }

  toggle(): Sky {
    for (const n of LERPED) this.from[n] = (this.uniforms[n].value as THREE.Color).clone();
    this.fromSun.copy(this.uniforms.uSunDir.value as THREE.Vector3);
    this.current = this.current === 'day' ? 'dusk' : 'day';
    this.blend = 0;
    return this.current;
  }

  private apply(k: number): void {
    const p = PRESETS[this.current];
    const v = this.values(this.current);
    const sun = this.uniforms.uSunDir.value as THREE.Vector3;
    const target = this.direction(this.current);
    if (k >= 1) {
      for (const n of LERPED) (this.uniforms[n].value as THREE.Color).copy(v[n]);
      sun.copy(target);
    } else {
      for (const n of LERPED) (this.uniforms[n].value as THREE.Color).lerpColors(this.from[n], v[n], k);
      sun.lerpVectors(this.fromSun, target, k).normalize();
    }
    const other = PRESETS[this.current === 'day' ? 'dusk' : 'day'];
    const mix = (key: 'clouds' | 'exposure' | 'lights') => other[key] + (p[key] - other[key]) * k;
    this.uniforms.uClouds.value = mix('clouds');
    this.exposure = mix('exposure');
    this.lights = mix('lights');
    this.scene.environment = k > 0.5 ? this.environments[this.current].texture : this.environments[this.current === 'day' ? 'dusk' : 'day'].texture;
    this.scene.environmentIntensity = 1.25 * (0.55 + 0.45 * Math.abs(k * 2 - 1));
    this.sun.color.copy(this.uniforms.uSunColor.value as THREE.Color);
    this.sun.intensity = 1;
  }

  update(dt: number, time: number, eye: THREE.Vector3, far: number, reach: number): void {
    this.uniforms.uTime.value = time;
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / 6);
      this.apply(this.blend * this.blend * (3 - 2 * this.blend));
    }
    this.dome.position.copy(eye);
    this.dome.scale.setScalar(far * 0.9);
    this.sun.position.copy(this.uniforms.uSunDir.value as THREE.Vector3);
    this.sun.shadow.camera.far = reach;
  }
}
