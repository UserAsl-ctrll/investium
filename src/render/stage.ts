import * as THREE from 'three';
import type { SimEvent, Theatre, Unit } from '../sim/types';
import type { World } from '../sim/world';
import { Atmosphere, type Sky } from './atmosphere';
import { Effects } from './fx';
import { Islands } from './islands';
import { Ocean } from './ocean';
import { Post } from './post';
import { SurfaceMap } from './surface';
import { seaTexture } from './textures';
import { HULL_LAYER, Vessels } from './vessels';
import { hullClip } from './hullMaterial';
import type { CameraRig } from './cameraRig';

export type Quality = 'ultra' | 'high' | 'medium' | 'low';
export const QUALITIES: Quality[] = ['ultra', 'high', 'medium', 'low'];
const TIERS: Record<Quality, { scale: number; atmos: boolean; reflection: number; lens: boolean; bloom: boolean; ssr: boolean; refraction: boolean; samples: number; shadow: number }> = {
  ultra: { ssr: true, refraction: true, scale: 2, atmos: true, reflection: 0.6, lens: true, bloom: true, samples: 4, shadow: 2048 },
  high: { ssr: true, refraction: true, scale: 1.25, atmos: true, reflection: 0.5, lens: true, bloom: true, samples: 4, shadow: 1536 },
  medium: { ssr: false, refraction: true, scale: 1, atmos: false, reflection: 0.35, lens: true, bloom: true, samples: 2, shadow: 1024 },
  low: { ssr: false, refraction: false, scale: 0.68, atmos: false, reflection: 0, lens: false, bloom: false, samples: 0, shadow: 768 },
};

/** Owns the GPU: scene layers (sky, water, hulls, effects) and the order they are drawn in. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly atmosphere: Atmosphere;
  readonly vessels: Vessels;
  readonly effects: Effects;
  readonly post: Post;
  quality: Quality = 'high';
  private scene = new THREE.Scene();
  private ocean: Ocean;
  private islands: Islands;
  private surface: SurfaceMap;
  private reflectionTarget = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 });
  private refractionTarget = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  private mirror = new THREE.PerspectiveCamera();
  private visionClock = 0;
  private width = 1;
  private height = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // drawn once per frame, with the main camera
    this.renderer.autoClear = false;
    this.renderer.info.autoReset = false;

    const sea = seaTexture();
    this.atmosphere = new Atmosphere(this.renderer, this.scene, sea);
    this.surface = new SurfaceMap(Math.min(2048, this.renderer.capabilities.maxTextureSize));
    this.ocean = new Ocean(this.atmosphere, this.surface, (this.islands = new Islands(this.atmosphere)));
    this.vessels = new Vessels(this.atmosphere);
    this.effects = new Effects(this.vessels, this.atmosphere);
    this.post = new Post(this.renderer, this.atmosphere);
    this.effects.onBlast = (x, y, z) => {
      this.ocean.shock(x, z, this.atmosphere.uniforms.uTime.value);
      this.post.heat(x, y + 4, z);
    };
    this.effects.onChurn = (x, z, r, s) => this.surface.burst(x, z, r, s);
    this.ocean.refraction.value = this.refractionTarget.texture;
    this.ocean.refractionDepth.value = this.refractionTarget.depthTexture;
    this.ocean.reflection.value = this.reflectionTarget.texture;
    this.scene.add(this.atmosphere.dome, this.ocean.mesh, this.islands.group, this.vessels.group, this.vessels.navLights, this.effects.group);
  }

  setQuality(q: Quality): void {
    this.quality = q;
    const t = TIERS[q];
    this.post.atmos = t.atmos; this.post.lens = t.lens; this.post.bloom = t.bloom; this.post.ssr = t.ssr;
    this.ocean.lite = q === 'low';
    this.post.scene.samples = t.samples;
    this.post.scene.dispose();
    const shadow = this.atmosphere.sun.shadow;
    if (shadow.mapSize.x !== t.shadow) { shadow.mapSize.set(t.shadow, t.shadow); shadow.map?.dispose(); shadow.map = null; }
    this.resize(this.width, this.height);
  }

  resize(width: number, height: number): void {
    this.width = width; this.height = height;
    this.atmosphere.setTurned(height > width);
    const t = TIERS[this.quality];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, t.scale));
    this.renderer.setSize(width, height, false);
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.post.resize(size.x, size.y);
    const k = t.reflection || 0.01;
    this.refractionTarget.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
    this.ocean.view.value.set(size.x, size.y, 20, t.refraction ? 1 : 0);
    this.reflectionTarget.setSize(Math.max(4, size.x * k), Math.max(4, size.y * k));
  }

  /** Loads the terrain of a battlefield. */
  setTheatre(theatre: Theatre): void {
    const { fog } = theatre;
    this.post.fogBanks.forEach((v, i) => (fog[i] ? v.set(fog[i].x, fog[i].z, fog[i].r) : v.set(9e4, 9e4, 1)));
    this.islands.load(theatre);
    this.effects.shore = this.islands.shore;
  }

  setSky(sky: Sky): Sky { return this.atmosphere.current === sky ? sky : this.atmosphere.toggle(); }

  toggleSky(): Sky { return this.atmosphere.toggle(); }

  handle(e: SimEvent, world: World, seen: (u: Unit) => boolean): void { this.effects.handle(e, world, seen); }

  /** Mirror the camera through the sea plane and draw only the hulls. */
  private renderReflection(rig: CameraRig): void {
    this.renderer.setRenderTarget(this.reflectionTarget);
    this.renderer.setClearColor(0, 0);
    this.renderer.clear();
    if (!TIERS[this.quality].reflection) return;
    const { camera } = rig;
    const look = camera.getWorldDirection(new THREE.Vector3());
    this.mirror.position.set(camera.position.x, -camera.position.y, camera.position.z);
    this.mirror.up.set(0, 1, 0);
    this.mirror.lookAt(this.mirror.position.clone().add(new THREE.Vector3(look.x, -look.y, look.z)));
    this.mirror.projectionMatrix.copy(camera.projectionMatrix);
    this.mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    this.mirror.updateMatrixWorld();
    this.mirror.layers.set(HULL_LAYER);
    this.ocean.reflectionMatrix.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(this.mirror.projectionMatrix).multiply(this.mirror.matrixWorldInverse);
    hullClip.value = 1;
    this.renderer.render(this.scene, this.mirror);
    hullClip.value = 0;
  }

  /** Draw only what lies under the surface; the ocean bends and absorbs it. */
  private renderRefraction(rig: CameraRig): void {
    if (!TIERS[this.quality].refraction) return;
    this.renderer.setRenderTarget(this.refractionTarget);
    this.renderer.clear();
    rig.camera.layers.set(HULL_LAYER);
    hullClip.value = -1;
    this.islands.group.visible = false; // the ocean shader paints the seabed itself
    this.renderer.render(this.scene, rig.camera);
    this.islands.group.visible = true;
    hullClip.value = 0;
  }

  render(world: World, rig: CameraRig, seen: (u: Unit) => boolean, alpha: number, time: number, dt: number): void {
    const { camera } = rig;
    this.renderer.info.reset();
    const span = rig.span();
    this.atmosphere.update(dt, time, camera.position, camera.far, rig.focusDistance() * (rig.chase ? 3 : 1.9));
    this.ocean.view.value.z = camera.near;
    this.vessels.update(world, seen, alpha, time, dt, this.atmosphere.lights, this.post.scene.height * 0.5 * camera.projectionMatrix.elements[5]);
    this.effects.update(world, seen, time, alpha, dt);
    this.surface.update(world, time, seen, this.vessels.pose, this.vessels.slam);
    this.visionClock -= dt;
    if (this.visionClock <= 0) { this.visionClock = 0.2; this.ocean.updateVision(world); }

    this.surface.render(this.renderer, span.x, span.z, span.half, dt);
    this.renderReflection(rig);
    this.renderRefraction(rig);
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.setRenderTarget(this.post.scene);
    this.renderer.setClearColor(0, 1);
    this.renderer.clear();
    camera.layers.enableAll(); // the refraction pass narrows this to the hulls
    this.renderer.render(this.scene, camera);
    this.post.aberration = this.effects.aberration;
    this.post.render(camera, rig.focusDistance(), dt);
  }
}
