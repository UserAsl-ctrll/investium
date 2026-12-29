"""Taller de figuras 3D: formas, materiales, esqueleto y poses. Medidas en metros.
Una figura mira hacia +X, su izquierda es +Y y arriba es +Z. Cada fotograma se construye de cero a partir de la pose."""
import bpy, math, numpy as np
from mathutils import Matrix, Vector as V
from PIL import Image, ImageDraw

pi, sin, cos = math.pi, math.sin, math.cos
lerp = lambda a, b, t: a + (b - a) * t
T = lambda x=0, y=0, z=0: Matrix.Translation((x, y, z))
R = lambda ax, deg: Matrix.Rotation(math.radians(deg), 4, ax)
S = lambda x, y=None, z=None: Matrix.Diagonal((x, y if y is not None else x, z if z is not None else x, 1))
STACK = [Matrix.Identity(4)]
QUALITY = {'n': 20, 'sub': 1}

class at:
    """with at(T(..) @ R(..)): coloca lo que se dibuje dentro."""
    def __init__(self, m): self.m = m
    def __enter__(self): STACK.append(STACK[-1] @ self.m)
    def __exit__(self, *a): STACK.pop()

def frame(a, b, up=V((0, 0, 1))):
    """Matriz con origen en a y eje X hacia b."""
    a, b = V(a), V(b); x = (b - a).normalized(); up = V(up)
    if abs(x.dot(up)) > .98: up = V((-1, 0, 0))
    y = up.cross(x).normalized(); z = x.cross(y)
    m = Matrix((x, y, z)).transposed().to_4x4(); m.translation = a; return m

# ---------- Materiales ----------
def _tile(kind, n=128):
    y, x = np.mgrid[0:n, 0:n] / n; rng = np.random.default_rng(3)
    if kind == 'lace':   # láminas atadas con cordón de seda
        c = np.abs((x * 4) % 1 - .5) * 2; m = (c < .62) * ((y > .12) & (y < .9)); h = m * (.5 + .5 * np.cos((x * 4 % 1 - .5) * 3)) + (y > .1) * .4
    elif kind == 'mail':
        h = np.zeros((n, n))
        for r in range(4):
            for q in range(-1, 5):
                cx, cy = (q + (r % 2) * .5) / 4, (r + .5) / 4; d = np.hypot(x - cx, (y - cy)); h = np.maximum(h, np.exp(-((d - .11) / .035) ** 2))
        m = h < .35
    elif kind == 'quilt':
        a, b = np.abs((x + y) * 2 % 1 - .5), np.abs((x - y) * 2 % 1 - .5); e = np.minimum(.5 - a, .5 - b) * 2; h = np.clip(e * 2.2, 0, 1) ** .5; m = e < .1
    elif kind == 'scale':
        u, w = x * 3 % 1, y * 2 % 1; h = np.minimum(np.minimum(u, 1 - u), np.minimum(w, 1 - w)); h = np.clip(h * 7, 0, 1); m = (h < .4) | (np.hypot(u - .5, w - .25) < .1)
    elif kind == 'wood':
        g = sum(np.sin((y * f + p + .04 * np.sin(x * 6.28)) * 6.28) / f for f, p in ((3, .1), (7, .5), (13, .8), (29, .3))); h = (g - g.min()) / np.ptp(g); m = h * .6
    elif kind == 'planks':
        w = y * 3 % 1; h = np.clip(np.minimum(w, 1 - w) * 14, 0, 1); m = h < .5
    elif kind == 'pleat':
        h = .5 + .5 * np.sin(x * 6.28 * 4); m = h < .22
    elif kind == 'star':
        a = np.arctan2(y - .5, x - .5); d = np.hypot(x - .5, y - .5); m = d < .27 + .07 * np.cos(a * 8); h = m * 1.
    elif kind == 'stripe':
        m = (x * 2 % 1) < .5; h = np.ones((n, n))
    else: h = m = np.zeros((n, n))
    im = np.zeros((n, n, 4)); im[..., 0] = m; im[..., 1] = h; im[..., 3] = 1; return im
def _img(kind):
    k = 'tile_' + kind
    if k in bpy.data.images: return bpy.data.images[k]
    a = _tile(kind); i = bpy.data.images.new(k, a.shape[1], a.shape[0], float_buffer=True); i.colorspace_settings.name = 'Non-Color'; i.pixels = a[::-1].ravel().tolist(); i.pack(); return i
def rgb(h, k=1): h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]; return [((v / 12.92 if v < .04045 else ((v + .055) / 1.055) ** 2.4) * k) for v in c] + [1]

def mat(color, rough=.7, metal=0, pat=None, c2='#111111', size=.12, bump=.5, glow=0, image=None, var=.22):
    """size = lado de la loseta en metros."""
    name = f'{color}|{rough}|{metal}|{pat}|{c2}|{size}|{bump}|{glow}|{image}'
    if name in bpy.data.materials: return bpy.data.materials[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes, nt.links; b = N['Principled BSDF']
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    col = N.new('ShaderNodeRGB'); col.outputs[0].default_value = rgb(color); out = col.outputs[0]
    uv = N.new('ShaderNodeUVMap')
    def mixn(f, a, c, mode='MIX'):
        q = N.new('ShaderNodeMix'); q.data_type = 'RGBA'; q.blend_type = mode
        for i, v in ((0, f), (6, a), (7, c)):
            if hasattr(v, 'links'): L.new(v, q.inputs[i])
            else: q.inputs[i].default_value = v
        return q.outputs[2]
    if image:
        t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images[image]; L.new(uv.outputs[0], t.inputs[0]); out = t.outputs[0]
    height = None
    if pat:
        mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / size, 1 / size, 1); L.new(uv.outputs[0], mp.inputs[0])
        t = N.new('ShaderNodeTexImage'); t.image = _img(pat); L.new(mp.outputs[0], t.inputs[0]); s = N.new('ShaderNodeSeparateColor'); L.new(t.outputs[0], s.inputs[0])
        out = mixn(s.outputs[0], out, rgb(c2)); height = s.outputs[1]
    if var:  # manchas de pincel
        tc = N.new('ShaderNodeTexCoord'); nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 9; nz.inputs['Detail'].default_value = 3; L.new(tc.outputs['Object'], nz.inputs[0])
        rp = N.new('ShaderNodeMapRange'); rp.inputs[1].default_value = .3; rp.inputs[2].default_value = .7; rp.inputs[3].default_value = 1 - var; rp.inputs[4].default_value = 1 + var; L.new(nz.outputs[0], rp.inputs[0])
        g = N.new('ShaderNodeCombineColor'); [L.new(rp.outputs[0], g.inputs[i]) for i in range(3)]; out = mixn(1., out, g.outputs[0], 'MULTIPLY')
    ao = N.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .07; ao.samples = 6   # lavado oscuro en las juntas
    pw = N.new('ShaderNodeMapRange'); pw.inputs[1].default_value = .25; pw.inputs[2].default_value = .95; pw.inputs[3].default_value = .18; L.new(ao.outputs['AO'], pw.inputs[0])
    g = N.new('ShaderNodeCombineColor'); [L.new(pw.outputs[0], g.inputs[i]) for i in range(3)]; out = mixn(1., out, g.outputs[0], 'MULTIPLY')
    L.new(out, b.inputs['Base Color'])
    if height is not None and bump:
        bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .012; L.new(height, bp.inputs['Height']); L.new(bp.outputs[0], b.inputs['Normal'])
    elif rough > .75 and not image:
        tc = N.new('ShaderNodeTexCoord'); wv = N.new('ShaderNodeTexNoise'); wv.inputs['Scale'].default_value = 11; wv.inputs['Detail'].default_value = 1; wv.inputs['Distortion'].default_value = 1.6; L.new(tc.outputs['Object'], wv.inputs[0]); bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .55; bp.inputs['Distance'].default_value = .03; L.new(wv.outputs[0], bp.inputs['Height']); L.new(bp.outputs[0], b.inputs['Normal'])
    if glow: b.inputs['Emission Color'].default_value = rgb(color); b.inputs['Emission Strength'].default_value = glow
    return m

def picture(name, w, h, draw, bg='#ffffff'):
    """Tela pintada con PIL; draw(d, w, h) dibuja a 2x."""
    if name not in bpy.data.images:
        im = Image.new('RGB', (w * 2, h * 2), bg); draw(ImageDraw.Draw(im), w * 2, h * 2); a = np.asarray(im.convert('RGBA'), dtype=np.float32) / 255
        i = bpy.data.images.new(name, w * 2, h * 2); i.pixels = a[::-1].ravel().tolist(); i.pack()
    return name

# ---------- Formas ----------
def add(verts, faces, m, uvs=None, sub=0, thick=0, bevel=0, smooth=True, remesh=0, closed=True):
    me = bpy.data.meshes.new('m'); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    if uvs is not None:
        lay = me.uv_layers.new(name='UVMap').data
        flat = [c for f in uvs for uv in f for c in uv]; lay.foreach_set('uv', flat)
    else: me.uv_layers.new(name='UVMap')
    ob = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(ob); ob.matrix_world = STACK[-1]
    if m: me.materials.append(m)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if thick: q = ob.modifiers.new('t', 'SOLIDIFY'); q.thickness = thick; q.offset = 1
    if bevel: q = ob.modifiers.new('b', 'BEVEL'); q.width = bevel; q.segments = 2; q.limit_method = 'ANGLE'
    if sub: q = ob.modifiers.new('s', 'SUBSURF'); q.levels = q.render_levels = sub
    return ob

def rings(rs, m, caps=(True, True), sub=None, thick=0, wrap=True):
    """Superficie entre anillos de puntos (listas del mismo largo)."""
    n = len(rs[0]); k = n if wrap else n - 1; vs = [p for r in rs for p in r]; fs, uv = [], []; v = 0
    for i in range(len(rs) - 1):
        dv = max((V(rs[i + 1][j]) - V(rs[i][j])).length for j in (0, n // 3)); per = sum((V(rs[i][(j + 1) % n]) - V(rs[i][j])).length for j in range(k)); per2 = sum((V(rs[i + 1][(j + 1) % n]) - V(rs[i + 1][j])).length for j in range(k)); per = max(per, per2)
        for j in range(k):
            a, b = i * n + j, i * n + (j + 1) % n; fs.append((a, b, b + n, a + n)); u0, u1 = per * j / k, per * (j + 1) / k; uv.append(((u0, v), (u1, v), (u1, v + dv), (u0, v + dv)))
        v += dv
    for c, i in ((caps[0], 0), (caps[1], len(rs) - 1)):
        if c and wrap: f = [i * n + j for j in range(n)]; fs.append(tuple(f if i else f[::-1])); uv.append(tuple((0, 0) for _ in f))
    return add(vs, fs, m, uv, sub=QUALITY['sub'] if sub is None else sub, thick=thick)

def loft(sec, m, n=None, fold=None, caps=(True, True), thick=0, sub=None, box=0):
    """Secciones horizontales (x, y, z, rx, ry). fold=(pliegues, amplitud, fase): la tela ondula más abajo. box: cuadra la sección."""
    n = n or (max(QUALITY['n'], fold[0] * 5) if fold else QUALITY['n']); out = []
    for i, (x, y, z, rx, ry) in enumerate(sec):
        t = i / max(1, len(sec) - 1); r = []
        for j in range(n):
            a = 2 * pi * j / n; k = 1 + (fold[1] * t * (sin(a * fold[0] + (fold[2] if len(fold) > 2 else 0)) + .4 * sin(a * (fold[0] * 2 + 1) + 1)) if fold else 0); c, s = cos(a), sin(a)
            if box: q = (abs(c) ** (2 + box) + abs(s) ** (2 + box)) ** (-1 / (2 + box)); c, s = c * q, s * q
            r.append((x + rx * k * c, y + ry * k * s, z))
        out.append(r)
    return rings(out, m, caps, sub, thick)

def tube(pts, rad, m, n=12, caps=True, sub=None, flat=1, fold=None):
    """Tubo por una línea de puntos; rad = número o lista; flat aplasta la sección."""
    pts = [V(p) for p in pts]; rad = [rad] * len(pts) if isinstance(rad, (int, float)) else rad; out = []; up = None
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if up is None: up = V((0, 1, 0)) if abs(d.y) < .9 else V((0, 0, 1))
        a = (up - d * up.dot(d)).normalized(); b = d.cross(a); up = a
        k = [1 + (fold[1] * sin(2 * pi * j / n * fold[0] + i * 1.3) * (1 + .6 * sin(i * 2.1)) if fold else 0) for j in range(n)]; out.append([p + a * cos(2 * pi * j / n) * rad[i] * k[j] + b * sin(2 * pi * j / n) * rad[i] * k[j] * flat for j in range(n)])
    return rings(out, m, (caps, caps), sub)

def ball(p, r, m, n=16):
    r = r if hasattr(r, '__len__') else (r, r, r); k = n // 2; rs = [[(p[0] + r[0] * sin(pi * (i + .02) / (k + .04)) * cos(2 * pi * j / n), p[1] + r[1] * sin(pi * (i + .02) / (k + .04)) * sin(2 * pi * j / n), p[2] - r[2] * cos(pi * (i + .02) / (k + .04))) for j in range(n)] for i in range(k + 1)]
    return rings(rs, m, sub=0)

def box(c, s, m, bevel=.008): x, y, z = c; a, b, h = s[0] / 2, s[1] / 2, s[2] / 2; vs = [(x + i * a, y + j * b, z + k * h) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]; fs = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]; dim = [(s[1], s[2])] * 2 + [(s[0], s[2])] * 2 + [(s[0], s[1])] * 2; return add(vs, fs, m, [((0, 0), (0, d[1]), d, (d[0], 0)) if i in (0, 3) else ((0, 0), (d[0], 0), d, (0, d[1])) for i, d in enumerate(dim)], bevel=bevel, smooth=False)

def plate(outline, th, m, bevel=.004, smooth=False):
    """Silueta (x, z) extruida en Y con canto biselado."""
    n = len(outline); vs = [(x, -th / 2, z) for x, z in outline] + [(x, th / 2, z) for x, z in outline]; fs = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [((i + 1) % n, i, i + n, (i + 1) % n + n) for i in range(n)]
    uv = [tuple(outline[i] for i in range(n)), tuple(outline[i - n] for i in range(2 * n - 1, n - 1, -1))] + [((0, 0), (.1, 0), (.1, th), (0, th))] * n; return add(vs, fs, m, uv, bevel=bevel, smooth=smooth)

def sheet(fn, m, nu=8, nv=14, thick=.006, sub=1):
    """Tela: fn(u, v) -> punto, con u, v en 0..1 (v=1 arriba) y UV normalizado."""
    vs = [fn(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]; fs, uv = [], []; w = nu + 1
    for j in range(nv):
        for i in range(nu): a = j * w + i; fs.append((a, a + 1, a + 1 + w, a + w)); uv.append(((i / nu, j / nv), ((i + 1) / nu, j / nv), ((i + 1) / nu, (j + 1) / nv), (i / nu, (j + 1) / nv)))
    return add(vs, fs, m, uv, sub=sub, thick=thick)

def lames(z0, z1, r0, r1, a0, a1, rows, m, c=(0, 0), thick=.008, n=8, edge=None):
    """Placas curvas solapadas de z0 (arriba) a z1 (abajo). r0, r1 = (rx, ry); ángulos en grados, 0 = delante, 90 = izquierda."""
    for i in range(rows):
        t0, t1 = i / rows, (i + 1.18) / rows; out = []
        for t, o in ((t1, .012), (t0, 0)):
            rx, ry, z = lerp(r0[0], r1[0], t) + o, lerp(r0[1], r1[1], t) + o, lerp(z0, z1, min(t, 1.05)); out.append([(c[0] + rx * cos(math.radians(lerp(a0, a1, j / n))), c[1] + ry * sin(math.radians(lerp(a0, a1, j / n))), z) for j in range(n + 1)])
        rings(out, m, (False, False), 0, thick, wrap=False)
        if edge: tube([V(p) + V((0, 0, .002)) for p in out[0]], .007, edge, 6, sub=0)

def sculpt(parts, m, voxel=.012, smooth=6):
    """Funde varias formas en una sola pieza orgánica (cabezas, caballos)."""
    obs = parts(); bpy.ops.object.select_all(action='DESELECT')
    dg = bpy.context.evaluated_depsgraph_get(); vs, fs = [], []
    for o in obs:
        e = o.evaluated_get(dg); me = e.to_mesh(); k = len(vs); w = STACK[-1].inverted() @ o.matrix_world; vs += [w @ v.co for v in me.vertices]; fs += [tuple(k + i for i in p.vertices) for p in me.polygons]; e.to_mesh_clear(); bpy.data.objects.remove(o)
    ob = add(vs, fs, m); q = ob.modifiers.new('r', 'REMESH'); q.mode = 'VOXEL'; q.voxel_size = voxel; q.use_smooth_shade = True; q = ob.modifiers.new('s', 'SMOOTH'); q.iterations = smooth; q.factor = .5; return ob

def ik(a, b, l1, l2, pole):
    a, b = V(a), V(b); d = b - a; L = min(d.length, (l1 + l2) * .999); x = d.normalized(); k = (l1 * l1 - l2 * l2 + L * L) / (2 * L); h = math.sqrt(max(0, l1 * l1 - k * k)); p = V(pole); p = (p - x * p.dot(x)).normalized(); return a + x * k + p * h

# ---------- Esqueleto y poses ----------
class Pose:
    """anim: 'idle' | ('walk', 0..1) | ('hit', 0..3) con 0 armar, 1 golpe, 2 seguir, 3 recoger."""
    def __init__(s, hold, anim='idle', mounted=False, w=.2):
        s.anim, s.hold, s.mounted = anim, hold, mounted; walk = anim[1] * 2 * pi if anim[0] == 'walk' else None; k = anim[1] if anim[0] == 'hit' else None; s.k = k; s.phase = walk
        s.bob = -.05 + .025 * abs(cos(walk)) if walk is not None else -.075 if k in (1, 2) else -.03 if k is not None else 0; lean = 5 if walk is not None else {None: 0, 0: -6, 1: 14, 2: 12, 3: 5}[k]
        if mounted: lean *= .7
        turn = {None: 0, 0: -22, 1: 18, 2: 22, 3: 8}[k] if hold in ('sword', 'katana', 'mace') else (0 if k is None or hold in ('pike', 'spear') else -20 if hold in ('bow',) else 0)
        s.body = T(0, 0, .925 + s.bob) @ R('Y', lean) @ R('Z', turn); s.turn = turn
        feet = []
        for side in (-1, 1):   # -1 = derecha
            if walk is not None: q = walk + (pi if side > 0 else 0); f = (.30 * sin(q), side * .1, .085 + .13 * max(0, cos(q)), -28 * max(0, cos(q)) + 12 * sin(q))
            elif k is not None: f = (.30 if side > 0 else -.30, side * .13, .085, 0)
            else: f = (.07 if side > 0 else -.05, side * .13, .085, 0)
            feet.append(f)
        s.feet = feet; s.hips = [s.body @ V((0, side * .095, -.02)) for side in (-1, 1)]; s.knees = [ik(h, (f[0], f[1], f[2] + .02), .405, .41, (1, .16 * sd, .1)) for h, f, sd in zip(s.hips, feet, (-1, 1))]
        if mounted: s.hips = [V((0, sd * .1, .9)) for sd in (-1, 1)]; s.feet = [(.12, sd * .33, .32, 0) for sd in (-1, 1)]; s.knees = [V((.30, sd * .31, .74)) for sd in (-1, 1)]
        s.sh = [s.body @ V((0, sd * w, .52)) for sd in (-1, 1)]; s.neck = s.body @ V((.01, 0, .6)); s.head = T(*(s.body @ V((.02, 0, .715)))) @ R('Y', lean * .35 + 3) @ R('Z', turn * .2) @ S(1.1)
        g = GRIPS[hold](k, walk, mounted); s.rh, s.lh = V(g['r']), V(g['l']); s.axis = V(g['axis']).normalized(); s.weapon = frame(g.get('o', s.rh), V(g.get('o', s.rh)) + s.axis, g.get('up', (0, 0, 1)))
        if mounted: pass
        s.rh.z += s.bob; s.lh.z += s.bob; s.weapon.translation.z += s.bob if not (hold == 'pike' and k is None) else 0
        s.elb = [ik(s.sh[0], s.rh, .30, .28, (-.6, -.7, -.5)), ik(s.sh[1], s.lh, .30, .28, (-.5, .7, -.6))]; s.raw = g

def _pike(k, w, m):
    if k is None: x = .30; return dict(r=(x, -.16, 1.13), l=(.06, .33, .92), axis=(0.02, 0, 1), o=(x, -.16, 1.13))
    d = [-.22, .32, .30, 0][k]; o, ax = V((-.12 + d, -.2, 1.08)), V((1, .12, .16 if k == 0 else .05)).normalized(); return dict(r=o, l=o + ax * .5, axis=ax, o=o)
def _spear(k, w, m):   # lanza corta con escudo
    if k is None: return dict(r=(.16, -.32, 1.12), l=(.27, .22, 1.12), axis=(.03, 0, 1))
    d = [-.35, .28, .22, -.05][k]; return dict(r=(.08 + d, -.30, 1.5), l=(.30, .20, 1.15), axis=(1, .08, -.12))
def _sword(k, w, m):
    if k is None: return dict(r=(.24, -.34, .98), l=(.27, .22, 1.12), axis=(.55, -.12, .85))
    return [dict(r=(-.02, -.34, 1.72), l=(.32, .20, 1.15), axis=(-.55, .1, .8)), dict(r=(.50, -.16, 1.28), l=(.18, .3, 1.1), axis=(.92, .25, .05)), dict(r=(.42, .04, 1.02), l=(.16, .32, 1.1), axis=(.7, .6, -.4)), dict(r=(.32, -.24, 1.0), l=(.24, .25, 1.1), axis=(.7, .1, .5))][k]
def _katana(k, w, m):
    g = lambda r, ax: dict(r=r, axis=ax, l=tuple(V(r) - V(ax).normalized() * .13 + V((0, .03, 0))))
    if k is None: return g((.34, -.05, 1.04), (.62, -.1, .8))
    return [g((.02, -.1, 1.78), (-.5, 0, .75)), g((.52, -.02, 1.22), (1, .05, .02)), g((.44, .04, .96), (.8, .25, -.45)), g((.38, -.02, 1.0), (.8, 0, .4))][k]
def _gun(k, w, m):
    if k is None: return dict(r=(.13, -.17, 1.05), l=(.33, .13, 1.27), axis=(.62, .55, .62), o=(.13, -.17, 1.05))
    z = [1.40, 1.42, 1.44, 1.3][k]; b = [0, -.05, -.02, 0][k]; ax = [(1, 0, 0), (1, 0, .05), (1, 0, .03), (.95, .15, -.1)][k]; return dict(r=(.14 + b, -.13, z), l=(.48 + b, -.03, z + .0), axis=ax)
def _bow(k, w, m):
    if k is None: return dict(r=(.05, -.32, .95), l=(.24, .28, 1.0), axis=(.12, 0, 1), o=(.24, .28, 1.0), draw=0)
    d = [.24, -.02, .02, .3][k]; return dict(r=(d, -.1, 1.45), l=(.58, .06, 1.46), axis=(.06, .06, 1), o=(.58, .06, 1.46), draw=[.3, 1, 0, 0][k])
def _standard(k, w, m):   # estandarte en la izquierda, acero en la derecha
    g = dict(_sword(k, w, m)); g['l'] = (.16, .34, 1.16); return g
def _crew(k, w, m):   # artillero: botafuego
    return dict(r=[(.3, -.3, 1.15), (.42, -.2, 1.05), (.3, -.3, 1.1)][min(k, 2)] if k is not None else (.22, -.3, 1.05), l=(.22, .3, 1.0) if w is None else (.42, .24, 1.05), axis=(.9, .15, .25) if k is not None else (.3, 0, .9))
def _maul(k, w, m):   # maza pesada apoyada fuera del cuerpo
    return dict(r=(.22, -.46, .98), l=(.2, .42, .95), axis=(.22, -.3, .9)) if k is None else dict(_sword(k, w, m), l=(.25, .4, 1.05))
GRIPS = dict(maul=_maul, standard=_standard, crew=_crew, pike=_pike, spear=_spear, sword=_sword, mace=_sword, katana=_katana, gun=_gun, bow=_bow)

SKIN = dict(jp='#c98f68', eu='#d6a07c', ar='#a9714c', mo='#bd8259')
def limb(a, e, b, r, m, puff=0):
    """Brazo o pierna: hombro, codo, muñeca con músculo."""
    a, e, b = V(a), V(e), V(b); p = [a, a.lerp(e, .35), a.lerp(e, .8), e, e.lerp(b, .3), e.lerp(b, .75), b]; tube(p, [r * .95, r * (1.08 + puff), r * (.95 + puff), r * .9, r * .95, r * .75, r * .62], m, 12)
def hands(p, m):
    for h, e in ((p.rh, p.elb[0]), (p.lh, p.elb[1])):
        with at(frame(h - (h - e).normalized() * .045, h + (h - e).normalized() * .1)): ball((.05, 0, 0), (.055, .036, .045), m, 10); tube([(.03, .02, .03), (.07, .035, .025), (.095, .01, .0)], .014, m, 6)
def head(p, skin, hair='#1a1310', beard=None, stache=None, mask=False):
    """Cabeza esculpida. beard/stache = color."""
    m = mat(skin, .55, var=.1)
    with at(p.head):
        tube([p_ for p_ in [(-.01, 0, -.16), (0, 0, -.05)]], [.062, .056], m, 10)
        def parts():
            o = [ball((0, 0, .035), (.098, .078, .105), m), ball((.035, 0, -.035), (.068, .056, .07), m), ball((.062, 0, -.075), (.032, .034, .026), m), tube([(.088, 0, .03), (.118, 0, -.018), (.098, 0, -.03)], [.012, .019, .013], m, 8)]
            for s in (-1, 1): o += [ball((.076, s * .034, .034), (.022, .03, .011), m, 8), ball((.068, s * .046, -.012), (.024, .02, .018), m, 8), ball((-.005, s * .08, .0), (.02, .01, .03), m, 8)]
            return o
        sculpt(parts, m, .009, 3)
        dark = mat('#160d0a', .5, var=0)
        for s in (-1, 1):
            ball((.082, s * .033, .013), (.012, .017, .0075), mat('#e8dcc8', .3, var=0), 8); ball((.0905, s * .031, .013), (.006, .0085, .0085), dark, 8); tube([(.094, s * .014, .031), (.092, s * .035, .038), (.078, s * .054, .03)], [.005, .007, .004], mat(hair, .8, var=0), 6)
        tube([(.094, -.022, -.052), (.102, 0, -.05), (.094, .022, -.052)], [.003, .0065, .003], mat('#7a3f33', .6, var=0), 6)
        if stache: [tube([(.108, s * .004, -.038), (.102, s * .026, -.045), (.082, s * .045, -.062)], [.007, .01, .004], mat(stache, .9), 6) for s in (-1, 1)]
        if beard:
            b = mat(beard, .95, pat='wood', c2='#000000', size=.06, bump=1); sculpt(lambda: [ball((.05, 0, -.085), (.05, .055, .05), b), ball((.058, 0, -.13), (.032, .036, .055), b), *[ball((.02, s * .06, -.05), (.035, .02, .05), b) for s in (-1, 1)]], b, .012, 2)

def legs(p, m, r=.075, puff=.1, shin=None, shoe=None, bag=0, boot=0):
    """bag: pantalón abombado que cierra bajo la rodilla; shin: material de la espinilla; boot: caña alta."""
    for i, sd in enumerate((-1, 1)):
        f = p.feet[i]; an = V((f[0], f[1], f[2] + .02)); k, h = p.knees[i], p.hips[i]; lo = k.lerp(an, .3 if bag else .18)
        if bag: tube([h, h.lerp(k, .4), h.lerp(k, .8), k.lerp(an, .08), k.lerp(an, .24), k.lerp(an, .36)], [r * 1.05, r * (1.12 + bag * .5), r * (1.1 + bag), r * (1.05 + bag), r * (.8 + bag * .6), .056], m, 28, fold=(6, .05))
        else: tube([h, h.lerp(k, .4), h.lerp(k, .85), k.lerp(an, .1), k.lerp(an, .3)], [r * 1.05, r * (1.1 + puff), r * .98, r * .86, r * .84], m, 14)
        tube([k.lerp(an, .1), k.lerp(an, .35), k.lerp(an, .7), an], [.062, .066 + boot * .008, .05 + boot * .01, .045 + boot * .012], shin or m, 14)
        with at(T(f[0], f[1], f[2]) @ R('Z', sd * 9) @ R('Y', f[3])): s = shoe or shin or m; loft([(.045, 0, -.085, .112, .04), (.042, 0, -.055, .108, .043), (.018, 0, -.015, .074, .042), (-.005, 0, .05, .048, .044)], s, 14)
def push(p, ang, drop):
    """Cuánto empuja la pierna a un faldón en ese ángulo (grados) a esa caída."""
    i = 1 if sin(math.radians(ang)) > 0 else 0; d = (p.body.to_3x3().inverted() @ (p.knees[i] - p.hips[i])) if not p.mounted else p.knees[i] - p.hips[i]; dx = d.x * min(1.6, drop / .42); c = cos(math.radians(ang)); return max(0, dx * c) * 1.02 + (max(0, -d.z * 0) if p.mounted else 0)
def skirt(p, m, long=.35, r0=(.14, .175), r1=(.24, .27), folds=9, amp=.06, trim=None, z=.05, gap=0, rows=5, thick=.006):
    """Faldón con pliegues que sigue a las piernas. gap: abertura delantera en grados."""
    n = folds * 6; out = []; w = p.phase or 0
    for i in range(rows + 1):
        t = i / rows; ring = []
        for j in range(n + 1):
            a = gap / 2 + (360 - gap) * j / n; q = math.radians(a); k = 1 + amp * t * (sin(q * folds) + .5 * sin(q * (folds * 2 + 1) + 1) + .4 * sin(w + q)); rx = lerp(r0[0], r1[0], t ** .8) * k + push(p, a, long * t); ry = lerp(r0[1], r1[1], t ** .8) * k; ring.append((rx * cos(q), ry * sin(q), z - long * t))
        out.append(ring)
    with at(p.body):
        rings(out, m, (False, False), 1, thick, wrap=False)
        if trim: rings([[(x * 1.012, y * 1.012, z_ + .035) for x, y, z_ in out[-1]], [(x * 1.02, y * 1.02, z_ - .004) for x, y, z_ in out[-1]]], trim, (False, False), 1, .01, wrap=False)
def cape(p, m, long=1.05, w=.27, flare=.2, trim=None):
    q = p.phase or 0; k = .16 if p.phase is not None else .06
    def f(u, v): t = 1 - v; a = (u - .5) * 2; return (-.13 - .05 * (1 - a * a) - k * t * t - .03 * sin(u * 14 + q) * t, a * (w + flare * t), .55 - long * t + .03 * a * a)
    with at(p.body): sheet(f, m, 16, 10, .008); trim and tube([f(i / 16, 0) for i in range(17)], .014, trim, 6)
def arms(p, sleeve, r=.06, puff=.15, cuff=None, glove=None, skin='eu', forearm=None):
    for i in (0, 1):
        a, e, h = V(p.sh[i]), p.elb[i], [p.rh, p.lh][i]; tube([a, a.lerp(e, .35), a.lerp(e, .8), e, e.lerp(h, .3), e.lerp(h, .8)], [r * .95, r * (1.1 + puff), r * (1 + puff), r * (.95 + puff * .6), r * (.92 + puff * .5), r * .7], sleeve, 22, fold=(4, .045))
        if forearm: tube([e.lerp(h, .1), e.lerp(h, .4), e.lerp(h, .86)], [.056, .057, .04], forearm, 14)
        if cuff: tube([e.lerp(h, .72), e.lerp(h, .86)], [.05, .052], cuff, 12)
    hands(p, glove or mat(SKIN[skin], .6))
def torso(p, m, sec=None, wide=1, box=0, n=28):
    with at(p.body): loft(sec or [(0, 0, .0, .13, .16 * wide), (0, 0, .1, .125, .155 * wide), (.012, 0, .3, .145, .185 * wide), (.005, 0, .43, .135, .185 * wide), (0, 0, .53, .095, .13 * wide), (0, 0, .58, .06, .065)], m, n, box=box)
def belt(p, m, buckle=None, z=.06, r=(.14, .172)):
    with at(p.body): loft([(0, 0, z - .025, r[0], r[1]), (0, 0, z, r[0] + .006, r[1] + .006), (0, 0, z + .025, r[0], r[1])], m, 24, sub=0); buckle and box((r[0] + .008, 0, z), (.015, .06, .055), buckle)
def shield(p, draw, off=.05):
    """draw() pinta el escudo en el plano YZ mirando a +X, centrado en la mano izquierda."""
    d = V(p.lh); ang = 12 if p.k is None else 25
    with at(T(d.x + off, d.y, d.z) @ R('Z', ang) @ R('Y', -4)): draw()
def round_shield(r, m, rim, boss=None, dome=.07):
    n = 28; prof = [(1, 0), (.86, dome * .3), (.6, dome * .68), (.3, dome * .92), (.02, dome)]; vs = [(z, r * k * cos(2 * pi * j / n), r * k * sin(2 * pi * j / n)) for k, z in prof for j in range(n)]; uv = lambda k, j: (.5 + .5 * k * cos(2 * pi * j / n), .5 + .5 * k * sin(2 * pi * j / n)); fs, us = [], []
    for i in range(len(prof) - 1):
        for j in range(n): q = (j + 1) % n; fs.append((i * n + j, i * n + q, (i + 1) * n + q, (i + 1) * n + j)); us.append((uv(prof[i][0], j), uv(prof[i][0], q), uv(prof[i + 1][0], q), uv(prof[i + 1][0], j)))
    add(vs, fs, m, us, thick=.012); tube([(0, r * cos(2 * pi * j / n), r * sin(2 * pi * j / n)) for j in range(n + 1)], .013, rim, 8, sub=0)
    if boss: ball((dome, 0, 0), (.04, r * .2, r * .2), boss)
def heater(w, h, m, rim):
    def f(u, v): a = (u - .5) * 2; k = 1 if v > .55 else math.sqrt(max(0, 1 - ((.55 - v) / .55) ** 1.7)); return (.05 * (1 - (a * k) ** 2) - .02, a * k * w / 2, (v - .55) * h)
    sheet(f, m, 12, 14, .014); tube([f(0, 1 - i / 16) for i in range(17)] + [f(1, i / 16) for i in range(17)] + [f(1 - i / 8, 1) for i in range(1, 9)], .011, rim, 6, sub=0)
def quiver(p, m, fletch, arrow='#c9b98f'):
    with at(p.body @ T(-.15, -.1, .1) @ R('X', -24) @ R('Y', -12)):
        tube([(0, 0, -.12), (0, 0, .36)], [.05, .062], m, 12, sub=0)
        for i in range(7): x, y = .032 * cos(i * .9), .032 * sin(i * .9); staff((x, y, .3), (x * 1.5, y * 1.5, .56), .006, mat(arrow)); plate([(x * 1.5 - .02, .47), (x * 1.5 + .02, .47), (x * 1.5 + .02, .56), (x * 1.5 - .02, .56)], .004, fletch, 0) if i % 2 else box((x * 1.5, y * 1.5, .515), (.004, .036, .09), fletch, 0)
def bow(p, m, tip, L=.58, arrow=True):
    g = V(p.lh); d = V((1, .06, 0)).normalized(); up = p.axis; dr = p.raw['draw']; b = lerp(.0, .1, dr); T_ = [g + up * s * L * (.92 if dr > .5 else 1) - d * (.13 + b) for s in (1, -1)]
    for s, t in zip((1, -1), T_): tube([g, g + up * s * L * .35 + d * .03, g + up * s * L * .72 - d * (.05 + b * .5), t - d * .0, t + up * s * .09 + d * .06], [.018, .017, .015, .011, .008], m, 8); ball(t + up * s * .09 + d * .06, .014, tip, 8)
    tube([g - up * .05, g + up * .05], .022, tip, 8, sub=0); mid = V(p.rh) if dr > .5 else (T_[0] + T_[1]) / 2; st = mat('#d8cdb0'); staff(T_[0], mid, .004, st); staff(T_[1], mid, .004, st)
    if dr and arrow:
        a = V(p.rh) if dr > .5 else mid; e = g + d * .16; staff(a, e, .007, mat('#c9a468')); tube([e, e + (e - a).normalized() * .07], [.016, .001], mat('#c8ced4', .3, .8), 6, sub=0)

def lathe(prof, m, n=24): return tube([(x, 0, 0) for x, r in prof], [r for x, r in prof], m, n, sub=0)
def wheel(r, turn, wood, iron, spokes=8, w=.05):
    """Rueda en el plano XZ, centrada en el origen."""
    n = 28
    with at(R('Y', math.degrees(turn))):
        out = [[((r - d) * cos(2 * pi * j / n), y, (r - d) * sin(2 * pi * j / n)) for j in range(n + 1)] for d, y in ((0, -w / 2), (0, w / 2), (.055, w / 2), (.055, -w / 2), (0, -w / 2))]; rings(out, wood, (False, False), 0, wrap=False); rings([[((r + .008) * cos(2 * pi * j / n), y, (r + .008) * sin(2 * pi * j / n)) for j in range(n + 1)] for y in (-w * .42, w * .42)], iron, (False, False), 0, .012, wrap=False)
        for i in range(spokes): a = 2 * pi * i / spokes; staff((0, 0, 0), ((r - .04) * cos(a), 0, (r - .04) * sin(a)), .019, wood)
        tube([(0, -w * 1.1, 0), (0, 0, 0), (0, w * 1.1, 0)], [.05, .062, .05], wood, 12, sub=0); tube([(0, -w * 1.25, 0), (0, w * 1.25, 0)], .024, iron, 10, sub=0)

def beast(p, coat, hair, sock=None, hoof='#2a211d', camel=False, legs_m=None):
    """Caballo (o camello) mirando a +X; devuelve la altura de la silla. La marcha sale de la pose."""
    m, h, w = mat(coat, .55, var=.18), mat(hair, .85, pat='wood', c2='#000000', size=.12, bump=.8), p.phase; up = .28 if camel else 0; nod = .03 * sin(w or 0)
    def parts():
        o = [ball((-.02, 0, 1.12 + up), (.66, .265, .30), m, 20), ball((.46, 0, 1.13 + up), (.27, .23, .31), m), ball((-.5, 0, 1.18 + up), (.31, .26, .30), m), ball((-.45, 0, 1.0 + up), (.26, .24, .3), m)]
        if camel: o += [ball((-.12, 0, 1.5 + up), (.3, .17, .28), m), tube([(.6, 0, 1.15 + up), (.86, 0, 1.12 + up), (1.05, 0, 1.4 + up), (1.08, 0, 1.78 + up + nod)], [.19, .14, .1, .08], m, 14), tube([(1.04, 0, 1.86 + up + nod), (1.2, 0, 1.84 + up + nod), (1.42, 0, 1.74 + up + nod)], [.085, .085, .055], m, 12), ball((1.42, 0, 1.72 + up + nod), (.06, .05, .05), m, 10)] + [tube([(1.03, s * .05, 1.9 + up + nod), (1.0, s * .09, 2.0 + up + nod)], [.03, .012], m, 6) for s in (-1, 1)]
        else: o += [tube([(.42, 0, 1.22), (.66, 0, 1.5), (.86, 0, 1.78 + nod), (.93, 0, 1.92 + nod)], [.26, .17, .115, .085], m, 16), tube([(.9, 0, 1.92 + nod), (1.05, 0, 1.8 + nod), (1.2, 0, 1.62 + nod), (1.3, 0, 1.5 + nod)], [.085, .1, .068, .058], m, 14), ball((.99, 0, 1.76 + nod), (.1, .065, .1), m), ball((1.31, 0, 1.49 + nod), (.055, .052, .06), m, 10)] + [tube([(.9, s * .045, 1.98 + nod), (.9, s * .062, 2.1 + nod)], [.03, .006], m, 6) for s in (-1, 1)]
        return o
    sculpt(parts, m, .024, 5); dark = mat('#0d0a0a', .2, var=0)
    e = (1.18, .075, 1.88 + up + nod) if camel else (1.07, .078, 1.84 + nod); q = (1.46, .03, 1.74 + up + nod) if camel else (1.345, .032, 1.5 + nod)
    for s in (-1, 1): ball((e[0], s * e[1], e[2]), (.022, .014, .018), dark, 8); ball((q[0], s * q[1], q[2]), (.012, .01, .016), dark, 8)
    for i, (x, sy, ph) in enumerate(((.46, -1, 0), (.46, 1, pi * .9), (-.5, -1, pi * 1.1), (-.5, 1, pi * .15))):
        if w is not None: sw, li = .34 * sin(w + ph), max(0, cos(w + ph))
        elif p.k == 0: sw, li = (.35, 1) if x > 0 else (-.12, 0)
        elif p.k is not None: sw, li = (.22 * (1 if sy > 0 else .4), .15) if x > 0 else (-.25, 0)
        else: sw, li = (.03 if sy > 0 else -.04), 0
        lm = legs_m or m
        L = 1.0 + up; kz = -.46 * L; M = T(x, sy * .14, 1.05 + up) @ R('Y', -math.degrees(sw)); l = .40 * L + up * .1; d = 0 if x > 0 else .05
        top = [(-.02, 0, .1), (0, 0, -.1), (.012, 0, -.29), (.015, 0, kz)] if x > 0 else [(.02, 0, .12), (.07, 0, -.12), (0, 0, -.31), (-.1, 0, kz)]
        K = M @ T(*top[-1]) @ R('Y', (62 if x > 0 else 48) * li); low = [(d * .3, 0, -.09), (d * .6, 0, -l * .58), (d, 0, -l + .07), (d + .03, 0, -l)]
        tube([M @ V(q) for q in top] + [K @ V(q) for q in low], ([.14, .115, .074, .064] if x > 0 else [.18, .155, .088, .07]) + [.052, .042, .052, .047], lm, 16)
        with at(K):
            if sock: tube([(d * .75, 0, -l * .7), (d, 0, -l + .07), (d + .03, 0, -l + .005)], [.046, .056, .051], mat(sock, .7), 14)
            loft([(d + .055, 0, -l - .095, .07, .06), (d + .04, 0, -l - .02, .055, .05), (d + .03, 0, -l + .01, .048, .046)], mat(hoof, .4), 14)
    t = .1 * sin((w or 0) + 1)
    if camel: tube([(-.8, 0, 1.25 + up), (-.88, 0, 1.0 + up), (-.86 - t, 0, .8 + up)], [.03, .02, .045], h, 8); [ball((-.1 + .1 * i, 0, 1.76 + up), (.09, .07, .06), h, 8) for i in range(-1, 2)]
    else:
        for k in range(5): a = (k - 2) * .03; tube([(-.76, a * .4, 1.33), (-.92 - .02 * k, a, 1.22), (-.98 - t - .02 * k, a * 1.6, .9), (-.93 - t * 2, a * 1.8, .52 + .05 * abs(k - 2))], [.035, .055, .05, .008], h, 8)
        for k in range(12): u = k / 11; c = V((.36, 0, 1.52)).lerp(V((.86, 0, 2.0 + nod)), u); c.z += .035 * sin(u * pi); sd = -1 if k % 3 else 1; tube([c, c + V((-.05, sd * .1, -.02)), c + V((-.07 - t * .3, sd * .15, -.17 - .04 * (k % 2)))], [.04, .04, .008], h, 7)
        for s in (-1, 0, 1): tube([(.9, s * .02, 2.02 + nod), (1.0, s * .035, 1.97 + nod), (1.07, s * .03, 1.86 + nod)], [.028, .026, .006], h, 6)
    return 1.42 + up + (.35 if camel else 0)
def bridle(p, m, gem=None):
    nod = .03 * sin(p.phase or 0)
    for c, n, r in (((1.235, 0, 1.575 + nod), (.6, 0, -.8), .072), ((1.0, 0, 1.86 + nod), (.5, 0, -.5), .108)):
        n = V(n).normalized(); a = V((0, 1, 0)); b = n.cross(a); tube([V(c) + a * cos(i * pi / 10) * r + b * sin(i * pi / 10) * r * 1.12 for i in range(21)], .011, m, 6, sub=0)
    for s in (-1, 1): tube([(1.24, s * .07, 1.56 + nod), (.85, s * .15, 1.52), (.42, s * .06, 1.68)], .009, m, 6); tube([(1.0, s * .1, 1.84 + nod), (1.24, s * .072, 1.58 + nod)], .01, m, 6)
    if gem: ball((1.09, 0, 1.87 + nod), .022, gem, 8)
def saddle(p, cloth, leather, long=.5, trim=None):
    def f(u, v): a = (u - .5) * 2; s = abs(a); return (-.32 + v * .68, (.285 * min(1, s * 2.6) + .02 * s) * (1 if a > 0 else -1), 1.445 - (max(0, s - .25) / .75) * long - .04 * min(1, s * 4) + .015 * sin(v * 9) * s)
    sheet(f, cloth, 18, 6, .012); trim and [tube([f(i / 18, v) for i in range(19)], .013, trim, 6) for v in (0, 1)]; trim and [tube([f(u, i / 6) for i in range(7)], .013, trim, 6) for u in (0, 1)]
    ball((-.02, 0, 1.45), (.26, .17, .06), leather); ball((.2, 0, 1.51), (.05, .1, .09), leather, 10); ball((-.27, 0, 1.52), (.05, .17, .11), leather, 10)
    for s in (-1, 1): tube([(.05, s * .24, 1.38), (.12, s * .33, .9)], .01, leather, 6)
def rider(p, z=1.42): return at(T(-.05, 0, z - .9))
def muzzle(L, z=.016, s=1):
    for i, (d, r) in enumerate(((.06, .035), (.13, .055), (.22, .04), (.31, .02))): ball((L + d * s, 0, z), (r * 1.5 * s, r * s, r * s), mat(['#fff2c0', '#ffd35a', '#ffa02c', '#ff7a1c'][i], .5, glow=[9, 7, 5, 3][i], var=0), 10)

def flag(name, w, h, wave=.05, top=0, lag=0):
    """Tela colgada: borde en x=0, cuelga hacia -X, desde z=top hacia abajo."""
    m = mat('#ffffff', .85, image=name, var=.08); return sheet(lambda u, v: (-w * (1 - u), wave * sin((1 - u) * 4.2 + v * 2.4 + lag) * (1 - u) ** .7, top - h * (1 - v)), m, 10, 14, .004)
def standard(p, name, w, h, top=2.95, tip=None, pole='#6b4a2a', bar=False):
    x, y = p.lh.x, p.lh.y
    with at(T(x, y, 0)): staff((0, 0, .04), (0, 0, top + .12), .016, mat(pole, .7)); bar and staff((.03, 0, top), (-w, 0, top), .01, mat(pole, .7)); flag(name, w, h, .06, top, p.phase or 0); tip and tip(top + .12)
def staff(a, b, r, m): return tube([a, V(a).lerp(V(b), .5), b], r, m, 8, sub=0)

# ---------- Armas comunes ----------
def spear(L0, L1, m, tip, r=.014, blade=.24, wide=.02):
    """Asta de -L0 a L1 sobre el eje X."""
    staff((-L0, 0, 0), (L1, 0, 0), r, m); tube([(L1 - .02, 0, 0), (L1 + .06, 0, 0), (L1 + blade * .45, 0, 0), (L1 + blade, 0, 0)], [r * 1.35, r * 1.3, wide, .002], tip, 8, sub=0, flat=.35)
def blade(L, m, curve=0, w=.022, grip=None, guard=None, hg=.12):
    tube([(-hg, 0, -curve * .02), (0, 0, 0), (.05, 0, 0)], [.014, .0145, .0145], grip, 8, sub=0)
    if guard: guard()
    n = 8; tube([(.05 + (L - .05) * t, 0, curve * t * t * L) for t in (i / n for i in range(n + 1))], [w * (1 - .15 * i / n) if i < n else .003 for i in range(n + 1)], m, 8, sub=0, flat=.28)
