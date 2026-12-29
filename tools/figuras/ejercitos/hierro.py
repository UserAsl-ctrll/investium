from kit import *
from europa import leather, wood, cloth
COAT, ORANGE, DARK, BRASS = '#3d403e', '#d9661f', '#1f2124', '#b0792c'
iron = lambda c='#5a5e63': mat(c, .42, .8, var=.35); dark = lambda: mat('#26282c', .5, .6, var=.3); brass = lambda: mat(BRASS, .32, .85); rubber = lambda: mat('#141416', .45); lens = lambda g=6: mat('#ff7a1c', .2, glow=g, var=0); plates = lambda c='#54585e': mat(c, .45, .7, 'planks', '#1b1c1f', .42, .6, var=.35)
def gear(d, x, y, r, c, bg):
    d.polygon([(x + r * (1 if (i // 2) % 2 == 0 else .78) * cos(i * pi / 16), y + r * (1 if (i // 2) % 2 == 0 else .78) * sin(i * pi / 16)) for i in range(32)], fill=c); d.ellipse([x - r * .5, y - r * .5, x + r * .5, y + r * .5], fill=bg); d.polygon([(x + r * .12, y - r * .42), (x - r * .26, y + r * .08), (x - r * .02, y + r * .08), (x - r * .12, y + r * .42), (x + r * .26, y - r * .08), (x + r * .02, y - r * .08)], fill=c)
P_BAN = lambda: picture('hi_ban', 160, 300, lambda d, W, H: (d.rectangle([0, 0, W, H], fill='#c4551a'), d.rectangle([W * .12, 0, W * .2, H], fill=DARK), d.rectangle([W * .8, 0, W * .88, H], fill=DARK), gear(d, W * .5, H * .36, W * .3, DARK, '#c4551a'), [d.polygon([(0, H * (.7 + i * .07)), (W, H * (.62 + i * .07)), (W, H * (.65 + i * .07)), (0, H * (.73 + i * .07))], fill=DARK) for i in range(3)]))
P_MARK = lambda: picture('hi_mark', 160, 160, lambda d, W, H: (d.rectangle([0, 0, W, H], fill='#4a4e53'), gear(d, W / 2, H / 2, W * .34, ORANGE, '#4a4e53')))
P_HAZ = lambda: picture('hi_haz', 200, 60, lambda d, W, H: [d.rectangle([0, 0, W, H], fill='#d98a1f')] + [d.polygon([(W * i / 6, H), (W * (i + .5) / 6, H), (W * (i + 1) / 6, 0), (W * (i + .5) / 6, 0)], fill=DARK) for i in range(-1, 7)])
def gasmask(p, g=6):
    head(p, SKIN['eu']); r = rubber()
    with at(p.head):
        sculpt(lambda: [ball((.035, 0, .01), (.085, .086, .1), r), ball((.07, 0, -.05), (.05, .055, .055), r)], r, .011, 3)
        for s in (-1, 1): at_(T(.108, s * .04, .02) @ R('Z', s * 18) @ R('Y', 90), lambda: (loft([(0, 0, -.01, .034, .034), (0, 0, .012, .033, .033)], brass(), 18, sub=0), loft([(0, 0, .008, .026, .026), (0, 0, .016, .02, .02)], lens(g), 16, sub=0))); at_(T(.1, s * .055, -.075) @ R('Z', s * 48), lambda: (tube([(0, 0, 0), (.035, 0, -.01)], .03, iron(), 14, sub=0), tube([(.035, 0, -.01), (.075, 0, -.02)], .042, dark(), 16, sub=0), tube([(.075, 0, -.02), (.08, 0, -.021)], .034, iron('#8a8d90'), 14, sub=0)))
        for z in (.05, -.03): tube([(.0 + .1 * cos(a), .092 * sin(a), z) for a in (math.radians(70 + i * 12) for i in range(19))], .009, leather('#3a2618'), 6)
def at_(m, f):
    with at(m): f()
def casco(c='#4a4e4c', lamp=False):  # casco de acero con cresta y faldón remachado
    m = iron(c); loft([(-.01, 0, .02, .16, .145), (-.01, 0, .045, .142, .128), (-.01, 0, .1, .136, .122), (-.015, 0, .16, .1, .088), (-.02, 0, .19, .02, .02)], m, 28); tube([(.13, 0, .07), (.12, 0, .14), (.05, 0, .2), (-.05, 0, .205), (-.13, 0, .14), (-.15, 0, .06)], [.012, .018, .022, .022, .018, .012], dark(), 8, flat=.6)
    [ball((-.01 + .142 * cos(i * pi / 7), .129 * sin(i * pi / 7), .058), .008, brass(), 6) for i in range(14)]
    if lamp: tube([(.11, .06, .12), (.17, .065, .115)], [.03, .034], dark(), 12, sub=0); tube([(.168, .065, .115), (.174, .065, .115)], .027, mat('#ffd98a', .3, glow=6, var=0), 12, sub=0)
def coat(p, c=COAT, long=.62, boots='#17181a'):  # gabán cruzado
    m = cloth(c); b = leather(boots); legs(p, cloth('#2b2d2e'), .08, shin=b, shoe=b, bag=.12, boot=1); skirt(p, m, long, (.14, .175), (.235, .265), folds=5, amp=.06, gap=12, trim=cloth('#2a2c2b')); torso(p, m, wide=1.06)
    with at(p.body): [ball((.152 + z * .06, s * .055, z), .012, brass(), 8) for z in (.14, .24, .34) for s in (-1, 1)]; tube([(-.08, -.1, .56), (.04, -.1, .57), (.12, 0, .5), (.04, .1, .57), (-.08, .1, .56), (-.12, 0, .58), (-.08, -.1, .56)], .03, m, 8)
    arms(p, m, .068, .12, cuff=cloth('#2a2c2b'), glove=leather('#1b1a1a'))
def rig(p, haz=True):  # correaje, cinturón con bolsas
    l = leather('#4a2f1c'); belt(p, l, brass(), .05, (.15, .184))
    with at(p.body): tube([(.13, -.15, .08), (.185, -.03, .3), (.1, .14, .52), (-.1, .13, .45), (-.16, 0, .25), (-.12, -.14, .08)], .015, l, 6, flat=1.4); [box((.15, y, .01), (.055, .075, .1), l, .012) for y in (-.12, .115)]
    if haz:   # brazalete de advertencia
        a, e = V(p.sh[0]), p.elb[0]; q = tube([a.lerp(e, .45), a.lerp(e, .75)], .083, mat('#ffffff', .8, image=P_HAZ()), 18, sub=0)
        me = q.data; [setattr(l_, 'uv', (l_.uv[0] / .52, l_.uv[1] / .09)) for l_ in me.uv_layers[0].data]
def tank(p, n=2, hose=True):
    with at(p.body @ T(-.2, 0, .3)):
        for i in range(n): y = (i - (n - 1) / 2) * .15; at_(T(0, y, 0) @ R('Y', 90), lambda: lathe([(-.2, .02), (-.18, .05), (-.15, .07), (.15, .07), (.18, .05), (.2, .03)], iron('#6b4a2c'), 18)); [at_(T(0, y, 0) @ R('Y', 90), lambda: lathe([(x, .07), (x + .005, .077), (x + .03, .077), (x + .035, .07)], brass(), 18)) for x in (-.1, .08)]
        if hose: tube([(0, .05, .2), (.05, .16, .3), (.2, .12, .36), (.27, .06, .33)], .018, rubber(), 8)
def fork(p):  # pica eléctrica
    with at(p.weapon):
        tube([(-1.05, 0, 0), (.9, 0, 0)], .02, dark(), 10, sub=0); [tube([(x, 0, 0), (x + .16, 0, 0)], .026, leather('#3a2618'), 10, sub=0) for x in (-.08, .3)]; tube([(.86, 0, 0), (1.05, 0, 0)], .042, brass(), 12, sub=0)
        for i in range(4): tube([(.9 + i * .045, 0, 0), (.915 + i * .045, 0, 0)], .052, mat('#b5622a', .35, .8), 12, sub=0)
        for s in (-1, 1): tube([(1.04, 0, 0), (1.12, 0, s * .07), (1.4, 0, s * .05)], [.018, .018, .003], iron('#aab0b5'), 8)
        blue = mat('#8fdcff', .3, glow=7, var=0); tube([(1.16, 0, -.06), (1.2, .02, -.02), (1.18, -.02, .02), (1.22, 0, .06)], .007 if p.k != 1 else .014, blue, 6, sub=0); p.k == 1 and ball((1.42, 0, 0), .06, blue, 10)
def asaltante(p):
    coat(p); rig(p); tank(p); gasmask(p); at_(p.head, casco)
    for i, s in enumerate((-1, 1)): at_(frame(p.sh[i], p.elb[i], (0, s, .4)), lambda: ball((.05, 0, .025), (.1, .085, .07), iron(), 14))
    fork(p)
def abanderado(p):
    coat(p, '#7a3417', .66); rig(p, False); tank(p, 1); gasmask(p); at_(p.head, lambda: casco('#5f2c14', True))
    for i, s in enumerate((-1, 1)): at_(frame(p.sh[i], p.elb[i], (0, s, .4)), lambda: ball((.05, 0, .025), (.105, .09, .075), brass(), 14))
    with at(p.weapon): blade(.75, iron('#aab0b5'), 0, .03, leather('#1b1a1a'), lambda: box((.02, 0, 0), (.03, .05, .16), brass())); tube([(.12 + i * .08, 0, .03) for i in range(8)], .008, lens(5), 6, sub=0)
    standard(p, P_BAN(), .52, 1.05, 2.9, lambda z: at_(T(0, 0, z + .08) @ R('X', 90), lambda: loft([(0, 0, -.015, .09, .09), (0, 0, .015, .09, .09)], brass(), 8, sub=0)), '#2a2c30', True)
def coracero(p):
    st, dk, br = plates(), dark(), brass(); legs(p, dk, .1, .1, shin=st, shoe=dk)
    for i in (0, 1): k, f = p.knees[i], p.feet[i]; an = V((f[0], f[1], f[2] + .03)); ball(k + V((.015, 0, 0)), (.09, .09, .1), iron(), 14); tube([k.lerp(an, .15), k.lerp(an, .5), k.lerp(an, 1)], [.085, .1, .085], st, 16); tube([p.hips[i].lerp(k, .2), p.hips[i].lerp(k, .8)], [.12, .1], st, 16); at_(T(f[0] + .04, f[1], f[2] - .03) @ R('Y', f[3]), lambda: box((0, 0, 0), (.27, .14, .1), iron(), .03))
    with at(p.body):
        loft([(0, 0, -.06, .17, .2), (0, 0, .03, .155, .19), (.01, 0, .14, .17, .205), (.02, 0, .33, .205, .265), (.0, 0, .47, .175, .25), (0, 0, .57, .12, .16)], st, 30, box=1.2)
        with at(T(.222, 0, .32) @ R('Y', 84)): loft([(0, 0, -.03, .1, .1), (0, 0, .01, .1, .1)], br, 20, sub=0); loft([(0, 0, .0, .078, .078), (0, 0, .016, .07, .07)], lens(4), 20, sub=0); [box((x, 0, .02), (.014, .16, .012), dk, 0) for x in (-.04, 0, .04)]
        for i in range(16): a = i * pi / 8; ball((.015 + .198 * cos(a), .262 * sin(a), .4), .012, br, 6)
        for i in range(5): a = -72 + i * 36; q = push(p, a, .2); lames(-.03, -.24, (.18, .21), (.24 + q, .27), a - 15, a + 15, 2, st, thick=.014, n=4)
        with at(T(-.33, 0, .3)):   # caldera con chimeneas
            loft([(0, 0, -.26, .1, .16), (0, 0, -.22, .14, .2), (0, 0, .2, .14, .2), (0, 0, .27, .09, .14)], iron('#6b4a2c'), 24); [loft([(0, 0, z, .148, .208), (0, 0, z + .035, .148, .208)], br, 24, sub=0) for z in (-.16, .1)]
            for s in (-1, 1): tube([(0, s * .1, .22), (-.02, s * .11, .6)], .042, dk, 14, sub=0); tube([(-.02, s * .11, .56), (-.02, s * .11, .64)], .055, br, 14, sub=0); smoke = mat('#8d8a88', 1, var=.1); [ball((-.06 - .07 * i, s * .11 + .02 * i, .7 + .1 * i), .045 + .02 * i, smoke, 18) for i in range(3)]
    for i, s in enumerate((-1, 1)):
        a, e, h = V(p.sh[i]), p.elb[i], [p.rh, p.lh][i]; tube([a, e], [.08, .075], dk, 14); ball(e, .085, iron(), 14); tube([e.lerp(h, .1), e.lerp(h, .5), e.lerp(h, .9)], [.08, .1, .085], st, 16)
        with at(frame(a, e, (0, s, .4))): ball((.02, 0, .03), (.16, .15, .13), iron(), 18); [ball((.02 + .12 * cos(t), .125 * sin(t), .085), .011, br, 6) for t in range(6)]
        tube([a + V((-.1, 0, .05)), a.lerp(e, .6) + V((-.1, 0, 0)), e.lerp(h, .4) + V((-.05, 0, .06))], .016, mat('#b5622a', .35, .8), 8)
    hands(p, dk)
    with at(p.head @ T(0, 0, -.02)):
        loft([(0, 0, -.14, .14, .14), (.0, 0, -.04, .135, .125), (0, 0, .08, .13, .12), (-.01, 0, .16, .09, .085), (-.01, 0, .19, .02, .02)], iron(), 26); tube([(.115, -.085, .04), (.142, 0, .042), (.115, .085, .04)], .016, lens(7), 8, flat=.6); box((.13, 0, -.05), (.05, .1, .09), dk, .012); [box((.157, 0, -.075 + i * .025), (.006, .08, .009), br, 0) for i in range(3)]; tube([(.1, 0, .13), (0, 0, .2), (-.12, 0, .13)], .018, br, 8)
    with at(p.weapon): tube([(-.2, 0, 0), (.72, 0, 0)], .024, dk, 10, sub=0); at_(T(.74, 0, 0), lambda: (box((0, 0, 0), (.19, .2, .36), iron(), .025), [box((0, 0, z), (.205, .215, .04), br, .008) for z in (-.12, .12)], tube([(0, 0, -.18), (0, 0, -.27)], [.07, .05], dk, 12, sub=0)))
def rifle(p):
    with at(p.weapon):
        d, i_ = dark(), iron(); box((-.2, 0, -.055), (.26, .045, .11), leather('#4a2f1c'), .015); box((.06, 0, .0), (.32, .055, .085), d, .01); box((.1, 0, -.12), (.055, .04, .17), i_, .01); tube([(.2, 0, .012), (.86, 0, .012)], .016, i_, 10, sub=0); tube([(.22, 0, .012), (.56, 0, .012)], .03, d, 12, sub=0); [tube([(x, 0, .012), (x + .015, 0, .012)], .036, brass(), 12, sub=0) for x in (.26, .34, .42, .5)]; tube([(.8, 0, .012), (.9, 0, .012)], .028, d, 10, sub=0); tube([(-.02, 0, .08), (.22, 0, .08)], .024, d, 12, sub=0); tube([(.215, 0, .08), (.226, 0, .08)], .022, lens(4), 10, sub=0); tube([(.0, .0, -.05), (-.03, 0, -.12)], .02, leather('#1b1a1a'), 8)
        if p.k == 1: muzzle(.9, .012)
def fusilero(p):
    coat(p, '#565a4c', .45); rig(p, False); gasmask(p, 5)
    with at(p.head): loft([(-.02, 0, -.02, .125, .115), (-.02, 0, .06, .13, .12), (-.03, 0, .14, .1, .095), (-.05, 0, .18, .03, .03)], cloth('#3f4338'), 24); tube([(-.0 + .134 * cos(i * pi / 10), .124 * sin(i * pi / 10), .085) for i in range(21)], .014, leather('#2b1d14'), 6); [tube([(.12, s * .045, .11), (.145, s * .046, .108)], .03, brass(), 14, sub=0) or tube([(.145, s * .046, .108), (.15, s * .046, .107)], .023, mat('#223a40', .1), 12, sub=0) for s in (-1, 1)]
    with at(p.body @ T(-.21, 0, .27)): box((0, 0, 0), (.16, .3, .38), leather('#4f4a38'), .03); box((-.09, 0, -.05), (.05, .2, .2), leather('#4a2f1c'), .015); box((.0, .06, .22), (.12, .14, .09), dark(), .01); staff((-.02, .11, .2), (-.06, .13, .95), .006, iron()); ball((-.06, .13, .95), .014, lens(6), 8); tube([(0, -.17, .19), (0, .17, .19)], .055, cloth('#2f322c'), 12)
    for i, s in enumerate((-1,)): at_(frame(p.sh[i], p.elb[i], (0, s, .4)), lambda: ball((.05, 0, .02), (.095, .08, .06), iron(), 14))
    rifle(p)
def caminante(p):
    st, dk, br, i_ = plates('#5d6266'), dark(), brass(), iron(); w = p.phase; bob = .03 * abs(cos(w)) if w is not None else (-.08 if p.k == 1 else 0); H = 1.55 + bob; pist = iron('#b4babd')
    for s in (-1, 1):
        q = 0 if w is None else w + (pi if s > 0 else 0); sw, li = (.3 * sin(q), max(0, cos(q))) if w is not None else (.1 * s, 0); hip = V((0, s * .42, H - .12)); foot = V((sw + .04, s * .52, .16 + .2 * li)); knee = ik(hip, foot, .72, .82, (-1, 0, .1)) + V((0, s * .05, 0))
        tube([(0, s * .25, H - .12), (0, s * .55, H - .12)], .13, i_, 18, sub=0); ball((0, s * .56, H - .12), (.15, .05, .15), br, 16)
        for off in (-.05, .05): tube([hip + V((off, s * .06, 0)), knee + V((off, 0, 0))], [.07, .055], st, 8, sub=0)
        ball(knee, .13, i_, 16); tube([knee + V((0, -.08, 0)), knee + V((0, .08, 0))], .07, br, 14, sub=0); tube([knee, knee.lerp(foot, .5), foot], [.085, .1, .06], st, 12); tube([hip + V((.14, s * .02, -.05)), knee.lerp(foot, .35) + V((.07, 0, 0))], .026, pist, 8, sub=0); tube([hip + V((.14, s * .02, -.05)), hip.lerp(knee.lerp(foot, .35), .5) + V((.1, 0, 0))], .042, dk, 10, sub=0)
        with at(T(*foot) @ R('Y', 14 * li)): box((.02, 0, -.06), (.3, .3, .12), i_, .03); [tube([(x, y, -.06), (x * 1.9, y * 1.5, -.12)], [.07, .05], dk, 8, sub=0) for x, y in ((.17, -.09), (.17, .09), (-.17, 0))]
    with at(T(0, 0, H + .28) @ R('Y', -3 if p.k == 1 else 0)):
        loft([(0, 0, -.34, .36, .3), (0, 0, -.24, .52, .4), (.02, 0, .12, .58, .43), (-.02, 0, .34, .44, .35), (-.04, 0, .42, .3, .25)], st, 36, box=2.2, sub=1); loft([(0, 0, -.02, .585, .44), (0, 0, .03, .59, .445)], mat('#ffffff', .7, image=P_HAZ()) and mat('#c4551a', .6), 36, box=2.2, sub=0)
        tube([(.545, -.2, .17), (.57, 0, .18), (.545, .2, .17)], .05, lens(6), 10, flat=.5); [box((.59, y, .17), (.03, .02, .11), dk, .004) for y in (-.14, -.05, .05, .14)]; box((.55, 0, .27), (.16, .52, .03), i_, .01)
        for s in (-1, 1):
            sheet(lambda u, v: ((u - .5) * .36 * s * -1 - .05, s * .455, (v - .5) * .36 + .02), mat('#ffffff', .6, image=P_MARK()), 2, 2, .012); tube([(.5, s * .3, -.12), (.62, s * .3, -.13)], [.07, .08], dk, 14, sub=0); tube([(.62, s * .3, -.13), (.63, s * .3, -.13)], .066, mat('#ffe2a0', .3, glow=8, var=0), 14, sub=0)
        rec = -.16 if p.k == 1 else -.06 if p.k == 2 else 0
        with at(T(rec, 0, -.16)): lathe([(.4, .13), (.56, .13), (.58, .085), (1.15, .075), (1.17, .11), (1.32, .11), (1.33, .07)], dk, 20); [lathe([(x, .085), (x + .01, .1), (x + .04, .1), (x + .05, .085)], br, 20) for x in (.64, .78, .92)]; p.k == 1 and muzzle(1.33, 0, 2.6)
        with at(T(-.46, 0, .1)):
            box((-.1, 0, 0), (.3, .5, .46), iron('#6b4a2c'), .05); [box((-.26, y, 0), (.03, .05, .34), br, .008) for y in (-.16, 0, .16)]; smoke = mat('#8d8a88', 1, var=.1)
            for y, h in ((-.15, .75), (.0, .92), (.15, .62)): tube([(-.12, y, .15), (-.14, y, h)], .055, dk, 14, sub=0); tube([(-.14, y, h - .04), (-.14, y, h + .04)], .07, br, 14, sub=0); [ball((-.2 - .13 * i, y + .03 * i, h + .13 + .14 * i), .07 + .035 * i, smoke, 18) for i in range(3)]
        lathe_ = None; at_(T(-.05, .0, .4), lambda: (loft([(0, 0, 0, .19, .19), (0, 0, .06, .19, .19), (0, 0, .09, .12, .12)], i_, 20, sub=0), tube([(.0, .16, .02), (.0, .16, .5)], .008, i_, 6, sub=0), ball((0, .16, .5), .02, lens(7), 8)))
def corcel(p):
    beast(p, '#24272a', '#101113', hoof='#8a8d90', legs_m=dark()); st, br, dk, cu = plates(), brass(), dark(), mat('#b5622a', .35, .8); nod = .03 * sin(p.phase or 0)
    for i in range(5): x = -.62 + i * .3; at_(T(x, 0, 1.13), lambda: tube([(.0, .3 * sin(a) * (.92 if i in (0, 4) else 1), .325 * cos(a)) for a in (math.radians(38 + k * 14.2) for k in range(21))], .02, br, 6)) 
    for s in (-1, 1): sheet(lambda u, v: (-.6 + u * 1.1, s * (.292 - .05 * (2 * v - 1) ** 2 - .04 * (2 * u - 1) ** 4), .92 + v * .42), st, 10, 8, .018); tube([(-.6, s * .3, 1.0), (0, s * .33, .93), (.5, s * .26, 1.05)], .024, cu, 8); at_(T(.3, s * .3, 1.12) @ R('X', -90 * s), lambda: loft([(0, 0, 0, .09, .09), (0, 0, .02, .09, .09)], br, 18, sub=0)); ball((1.072, s * .08, 1.84 + nod), .028, lens(9), 10)
    sheet(lambda u, v: (.72 - (2 * u - 1) ** 2 * .1, (u - .5) * .46, .92 + v * .4), st, 10, 6, .02); tube([(.955, 0, 1.99 + nod), (1.09, 0, 1.87 + nod), (1.27, 0, 1.62 + nod)], [.062, .08, .058], iron(), 12, flat=.92)
    for k in range(5): c = V((.47, 0, 1.5)).lerp(V((.87, 0, 1.96 + nod)), k / 4); ball(c, (.1, .12 - k * .01, .06), iron(), 12); ball(c + V((-.09, 0, .06)), .018, br, 6)
    for s in (-1, 1): tube([(-.62, s * .14, 1.42), (-.72, s * .17, 1.72), (-.86, s * .19, 1.8)], .035, cu, 12); smoke = mat('#8d8a88', 1, var=.1); [ball((-.95 - .1 * i, s * .19, 1.84 + .07 * i), .05 + .025 * i, smoke, 18) for i in range(3)]
    ball((-.45, 0, 1.42), (.2, .2, .1), st)
def mariscal(p):
    corcel(p); saddle(p, cloth('#7a2413'), leather('#2b1d14'), .5, brass())
    with rider(p):
        coat(p, '#2c2f33', .5); belt(p, leather('#4a2f1c'), brass(), .05, (.15, .184)); cape(p, cloth('#8a2f14'), .82, .28, .3, brass()); br = brass()
        with at(p.body): loft([(0, 0, .12, .155, .188), (.015, 0, .3, .178, .21), (0, 0, .47, .14, .18)], plates('#44484d'), 28); at_(T(.185, 0, .32) @ R('Y', 86), lambda: (loft([(0, 0, -.01, .06, .06), (0, 0, .01, .06, .06)], br, 18, sub=0), loft([(0, 0, .0, .04, .04), (0, 0, .018, .035, .035)], lens(7), 16, sub=0)))
        for i, s in enumerate((-1, 1)): at_(frame(p.sh[i], p.elb[i], (0, s, .4)), lambda: (ball((.03, 0, .03), (.12, .11, .09), br, 16), ball((.1, 0, .0), (.09, .09, .08), iron(), 14)))
        gasmask(p, 9)
        with at(p.head):   # gorra de plato
            m = cloth('#24262a'); loft([(-.01, 0, .05, .118, .108), (-.01, 0, .1, .122, .112), (-.005, 0, .16, .175, .16), (-.005, 0, .185, .165, .15), (-.01, 0, .2, .02, .02)], m, 28); loft([(-.01, 0, .06, .125, .114), (-.01, 0, .095, .126, .115)], cloth('#8a2f14'), 28, sub=0); sheet(lambda u, v: (.095 + v * .085 * cos((u - .5) * 2) + .02 * cos((u - .5) * 2.6), .125 * sin((u - .5) * 2.4), .06 - v * .035), rubber(), 8, 3, .008); at_(T(.15, 0, .135) @ R('Y', 66), lambda: loft([(0, 0, 0, .03, .03), (0, 0, .015, .03, .03)], br, 8, sub=0)); tube([(.128, -.06, .07), (.14, 0, .066), (.128, .06, .07)], .008, br, 6)
        with at(p.weapon): blade(1.0, iron('#c4c9cc'), .08, .03, leather('#1b1a1a'), lambda: (tube([(.02, 0, .07), (.02, 0, -.05), (-.06, 0, -.075), (-.13, 0, -.02)], .011, br, 8))); tube([(.15 + i * .1, 0, .08 * ((.15 + i * .1) ** 2) + .028) for i in range(8)], .009, lens(7), 6, sub=0)
SPEC = dict(inf=dict(f=asaltante, hold='pike'), cap=dict(f=abanderado, hold='standard'), guard=dict(f=coracero, hold='maul', w=.27), shot=dict(f=fusilero, hold='gun'), siege=dict(f=caminante, hold='crew'), hero=dict(f=mariscal, hold='sword', mounted=True))
