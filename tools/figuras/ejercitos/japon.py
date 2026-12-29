from kit import *
RED, INKB, NAVY, WHITE, GOLD = '#a81e1a', '#26242b', '#22386a', '#ece7da', '#d49a2c'
steel = lambda: mat('#cfd6da', .25, .9); lacq = lambda c=INKB: mat(c, .32, .1); wood = lambda: mat('#4a2417', .5, pat='wood', c2='#1c0b06', size=.2, bump=.2)
cloth = lambda c, **k: mat(c, .9, **k); gold = lambda: mat(GOLD, .3, .85)
def laced(plate, lace): return mat(plate, .4, .05, 'lace', lace, .075, 1)
def mon(d, cx, cy, r, c):  # cuatro rombos
    q = r * .41
    for dx, dy in ((0, -1), (0, 1), (-1, 0), (1, 0)): x, y = cx + dx * r * .5, cy + dy * r * .5; d.polygon([(x, y - q), (x + q, y), (x, y + q), (x - q, y)], fill=c)
def nobori(name, w, h, body):  # ojales a un lado y arriba
    def f(d, W, H):
        body(d, W, H)
        for i in range(12): y = H * (i + .3) / 12; d.rectangle([W * .955, y, W, y + H * .02], fill='#8f7a55')
    return picture(name, w, h, f, WHITE)
F_SASHI = lambda: nobori('jp_sashi', 80, 200, lambda d, W, H: (mon(d, W * .5, H * .3, W * .66, '#16151a'), d.rectangle([0, H * .84, W, H * .88], fill='#16151a')))
F_CAPT = lambda: nobori('jp_capt', 80, 200, lambda d, W, H: (d.ellipse([W * .16, H * .16, W * .84, H * .16 + W * .68], outline='#16151a', width=int(W * .1)), d.polygon([(W * .1, H * .97), (W * .5, H * .82), (W * .95, H * .97)], fill='#c8211b')))
F_NOBORI = lambda: nobori('jp_nobori', 70, 380, lambda d, W, H: mon(d, W * .5, H * .2, W * .8, '#16151a'))
F_UMA = lambda: nobori('jp_uma', 150, 200, lambda d, W, H: (d.rectangle([0, H * .06, W, H * .13], fill='#16151a'), d.rectangle([0, H * .17, W, H * .2], fill='#16151a'), mon(d, W * .5, H * .56, W * .62, '#16151a')))

def swords(p):
    with at(p.body):
        for l, z, y in ((.72, .02, .17), (.46, .06, .19)):
            with at(T(.1, y, z) @ R('Z', 8) @ R('Y', -16)):
                tube([(-l, 0, .02), (-l * .5, 0, -.01), (0, 0, 0)], [.014, .017, .018], lacq('#1b1216'), 8, sub=0); tube([(.012, 0, 0), (.16, 0, .012)], .014, mat('#5a4a3a', .8, pat='lace', c2='#111111', size=.03), 8, sub=0); loft([(0, 0, 0, .001, .001)] * 2, None) if False else None
                with at(R('Y', 90)): loft([(0, 0, 0, .034, .034), (0, 0, .01, .034, .034)], gold(), 12, sub=0)
def sash(p, c=WHITE):
    with at(p.body): loft([(0, 0, .02, .135, .175), (0, 0, .055, .14, .18), (0, 0, .09, .135, .172)], cloth(c), sub=1)
def dou(p, m, rim):  # coraza okegawa: abombada, con cantos
    with at(p.body):
        loft([(0, 0, .03, .13, .165), (.01, 0, .16, .155, .185), (.018, 0, .30, .17, .2), (.01, 0, .42, .15, .19), (0, 0, .5, .1, .15)], m, 28)
        for z, rx, ry in ((.13, .152, .182), (.21, .162, .19), (.29, .17, .2), (.37, .163, .197)): tube([(.014 + (rx + .001) * cos(a), (ry + .001) * sin(a), z) for a in (i * pi / 14 for i in range(29))], .0045, rim, 6, sub=0)
        for s in (-1, 1): tube([(-.09, s * .12, .47), (0, s * .125, .56), (.12, s * .105, .47)], .024, cloth(WHITE), 8, flat=.5)
def kusazuri(p, m, edge=None, long=.27, n=7):
    with at(p.body):
        for i in range(n):
            a = -180 + 360 * i / n + 25; sw = push(p, a, long) ; w = 360 / n - 6
            lames(.03, .03 - long, (.15, .185), (.215 + sw, .25), a - w / 2, a + w / 2, 4, m, thick=.009, n=4, edge=edge)
def hakama(p, c): legs(p, cloth(c), .08, shin=mat('#34343c', .8, pat='stripe', c2='#202026', size=.05, bump=0), shoe=cloth('#6f675a'), bag=.34)
def brazos(p, sleeve, kote): arms(p, sleeve, .06, .2, skin='jp', forearm=kote)
def sode(p, m, edge, big=1):
    for i, s in enumerate((-1, 1)):
        d = (p.elb[i] - p.sh[i]).normalized()
        with at(T(*(p.sh[i] + V((0, s * .02, .05)))) @ R('X', s * (16 + 40 * max(0, .4 + d.z)))): lames(0, -.27 * big, (.1, .055), (.135, .085), s * 90 - 78, s * 90 + 78, 5, m, edge=edge, thick=.008, n=6); tube([(-.09, s * .03, .01), (0, s * .06, .02), (.09, s * .03, .01)], .014, edge, 8)
def shikoro(m, edge, rows=4): lames(.02, -.15, (.125, .12), (.21, .215), 62, 298, rows, m, thick=.007, n=12, edge=edge)
def bowl(m, ribs, n=16):  # kabuto acanalado
    loft([(-.005, 0, .015, .135, .125), (-.005, 0, .06, .137, .127), (-.008, 0, .11, .118, .11), (-.01, 0, .15, .075, .07), (-.01, 0, .168, .02, .02)], m, 24)
    for i in range(n): a = 2 * pi * i / n; tube([(-.005 + .138 * cos(a) * k, .128 * sin(a) * k, z) for k, z in ((1, .02), (1.01, .06), (.88, .112), (.56, .152), (.12, .172))], .0045, ribs, 5, sub=0)
    ball((-.01, 0, .172), (.02, .02, .012), gold(), 10); sheet(lambda u, v: (.09 + v * .1 + .035 * cos((u - .5) * 2.6), .14 * sin((u - .5) * 2.4), .052 - v * .045), m, 8, 3, .007)
    for s in (-1, 1): sheet(lambda u, v: (.075 + u * .035, s * (.115 + v * .045 + u * .01), .035 + v * .075 - u * .02), mat(RED, .4), 4, 4, .008)
def horns(h=.3):  # kuwagata
    for s in (-1, 1): tube([(.15, s * .012, .06), (.155, s * .06, .12), (.15, s * .1, .12 + h * .55), (.14, s * .075, .12 + h)], [.012, .024, .026, .004], gold(), 8, flat=.3)
    ball((.158, 0, .07), (.012, .028, .028), gold(), 12)
def menpo(c): 
    m = mat(c, .35, .1)
    sculpt(lambda: [ball((.05, 0, -.045), (.075, .072, .05), m), ball((.075, 0, -.08), (.045, .045, .035), m), tube([(.1, 0, .01), (.135, 0, -.025), (.11, 0, -.035)], [.012, .02, .014], m, 8)], m, .01, 2)
    [tube([(.13, s * .008, -.045), (.12, s * .035, -.05), (.095, s * .06, -.075)], [.008, .011, .004], mat(WHITE, .9), 6) for s in (-1, 1)]; tube([(.118, -.025, -.066), (.128, 0, -.064), (.118, .025, -.066)], .006, mat('#120808', .5), 6)
def sashimono(p, name, w=.32, h=.82, up=.55, tilt=0):
    with at(p.body @ T(-.17, 0, .1) @ R('Y', -5) @ R('X', tilt)):
        staff((0, 0, -.05), (0, 0, up + h + .06), .012, mat('#8a6a3e', .7)); staff((0, 0, up + h + .02), (-w * .2, -w, up + h + .02), .008, mat('#8a6a3e', .7))
        with at(T(0, 0, 0) @ R('Z', 82)): flag(name(), w, h, .035, up + h + .01, p.phase or 0)
def jingasa(c, emblem=GOLD):
    with at(R('Y', 4)):
        loft([(0, 0, .045, .235, .235), (0, 0, .06, .215, .215), (0, 0, .105, .13, .13), (0, 0, .165, .015, .015)], lacq(c), 28, thick=0); tube([(.232 * cos(i * pi / 14), .232 * sin(i * pi / 14), .046) for i in range(29)], .006, gold(), 6, sub=0)
        for ang in (0, 180):
            with at(R('Z', ang) @ T(.128, 0, .112) @ R('Y', 34)): [plate_d(y, x, .02, mat(emblem, .4, .3)) for y, x in ((0, .027), (0, -.027), (.027, 0), (-.027, 0))]
    for s in (-1, 1): tube([(.02, s * .1, .05), (.045, s * .075, -.05), (.06, 0, -.105)], .006, cloth(WHITE), 6)
def plate_d(y, x, r, m): add([(x - r, y, .004), (x, y - r, .004), (x + r, y, .004), (x, y + r, .004)], [(0, 1, 2, 3)], m, thick=.006, smooth=False)
def kabuto_m(p, c=INKB, lace=RED, crest=horns, face=RED, trim=GOLD):
    head(p, SKIN['jp'])
    with at(p.head): 
        if face: menpo(face)
        shikoro(laced(c, lace), gold()); bowl(lacq(c), mat('#6e6a72', .35, .5)); crest and crest()

def yari(p, L):
    with at(p.weapon): spear(1.1, L, wood(), steel(), .015, .3); tube([(L - .5, 0, 0), (L - .05, 0, 0)], .0175, lacq(), 8, sub=0); [tube([(L - .5 + i * .12, 0, 0), (L - .485 + i * .12, 0, 0)], .02, gold(), 8, sub=0) for i in range(4)]
def ashigaru(p):
    hakama(p, NAVY); kusazuri(p, laced(INKB, '#4a4a55'), long=.25); dou(p, mat('#4c4e57', .28, .65), mat('#17161b', .5)); sash(p); swords(p)
    brazos(p, cloth('#31303a'), laced(INKB, '#55555f')); sode(p, laced(INKB, '#4a4a55'), lacq(), .7); head(p, SKIN['jp'], stache='#1a1310')
    with at(p.head): jingasa(INKB)
    sashimono(p, F_SASHI); yari(p, 1.75)
def capitan(p):
    hakama(p, NAVY); kusazuri(p, laced(RED, '#d9a441'), long=.26); dou(p, mat(RED, .35, .1), mat('#4d0c0a', .5)); sash(p); swords(p)
    brazos(p, cloth('#7c1d2c'), laced(INKB, RED)); sode(p, laced(RED, '#d9a441'), gold(), .8); kabuto_m(p, '#8f1a17', '#d9a441', None, None); sashimono(p, F_CAPT, .36, .9); yari(p, 1.2)
def samurai(p, face=RED, bl=True):
    hakama(p, NAVY); kusazuri(p, laced(RED, WHITE), gold(), .3); dou(p, laced(RED, '#e0b355'), mat(INKB, .5)); sash(p); swords(p)
    brazos(p, cloth('#2a2d48'), laced(INKB, GOLD)); sode(p, laced(RED, WHITE), gold()); kabuto_m(p, INKB, RED, lambda: horns(.3), face)
    if bl:
        with at(p.weapon): blade(.86, steel(), .1, .022, mat('#1c1b22', .8, pat='lace', c2='#c9b98f', size=.03), lambda: (at_disc()), .2)
def at_disc():
    with at(R('Y', 90)): loft([(0, 0, .03, .042, .042), (0, 0, .042, .042, .042)], gold(), 14, sub=0)
def teppo(p):
    hakama(p, '#2d3f5e'); kusazuri(p, laced('#3b2a26', '#93702f'), long=.24); dou(p, mat('#5a2a22', .35, .2), mat('#1e0e0b', .5)); sash(p, '#c9b98f'); swords(p)
    brazos(p, cloth('#d9d0b8'), laced(INKB, '#6b6a75')); head(p, SKIN['jp'])
    with at(p.head): jingasa('#7a1c19', WHITE)
    with at(p.body): tube([(.02, -.17, .52), (.165, 0, .33), (.06, .17, .12), (-.12, .1, .1), (-.15, -.1, .35), (.02, -.17, .52)], .014, mat('#b99a5e', .9), 8); [ball((.02 + .15 * sin(i * .5 + .5), -.15 + i * .055, .5 - i * .062), (.018, .018, .032), wood(), 8) for i in range(6)]
    arquebus(p, wood(), mat('#5b5f68', .3, .85), gold())
def arquebus(p, w, iron, brass, L=.95):
    with at(p.weapon):
        tube([(-.28, 0, -.09), (-.2, 0, -.055), (-.04, 0, -.02), (.2, 0, -.012), (L * .82, 0, -.012)], [.03, .034, .024, .022, .016], w, 10); tube([(-.03, 0, .016), (L, 0, .016)], .016, iron, 10, sub=0); tube([(L - .03, 0, .016), (L + .005, 0, .016)], .023, iron, 10, sub=0)
        for x in (.2, .45, .7): tube([(x, 0, .003), (x + .025, 0, .003)], .025, brass, 10, sub=0)
        box((.02, -.024, .02), (.09, .014, .035), brass); tube([(.0, -.03, .04), (-.02, -.035, .08), (.03, -.035, .085)], .006, iron, 6); ball((.035, -.035, .085), .012, mat('#ff7a1c', .5, glow=4), 8)
        if p.k == 1: muzzle(L)
def daimyo(p):
    red, tas = mat(RED, .85), cloth('#c5281f'); beast(p, '#6b4426', '#20130d', '#d9cdb4'); bridle(p, red, gold()); saddle(p, cloth('#a3211c'), lacq(), .62, gold())
    for x, n, z, y in ((.72, 7, 1.12, .2), (-.72, 7, 1.2, .24)):   # borlas de seda en pecho y grupa
        for i in range(n): a = (i / (n - 1) - .5) * 2; c = V((x - abs(a) * .28 * (1 if x > 0 else -1), a * (y + .06), z + .1 - .12 * (1 - a * a))); tube([c, c + V((0, 0, -.08)), c + V((0, a * .01, -.26))], [.022, .04, .05], tas, 8); ball(c, .026, gold(), 8)
        tube([(x - abs(a) * .28 * (1 if x > 0 else -1), a * (y + .06), z + .1 - .12 * (1 - a * a)) for a in (i / 8 - 1 for i in range(17))], .016, red, 6)
    with rider(p):
        samurai(p, '#1f1c22', False); m = mat('#ece7da', .9, pat='stripe', c2='#e0d8c4', size=.2, bump=0)   # jinbaori blanco abierto
        with at(p.body):
            for s in (-1, 1): sheet(lambda u, v: (.175 - u * .33 - .02 * sin(v * 5), s * (.12 + .12 * sin(u * pi * .8) + .03 * (1 - v)), .02 + v * .5), m, 8, 6, .008)
            sheet(lambda u, v: (-.17 - .08 * (1 - v), (u - .5) * (.4 + .16 * (1 - v)), -.12 + v * .66), picture('jp_jin', 100, 140, lambda d, W, H: mon(d, W * .5, H * .4, W * .6, RED), WHITE) and mat('#ffffff', .9, image='jp_jin'), 8, 8, .008)
        with at(p.weapon): blade(.95, steel(), .1, .024, mat('#1c1b22', .8, pat='lace', c2='#c9b98f', size=.03), at_disc, .2)
def dragon(p):
    wood_, red, iron = mat('#5b2b1a', .6, pat='wood', c2='#2a120a', size=.3), lacq('#8a1c17'), mat('#3a3a40', .35, .8); turn = (p.phase or 0) * .5; back = -.14 if p.k == 1 else -.07 if p.k == 2 else 0
    with at(T(.25, 0, 0)):
        for s in (-1, 1): [at_do(T(x, s * .36, r), lambda: wheel(r, turn, red, gold(), 8)) for x, r in ((.45, .36), (-.42, .36))]; box((0, s * .24, .52), (1.35, .09, .14), wood_); box((.18, s * .2, .68), (.3, .07, .24), red)
        for x in (-.42, 0, .45): box((x, 0, .47), (.1, .7, .08), wood_)
        with at(T(back + .05, 0, .82) @ R('Y', -7)):
            lathe([(-.78, .05), (-.74, .09), (-.68, .1), (-.62, .175), (-.5, .185), (0, .165), (.5, .15), (.62, .16)], iron); [lathe([(x, .19), (x + .02, .205), (x + .07, .205), (x + .09, .19)], gold()) for x in (-.6, -.3, 0, .3)]
            g = gold(); m = mat('#e0a030', .4, .25)
            sculpt(lambda: [tube([(.42, 0, 0), (.62, 0, .01), (.78, 0, .05)], [.18, .2, .17], g, 16), tube([(.74, 0, .1), (.92, 0, .12), (1.06, 0, .1)], [.13, .095, .06], g, 12), tube([(.7, 0, -.1), (.88, 0, -.15), (.98, 0, -.15)], [.1, .075, .05], g, 12), ball((1.04, 0, .14), (.05, .07, .04), g, 10), *[ball((.8, s * .1, .18), (.07, .05, .05), g, 10) for s in (-1, 1)]], m, .016, 2)
            lathe([(.7, .085), (.96, .085)], iron, 16); lathe([(.955, .062), (.965, .062)], mat('#050505', .9), 16)
            for s in (-1, 1):
                ball((.845, s * .125, .195), .028, mat('#f3ead0', .2), 10); ball((.868, s * .135, .198), .014, mat('#8a0f0f', .2), 8); tube([(.72, s * .1, .16), (.58, s * .15, .27), (.42, s * .15, .36)], [.045, .03, .006], mat('#efe4c4', .5), 8); tube([(1.03, s * .07, .13), (1.14, s * .14, .2), (1.1, s * .2, .32)], [.012, .009, .003], g, 6)
                for i in range(4): x = .88 + i * .045; tube([(x, s * (.075 - i * .008), .055), (x, s * (.075 - i * .008), -.005)], [.014, .002], mat('#f3ead0', .3), 6); tube([(x - .03, s * .055, -.1), (x - .03, s * .055, -.045)], [.013, .002], mat('#f3ead0', .3), 6)
            for i in range(6): tube([(.62 - i * .08, 0, .17), (.56 - i * .08, 0, .3), (.47 - i * .08, 0, .33)], [.04, .03, .005], red, 8)
            if p.k == 1: muzzle(.98, 0, 2.4)
    for dx, dy in ((-.95, -.3), (-1.05, .42)):
        with at(T(dx, dy, 0)):
            hakama(p, NAVY); kusazuri(p, laced('#3b2a26', '#93702f'), long=.24); dou(p, mat('#5a2a22', .35, .2), mat('#1e0e0b', .5)); sash(p); brazos(p, cloth('#31303a'), laced(INKB, '#6b6a75')); head(p, SKIN['jp'])
            with at(p.head): jingasa('#7a1c19' if dy < 0 else INKB, WHITE)
            if dy < 0:
                with at(p.weapon): staff((-.2, 0, 0), (.55, 0, 0), .013, wood()); ball((.57, 0, 0), .025, mat('#ff8a2b', .5, glow=5), 8)
def at_do(m, f):
    with at(m): f()
SPEC = dict(inf=dict(f=ashigaru, hold='pike'), cap=dict(f=capitan, hold='pike'), guard=dict(f=samurai, hold='katana'), shot=dict(f=teppo, hold='gun'), siege=dict(f=dragon, hold='crew'), hero=dict(f=daimyo, hold='sword', mounted=True))
