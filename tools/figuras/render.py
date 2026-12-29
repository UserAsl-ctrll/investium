"""Uso: python render.py muestra <ejercito> <papel>... [--yaw N] [--anim idle|walk:0.3|hit:1] [--px 200] [--out carpeta]"""
import sys, os, importlib; sys.path[:0] = [os.path.dirname(__file__), os.path.join(os.path.dirname(__file__), 'ejercitos')]
from kit import *
from scipy.ndimage import uniform_filter, gaussian_filter
ELEV = 26
def setup(samples):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.samples = samples; c.use_denoising = True; c.max_bounces = 4; c.use_adaptive_sampling = True
    s.render.film_transparent = True; s.view_settings.view_transform = 'Standard'; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.use_persistent_data = False
    s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('HILOS', 4))
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.68, .72, .84, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75
    for rot, e, col, ang in (((48, 0, -38), 3.6, (1, .9, .72), 9), ((62, 0, 125), 1.5, (.75, .85, 1), 20)):
        l = bpy.data.lights.new('l', 'SUN'); l.energy = e; l.color = col; l.angle = math.radians(ang); o = bpy.data.objects.new('l', l); o.rotation_euler = [math.radians(a) for a in rot]; o['keep'] = 1; s.collection.objects.link(o)
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; o = bpy.data.objects.new('c', cam); o['keep'] = 1; s.collection.objects.link(o); s.camera = o
def clear():
    for o in list(bpy.data.objects):
        if not o.get('keep'): bpy.data.objects.remove(o)
    for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)
def shoot(path, w, h, ox, oy, px, over=2, k=5):
    """Lienzo de w x h px finales con los pies en (ox, oy); px = píxeles por metro."""
    s = bpy.context.scene; r = s.render; r.resolution_x, r.resolution_y, r.resolution_percentage = w * over, h * over, 100; cam = s.camera; cam.data.ortho_scale = max(w, h) / px
    e = math.radians(ELEV); dx, up = (w / 2 - ox) / px, (oy - h / 2) / px   # desplazamiento en el plano de cámara
    d = V((0, -cos(e), sin(e))); u = V((0, sin(e), cos(e))); cam.location = d * 30 + V((dx, 0, 0)) + u * up; cam.rotation_euler = (pi / 2 - e, 0, 0); cam.data.clip_end = 100
    r.filepath = path; bpy.ops.render.render(write_still=True); return paint(Image.open(path), over, k)
def kuwahara(a, k):
    """Suaviza en planchas de color respetando bordes: el acabado de gouache."""
    f = a.astype(np.float32); q = k // 2 + 1; best = None; out = np.zeros_like(f); L = f[..., :3].mean(-1)
    for sy in (-1, 1):
        for sx in (-1, 1):
            o = (sy * (k // 2), sx * (k // 2)); m = uniform_filter(L, k, origin=o); v = uniform_filter(L * L, k, origin=o) - m * m; mean = np.stack([uniform_filter(f[..., i], k, origin=o) for i in range(4)], -1); t = v if best is None else np.minimum(best, v); pick = np.ones(v.shape, bool) if best is None else v < best; out[pick] = mean[pick]; best = t
    return out
def paint(im, over, k=5):
    a = np.asarray(im.convert('RGBA'), np.float32) / 255; a[..., :3] *= a[..., 3:]; a = kuwahara(a, k); al = a[..., 3:]; c = a[..., :3] / np.maximum(al, 1e-3)
    l = c.mean(-1, keepdims=True); c = np.clip(l + (c - l) * 1.04, 0, 1); c = np.clip((c - .5) * 1.1 + .55, 0, 1)
    inner = gaussian_filter(al[..., 0], over * .8); edge = np.clip((1 - inner) * 1.7, 0, 1)[..., None]; c = c * (1 - .72 * edge) + np.array([.10, .06, .07]) * .72 * edge   # filo oscuro fino, no contorno
    return Image.fromarray((np.concatenate([np.clip(c, 0, 1), al], -1) * 255).astype(np.uint8)).resize((im.width // over, im.height // over), Image.LANCZOS)
def build(spec, anim, yaw):
    clear(); STACK[:] = [R('Z', yaw)]; h = spec['hold']; spec['f'](Pose(h, anim, spec.get('mounted', False), spec.get('w', .2)))
VISTAS = dict(f=-40, b=35)          # de frente y de espaldas; el juego las voltea para la izquierda
FOTOS = ['idle'] + [('walk', i / 6) for i in range(6)] + [('hit', i) for i in range(3)]
PX = 84                              # píxeles por metro en el sprite de batalla
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'sprites')
def fast():   # a tamaño de batalla se ve igual que con 48 muestras y tarda la mitad
    c = bpy.context.scene.cycles; c.samples = 10; c.max_bounces = 2; c.denoising_quality = 'FAST'; c.denoising_prefilter = 'NONE'
def lienzo(px, pad=.12):
    """Lienzo justo para lo que hay en escena: ancho, alto y posición de los pies."""
    e = math.radians(ELEV); P = [o.matrix_world @ V(c) for o in bpy.data.objects if o.type == 'MESH' for c in o.bound_box]; X = [p.x for p in P]; Y = [p.y * sin(e) + p.z * cos(e) for p in P]
    l, r_, d, u = (int((v + pad) * px) for v in (-min(X), max(X), -min(Y), max(Y))); return l + r_, d + u, l, u
def bake(army, role):
    """Todas las fotos de una figura en una lámina, más su retrato grande. Deja la ficha en un .json."""
    import json, tempfile
    spec = importlib.import_module(army).SPEC[role]; big = role in ('siege', 'hero'); tmp = tempfile.mktemp('.png'); shots = []; setup(48); fast()
    def crop():
        W, H, ox, oy = lienzo(PX); im = shoot(tmp, W, H, ox, oy, PX, k=3)
        b = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox(); shots.append((im.crop(b), ox - b[0], oy - b[1]))
    for yaw in VISTAS.values():
        for f in FOTOS: build(spec, f, yaw); crop()
    clear(); fall = R('Z', -40) @ (T(0, 0, .36) @ R('X', 80) @ T(0, 0, -1.0) if role == 'hero' else R('X', 16) @ R('Y', 10) @ T(0, 0, -.12) if big else T(.8, 0, .16) @ R('Y', -87))
    STACK[:] = [fall]; spec['f'](Pose(spec['hold'], 'idle', spec.get('mounted', False), spec.get('w', .2))); crop()
    order = sorted(range(len(shots)), key=lambda i: -shots[i][0].height); LW = 1600; x = y = row = 0; meta = [0] * len(shots)
    for i in order:
        im, a, b = shots[i]
        if x + im.width > LW: x, y, row = 0, y + row + 2, 0
        meta[i] = [x, y, im.width, im.height, a, b]; x += im.width + 2; row = max(row, im.height)
    sheet_ = Image.new('RGBA', (max(m[0] + m[2] for m in meta), y + row))
    for m, s in zip(meta, shots): sheet_.paste(s[0], (m[0], m[1]))
    os.makedirs(RAIZ, exist_ok=True); sheet_.save(f'{RAIZ}/{army}-{role}.webp', quality=88, method=6)
    p = 165 if big else 235; build(spec, 'idle', -40); bpy.context.scene.cycles.samples = 20; w, h, ox, oy = lienzo(p); im = shoot(tmp, w, h, ox, oy, p); b = im.getbbox()
    im.crop(b).save(f'{RAIZ}/{army}-{role}-retrato.webp', quality=88, method=6); json.dump(dict(f=meta, r=[ox - b[0], oy - b[1], p]), open(f'{RAIZ}/{army}-{role}.json', 'w')); os.remove(tmp)
def index():
    """Junta las fichas en js/sprites.js, que es lo que lee el juego."""
    import json, glob
    d = {os.path.basename(f)[:-5]: json.load(open(f)) for f in sorted(glob.glob(RAIZ + '/*.json'))}
    open(RAIZ + '/../js/sprites.js', 'w').write("'use strict';\n// Generado por tools/figuras/hornear.sh. f: fotos [x, y, ancho, alto, pieX, pieY]; r: retrato [pieX, pieY, px por metro]\nconst SPRITE_PX = %d, SPRITES = %s;\n" % (PX, json.dumps(d, separators=(',', ':')))); print(len(d), 'figuras en js/sprites.js')
if __name__ == '__main__' and sys.argv[1] == 'muestra':
    import argparse, time; ap = argparse.ArgumentParser(); ap.add_argument('x'); ap.add_argument('army'); ap.add_argument('roles', nargs='+'); ap.add_argument('--yaw', type=float, default=-40); ap.add_argument('--anim', default='idle'); ap.add_argument('--px', type=int, default=200); ap.add_argument('--out', default='/tmp/fig'); ap.add_argument('--top', type=float, default=2.6); ap.add_argument('--wide', type=float, default=1.9); a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
    A = importlib.import_module(a.army); setup(48); an = a.anim.split(':'); an = an[0] if len(an) == 1 else (an[0], float(an[1]) if an[0] == 'walk' else int(an[1]))
    for r in a.roles:
        t = time.time(); build(A.SPEC[r], an, a.yaw); w, h = int(a.wide * a.px), int(a.top * a.px); p = f'{a.out}/{a.army}-{r}.png'; shoot(p, w, h, w // 2, h - int(.25 * a.px), a.px).save(p); print(r, round(time.time() - t, 1), 's', flush=True)
elif __name__ == '__main__' and sys.argv[1] == 'hornear': bake(*sys.argv[2].split('-')); print('listo', sys.argv[2], flush=True)
elif __name__ == '__main__' and sys.argv[1] == 'indice': index()
