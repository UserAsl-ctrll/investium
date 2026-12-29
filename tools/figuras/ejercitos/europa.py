from kit import *
BLUE, GOLD, CREAM, REDC = '#27457f', '#d9a531', '#e6dcc0', '#a5231f'
steel = lambda: mat('#c9d1d8', .22, .92, var=.12); iron = lambda: mat('#4a4c54', .4, .8); gold = lambda: mat(GOLD, .3, .85); cloth = lambda c, **k: mat(c, .9, **k)
leather = lambda c='#5a3520': mat(c, .55); wood = lambda c='#6d4526': mat(c, .6, pat='wood', c2='#2e1a0c', size=.22, bump=.3); mail = lambda: mat('#a3a9b2', .4, .75, 'mail', '#1c1d24', .045, 1); quilt = lambda c: mat(c, .9, 0, 'quilt', '#3a2a22', .13, 1)
def lys(d, x, y, r, c):  # flor de lis sencilla
    d.polygon([(x, y - r), (x + r * .3, y - r * .2), (x, y + r * .55), (x - r * .3, y - r * .2)], fill=c); d.rectangle([x - r * .55, y + r * .25, x + r * .55, y + r * .42], fill=c)
    for s in (-1, 1): d.polygon([(x + s * r * .12, y + r * .25), (x + s * r * .35, y - r * .45), (x + s * r * .8, y - r * .4), (x + s * r * .75, y), (x + s * r * .5, y - r * .1), (x + s * r * .3, y + r * .3)], fill=c)
    d.polygon([(x - r * .25, y + r * .42), (x + r * .25, y + r * .42), (x + r * .3, y + r), (x, y + r * .7), (x - r * .3, y + r)], fill=c)
def quarters(d, W, H, k=.17):
    d.rectangle([0, 0, W, H], fill=BLUE); d.rectangle([W / 2, 0, W, H / 2], fill=CREAM); d.rectangle([0, H / 2, W / 2, H], fill=CREAM)
    for i, (x, y) in enumerate(((.25, .25), (.75, .25), (.25, .72), (.75, .72))): lys(d, W * x, H * y, min(W, H) * k, GOLD if i in (0, 3) else BLUE)
P_ARMS = lambda: picture('eu_arms', 160, 180, quarters)
P_TAB = lambda: picture('eu_tab', 200, 240, lambda d, W, H: (d.rectangle([0, 0, W, H], fill=BLUE), d.rectangle([W * .5, 0, W, H], fill=CREAM), lys(d, W * .5, H * .42, W * .17, GOLD)))
P_BAN = lambda: picture('eu_ban', 260, 200, lambda d, W, H: (quarters(d, W, H, .2), d.rectangle([0, 0, W * .03, H], fill=GOLD)))
def tabard(p, m, long=.42):  # sobreveste: delante y detrás, sigue a las piernas
    with at(p.body):
        def f(sg):
            def g(u, v):
                a = (u - .5) * 2; z = .52 - (1 - v) * (.52 + long); low = max(0, .05 - z); w = .165 + .16 * low; top = max(0, z - .35); bx = .185 + .02 * sin(a * 7) * low * 2 - top * .32 + (push(p, a * 60, low) + .05 * low if sg > 0 else .2 * low); x = sg * (bx * (1 - .33 * a * a)) + (.01 if sg > 0 else 0); return (x, a * w, z)
            return g
        for sg in (1, -1): sheet(f(sg), m, 14, 16, .008)
def kettle():
    m = steel(); loft([(0, 0, .035, .215, .2), (0, 0, .05, .2, .185), (0, 0, .07, .135, .125), (0, 0, .11, .13, .12), (0, 0, .16, .095, .085), (0, 0, .185, .02, .02)], m, 28); tube([(.213 * cos(i * pi / 14), .198 * sin(i * pi / 14), .036) for i in range(29)], .008, m, 6, sub=0); tube([(.137, 0, .07), (.128, 0, .12), (.07, 0, .178), (0, 0, .192), (-.07, 0, .178), (-.128, 0, .12), (-.137, 0, .07)], .011, m, 6)
    for i in range(12): a = i * pi / 6; ball((.136 * cos(a), .126 * sin(a), .078), .008, gold(), 6)
def coif(p, m=None):
    with at(p.head): m = m or mail(); rings([[(.0 + rx * cos(math.radians(a)) , ry * sin(math.radians(a)), z) for a in range(48, 313, 12)] for z, rx, ry in ((.09, .105, .092), (0, .115, .098), (-.08, .11, .1), (-.15, .15, .17), (-.2, .19, .235))], m, (False, False), 1, .01, wrap=False); rings([[(.01 + rx * cos(math.radians(a)), ry * sin(math.radians(a)), z) for a in range(-60, 61, 12)] for z, rx, ry in ((-.095, .1, .085), (-.13, .115, .12), (-.2, .185, .22))], m, (False, False), 1, .01, wrap=False)
def pauldrons(p, m, big=1, rows=3):
    for i, s in enumerate((-1, 1)):
        q = p.sh[i]; d = (p.elb[i] - q).normalized()
        with at(frame(q - d * .02, q + d, (0, s, .3))):
            for k in range(rows): x = .03 + k * .055; ball((x - .01 * k, 0, .012 - k * .006), (.075 * big, (.088 - k * .009) * big, (.082 - k * .011) * big), m, 14)
def limbplate(p, m, legs_=True):
    for i in (0, 1):
        e, h = p.elb[i], [p.rh, p.lh][i]; ball(e, .062, m, 12); tube([e.lerp(h, .14), e.lerp(h, .4), e.lerp(h, .72), e.lerp(h, .86)], [.052, .058, .042, .058], m, 14); s = V(p.sh[i]); tube([s.lerp(e, .35), s.lerp(e, .85)], [.07, .06], m, 14)
        if legs_:
            k, hip, f = p.knees[i], p.hips[i], p.feet[i]; an = V((f[0], f[1], f[2] + .03)); tube([hip.lerp(k, .25), hip.lerp(k, .85)], [.093, .075], m, 14); ball(k + V((.012, 0, 0)), (.068, .07, .075), m, 12); tube([k.lerp(an, .16), k.lerp(an, .42), k.lerp(an, .95)], [.064, .072, .05], m, 14)
def cuirass(p, m, rim):
    with at(p.body):
        loft([(0, 0, .03, .135, .165), (.01, 0, .12, .14, .165), (.025, 0, .28, .17, .195), (.012, 0, .42, .15, .19), (0, 0, .52, .1, .14)], m, 28); tube([(.158, 0, .06), (.2, 0, .27), (.165, 0, .42)], .01, m, 6)
        for a in range(3): z = .02 - a * .06; loft([(0, 0, z - .06, .165 + a * .022, .195 + a * .022), (0, 0, z + .01, .148 + a * .02, .178 + a * .02)], m, 28, caps=(False, False), thick=.008)
        tube([(.1 * cos(i * pi / 10) + .01, .14 * sin(i * pi / 10), .525) for i in range(21)], .014, rim, 6)
def visor():  # yelmo cerrado con pico
    m = steel(); loft([(-.01, 0, -.14, .1, .1), (0, 0, -.06, .118, .102), (0, 0, .05, .125, .108), (-.015, 0, .14, .09, .08), (-.03, 0, .2, .015, .015)], m, 26); ball((.02, 0, -.2), (.13, .14, .06), mail(), 14)
    sculpt(lambda: [tube([(.05, 0, -.01), (.13, 0, -.02), (.215, 0, -.045)], [.1, .075, .012], m, 16)], m, .01, 2); dark = mat('#07070a', .8)
    for s in (-1, 1):
        tube([(.142, s * .014, .035), (.125, s * .055, .04), (.085, s * .092, .04)], .0085, dark, 6); ball((0, s * .108, .02), (.022, .012, .022), gold(), 10); [ball((.16 - i * .022, s * (.045 + i * .013), -.04 - (i % 2) * .018), .006, dark, 6) for i in range(4)]
def plume(c, x=-.03, z=.19, L=.42):
    m = mat(c, .9, pat='wood', c2='#2a0806', size=.08, bump=1)
    for k in range(5): a = (k - 2) * .022; tube([(x, 0, z), (x - .02, a, z + .12), (x - .13, a * 2, z + .15 - abs(k - 2) * .01), (x - .24, a * 2.6, z + .02), (x - .27 - .02 * k, a * 3, z + .1 - L)], [.012, .042, .05, .042, .006], m, 8)
def halberd(p):
    with at(p.weapon):
        st = steel(); staff((-1.1, 0, 0), (1.12, 0, 0), .0165, wood()); [box((.98, s * .017, 0), (.4, .005, .018), iron(), 0) for s in (-1, 1)]
        with at(T(1.12, 0, 0) @ R('Y', 90)):
            plate([(-.02, -.12), (-.09, -.15), (-.25, -.2), (-.235, 0), (-.27, .17), (-.1, .1), (-.02, .11)], .014, st, .004); plate([(.02, -.05), (.1, -.03), (.2, -.07), (.1, .06), (.02, .07)], .014, st, .004)
        tube([(1.05, 0, 0), (1.2, 0, 0), (1.3, 0, 0), (1.58, 0, 0)], [.024, .022, .024, .002], st, 8, sub=0, flat=.6)
def sword(p, L=.85, w=.026, c='#3a1d16'):
    def gd(): tube([(.02, 0, -.12), (.01, 0, 0), (.02, 0, .12)], [.012, .011, .012], gold(), 8); ball((-.13, 0, 0), .024, gold(), 10)
    with at(p.weapon): blade(L, steel(), 0, w, leather(c), gd)
def base(p, coat, hose='#7c2622', boots='#3d2517', long=.4):
    legs(p, cloth(hose), .078, .08, shin=leather(boots), shoe=leather(boots), boot=1); skirt(p, quilt(coat), long, folds=7, amp=.05); torso(p, quilt(coat))
def alabardero(p):
    base(p, CREAM); arms(p, quilt(CREAM), .066, .1, cuff=leather(), glove=leather('#6b4226')); tabard(p, mat('#ffffff', .88, image=P_TAB())); belt(p, leather(), gold(), z=.05, r=(.2, .19)); coif(p); head(p, SKIN['eu'], '#6a4322', stache='#6a4322'); pauldrons(p, steel(), .95, 2)
    with at(p.head): kettle()
    with at(p.body @ T(.02, .21, .0) @ R('Y', 62)): blade(.42, leather('#2b1a12'), 0, .024, leather(), lambda: box((0, 0, 0), (.02, .03, .12), iron()))
    halberd(p)
def abanderado(p):
    base(p, '#8f2a24', '#2b2f45'); arms(p, mail(), .062, .05, glove=leather('#6b4226')); tabard(p, mat('#ffffff', .88, image=P_TAB())); belt(p, leather(), gold(), z=.05, r=(.2, .19)); coif(p); head(p, SKIN['eu'], '#3a2417', beard='#3a2417'); pauldrons(p, steel(), 1.05, 3)
    with at(p.head): kettle(); plume(REDC, 0, .18, .3)
    cape(p, cloth(REDC), .95); sword(p); standard(p, P_BAN(), .95, .72, 2.85, lambda z: tube([(0, 0, z), (0, 0, z + .05), (0, 0, z + .12), (0, 0, z + .26)], [.015, .02, .035, .002], steel(), 8, sub=0, flat=.4))
def caballero(p, arms_=True):
    st = steel(); legs(p, iron(), .075, .05, shin=st, shoe=st); limbplate(p, st); arms(p, mail(), .055, .05, glove=st); cuirass(p, st, gold()); skirt(p, mail(), .3, (.15, .18), (.21, .235), folds=5, amp=.03, z=.0)
    with at(p.body): sheet(lambda u, v: (.0 + (.19 - (.12 if v > .6 else 0) * (v - .6) * 1.5) * cos((u - .5) * 1.7) + .012, .2 * sin((u - .5) * 1.9), .06 + v * .4), mat('#ffffff', .85, image=picture('eu_front', 200, 200, lambda d, W, H: (d.rectangle([0, 0, W, H], fill=BLUE), lys(d, W * .5, H * .46, W * .3, GOLD)))), 12, 8, .006)
    belt(p, leather(), gold(), z=.03, r=(.165, .19)); pauldrons(p, st, 1.2, 3)
    with at(p.head): visor(); plume(REDC)
    if arms_: sword(p, .95, .028); shield(p, lambda: heater(.5, .66, mat('#ffffff', .5, image=P_ARMS()), st), .07)
def crossbow(p):
    with at(p.weapon):
        w, st = wood('#7a4a26'), steel(); tube([(-.3, 0, -.05), (-.1, 0, -.012), (.2, 0, 0), (.62, 0, 0)], [.034, .028, .025, .022], w, 10); cock = p.k in (None, 0); tip = (.47, .36) if cock else (.52, .4)
        tube([(tip[0] - .02, -tip[1], .015), (.58, -.2, .015), (.61, 0, .015), (.58, .2, .015), (tip[0] - .02, tip[1], .015)], [.01, .018, .024, .018, .01], iron(), 8, flat=.7); n = (.18 if cock else .45, 0, .028); [staff((tip[0] - .02, s * tip[1], .02), n, .005, mat('#d8cdb0')) for s in (-1, 1)]; tube([(.62, 0, -.05), (.7, 0, -.02), (.7, 0, .03), (.62, 0, .05)], .008, st, 6)
        if cock: staff((.18, 0, .032), (.6, 0, .032), .008, mat('#c9a468')); tube([(.6, 0, .032), (.67, 0, .032)], [.014, .001], st, 6, sub=0)
def ballestero(p):
    base(p, '#46618f', '#5b4a35', long=.34); arms(p, quilt('#46618f'), .068, .12, cuff=leather(), glove=leather('#6b4226')); belt(p, leather(), gold()); head(p, SKIN['eu'], '#8a5a2c')
    with at(p.body): loft([(0, 0, .1, .15, .178), (.012, 0, .28, .165, .195), (0, 0, .46, .13, .165)], mat('#7c2622', .75, 0, 'scale', '#d9a531', .09, .4), 26)
    with at(p.head): coif(p) if False else None; loft([(-.01, 0, .02, .118, .104), (-.01, 0, .08, .12, .108), (-.015, 0, .15, .085, .078), (-.02, 0, .185, .015, .015)], steel(), 24); sheet(lambda u, v: (-.11 - (1 - v) * .1 + .06 * abs(u - .5) * 2, (u - .5) * (.2 + .06 * (1 - v)), .03 - (1 - v) * .1), steel(), 8, 4, .007); tube([(.112, -.06, .025), (.13, 0, .03), (.112, .06, .025)], .009, steel(), 6)
    with at(p.body @ T(-.23, 0, .16) @ R('Y', 6)):   # pavés a la espalda
        sheet(lambda u, v: (-.05 - .06 * (1 - (2 * u - 1) ** 2) , (u - .5) * -.56, (v - .5) * 1.0), mat('#ffffff', .6, image=P_ARMS()), 12, 12, .02); tube([(-.12, 0, -.5), (-.125, 0, .5)], .025, mat(GOLD, .5, .3), 8)
    with at(p.body @ T(.0, -.2, -.05) @ R('X', 8)): box((0, 0, 0), (.13, .08, .24), leather(), .02); [staff((.045 - i * .02, 0, .1), (.045 - i * .02, 0, .19), .007, mat('#c9a468')) for i in range(5)]
    crossbow(p)
def bombarda(p):
    w, ir = wood(), iron(); turn = (p.phase or 0) * .5; back = -.16 if p.k == 1 else -.08 if p.k == 2 else 0
    with at(T(.25, 0, 0)):
        for s in (-1, 1):
            for x, r in ((.42, .3), (-.42, .3)):
                with at(T(x, s * .38, r)): wheel(r, turn, w, ir, 8, .07)
            box((0, s * .22, .42), (1.5, .13, .17), w, .015); [box((x, s * .29, .42), (.05, .02, .19), ir) for x in (-.6, 0, .6)]
        for x in (-.6, 0, .6): box((x, 0, .36), (.14, .5, .1), w)
        with at(T(back, 0, .74) @ R('Y', -9)):
            lathe([(-.78, .06), (-.74, .13), (-.7, .15), (-.35, .155), (-.32, .22), (.1, .235), (.62, .255), (.66, .29), (.76, .29), (.77, .2), (.72, .19)], ir, 28); lathe([(.6, .19), (.74, .19)], mat('#030303', .95), 24)
            for x in (-.62, -.48, -.25, -.08, .1, .28, .46): r = .17 if x < -.33 else .245 + x * .02; lathe([(x, r - .01), (x + .01, r + .018), (x + .06, r + .018), (x + .07, r - .01)], mat('#7b6a54', .35, .85), 28)
            for i in range(10): a = 2 * pi * i / 10; staff((-.3, .232 * cos(a), .232 * sin(a)), (.6, .258 * cos(a), .258 * sin(a)), .01, ir)
            if p.k == 1: muzzle(.76, 0, 3)
        [ball((-.62 + (i % 2) * .19 + (i // 4) * .1, .62 + (i // 2 % 2) * .17, .1 + (i // 4) * .15), .095, mat('#8b8a86', .9), 12) for i in range(5)] if p.phase is None else None
    for dx, dy, c in ((-.95, -.34, '#46618f'), (-1.0, .4, '#8f2a24')):
        with at(T(dx, dy, 0)):
            base(p, c, '#5b4a35', long=.3); arms(p, cloth(CREAM), .062, .2, glove=mat(SKIN['eu'], .6)); belt(p, leather(), gold()); head(p, SKIN['eu'], '#6a4322', beard='#6a4322' if dy > 0 else None)
            with at(p.body): sheet(lambda u, v: (.03 + .16 * cos((u - .5) * 1.8), .19 * sin((u - .5) * 1.8), -.28 + v * .62), leather('#6b4226'), 10, 8, .008)
            with at(p.head): kettle() if dy < 0 else loft([(0, 0, .02, .115, .1), (-.01, 0, .09, .118, .105), (-.05, .02, .16, .1, .1), (-.09, .04, .17, .03, .03)], cloth('#7c2622'), 20)
            with at(p.weapon): staff((-.3, 0, 0), (.75 if dy < 0 else 1.0, 0, 0), .015, wood()); ball((.77, 0, 0), .028, mat('#ff8a2b', .5, glow=5), 8) if dy < 0 else tube([(.95, 0, 0), (1.15, 0, 0)], .06, mat('#8b7a5a', 1), 12)
def rey(p):
    caparison(p); saddle(p, cloth(BLUE), leather('#5a2018'), .3, gold())
    with rider(p):
        caballero(p, False); cape(p, cloth(REDC), .8, .27, .28, mat('#efe8d8', .95))
        with at(p.body): tube([(.13 * cos(i * pi / 10), .19 * sin(i * pi / 10), .5 + .02 * cos(i)) for i in range(21)], .042, mat('#efe8d8', .95), 10)
        with at(p.head):
            g = gold(); loft([(-.005, 0, .085, .124, .108), (-.005, 0, .13, .128, .112)], g, 24, caps=(False, False), thick=.01)
            for i in range(8): a = i * pi / 4; c = V((-.005 + .13 * cos(a), .114 * sin(a), .13)); tube([c, c + V((.01 * cos(a), .01 * sin(a), .055)), c + V((.014 * cos(a), .014 * sin(a), .09))], [.02, .013, .002], g, 6); ball(c + V((0, 0, -.022)), .013, mat(REDC if i % 2 else BLUE, .15), 8)
        sword(p, 1.0, .03); shield(p, lambda: heater(.46, .6, mat('#ffffff', .5, image=P_ARMS()), gold()), .07)
def caparison(p):
    beast(p, '#d8d3c8', '#8d8478', hoof='#4a4038'); w = p.phase or 0; m = mat('#ffffff', .88, image=picture('eu_cap', 420, 220, lambda d, W, H: [(d.rectangle([W * i / 6, 0, W * (i + 1) / 6, H], fill=BLUE if i % 2 else CREAM), lys(d, W * (i + .5) / 6, H * .42, H * .13, GOLD if i % 2 else BLUE)) for i in range(6)] + [d.rectangle([0, 0, W, H * .05], fill=GOLD), d.rectangle([0, H * .93, W, H], fill=GOLD)]))
    for s in (-1, 1): sheet(lambda u, v: (-.8 + u * 1.52 + .02 * sin(v * 6 + w), s * (.29 * math.sqrt(max(0.02, 1 - ((u - .5) * 1.88) ** 4)) + (1 - v) * .09 + .025 * sin(u * 26 + w) * (1 - v)), .58 + .8 * v + .03 * sin(u * 9) * (1 - v)), m, 26, 10, .008)
    sheet(lambda u, v: (.74 - (2 * u - 1) ** 2 * .1, (u - .5) * .48, .62 + v * .62), mat(BLUE, .88), 10, 8, .008); bridle(p, mat(REDC, .6), gold()); nod = .03 * sin(w)
    tube([(.955, 0, 1.99 + nod), (1.09, 0, 1.87 + nod), (1.24, 0, 1.67 + nod)], [.06, .075, .05], steel(), 12, flat=.9); tube([(1.06, 0, 1.92 + nod), (1.1, 0, 2.02 + nod)], [.02, .002], gold(), 8)
    for k in range(4): c = V((.5, 0, 1.52)).lerp(V((.86, 0, 1.98 + nod)), k / 3.3); ball(c + V((-.0, 0, 0)), (.1, .115 - k * .012, .07), steel(), 12)
SPEC = dict(inf=dict(f=alabardero, hold='pike'), cap=dict(f=abanderado, hold='standard'), guard=dict(f=caballero, hold='sword', w=.215), shot=dict(f=ballestero, hold='gun'), siege=dict(f=bombarda, hold='crew'), hero=dict(f=rey, hold='sword', mounted=True, w=.215))
