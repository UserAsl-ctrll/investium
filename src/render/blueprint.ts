import * as THREE from 'three';
import type { Model } from '../models/ships';

const cache = new Map<Model, HTMLCanvasElement>();

/** Line drawing of a model for the unit card, rendered once from the same geometry used in battle. */
export function blueprint(renderer: THREE.WebGLRenderer, model: Model): HTMLCanvasElement {
  const known = cache.get(model);
  if (known) return known;
  const W = 440, H = 264;
  // Render targets hold linear values; these colours must reach the canvas untouched.
  const paint = (hex: number) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);
  const scene = new THREE.Scene();
  const lines = new THREE.LineBasicMaterial({ color: paint(0xdcebff), transparent: true, opacity: 0.55 });
  const fill = new THREE.MeshBasicMaterial({ color: paint(0x2b62b8), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const add = (g: THREE.BufferGeometry, at: [number, number, number]) => {
    for (const o of [new THREE.Mesh(g, fill), new THREE.LineSegments(new THREE.EdgesGeometry(g, 28), lines)]) { o.position.set(...at); scene.add(o); }
  };
  add(model.hull, [0, 0, 0]);
  for (const p of model.parts) add(p.geometry, p.at);
  const box = new THREE.Box3().setFromObject(scene), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const half = Math.max(size.x * 0.44 + size.z * 0.25, (size.y * 0.5 + size.z * 0.3 + size.x * 0.12) * (W / H)) * 1.06;
  const cam = new THREE.OrthographicCamera(-half, half, (half * H) / W, (-half * H) / W, 1, 2000);
  cam.position.copy(mid).add(new THREE.Vector3(0.42, 0.55, 0.85).multiplyScalar(500));
  cam.lookAt(mid);
  const target = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
  renderer.setRenderTarget(target);
  renderer.setClearColor(0, 0);
  renderer.clear();
  renderer.render(scene, cam);
  const pixels = new Uint8Array(W * H * 4);
  renderer.readRenderTargetPixels(target, 0, 0, W, H, pixels);
  renderer.setRenderTarget(null);
  target.dispose();
  scene.traverse((o) => { if (o instanceof THREE.LineSegments) o.geometry.dispose(); });
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d')!, image = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) image.data.set(pixels.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  ctx.putImageData(image, 0, 0);
  cache.set(model, canvas);
  return canvas;
}
