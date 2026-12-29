from kit import *
from europa import steel, iron, gold, cloth, leather, wood, mail
GREEN, WHITE, GOLD, SAND, RED = '#1c5c48', '#e9e2cf', '#d9a531', '#c9a366', '#8c2a22'
def lamas(c='#8f959c', l='#26352f'): return mat(c, .35, .75, 'scale', l, .075, 1)
def star(d, x, y, r, c, n=8, k=.62): d.polygon([(x + (r if i % 2 == 0 else r * k) * cos(i * pi / n - pi / 2), y + (r if i % 2 == 0 else r * k) * sin(i * pi / n - pi / 2)) for i in range(n * 2)], fill=c)
def luna(d, x, y, r, c, bg): d.ellipse([x - r, y - r, x + r, y + r], fill=c); d.ellipse([x - r * .55, y - r * .85, x + r * 1.15, y + r * .85], fill=bg); star(d, x + r * .42, y, r * .36, c, 5, .42)
def rueda(d, W, H, a, b, c):  # lacería de escudo
    d.rectangle([0, 0, W, H], fill=a); star(d, W / 2, H / 2, W * .47, b, 12, .8); star(d, W / 2, H / 2, W * .38, a, 12, .78); star(d, W / 2, H / 2, W * .3, c, 8, .6); star(d, W / 2, H / 2, W * .18, a, 8, .6)
    for i in range(12): x, y = W / 2 + W * .43 * cos(i * pi / 6), H / 2 + W * .43 * sin(i * pi / 6); d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=c)
P_ROD = lambda: picture('su_rod', 160, 160, lambda d, W, H: rueda(d, W, H, GREEN, WHITE, GOLD))
P_ROD2 = lambda: picture('su_rod2', 160, 160, lambda d, W, H: rueda(d, W, H, RED, GOLD, WHITE))
P_BAN = lambda: picture('su_ban', 260, 190, lambda d, W, H: (d.rectangle([0, 0, W, H], fill=GREEN), d.rectangle([0, 0, W, H * .08], fill=GOLD), d.rectangle([0, H * .92, W, H], fill=GOLD), luna(d, W * .5, H * .5, H * .3, WHITE, GREEN)))
def silk(c, c2=GOLD, size=.16): return mat(c, .8, 0, 'star', c2, size, .2)
def turban(c=WHITE, r=.12, fat=.05, z=.09, coils=4, gem=None):
    m = cloth(c)
    for k in range(coils): zz = z + k * fat * .62; rr = r * (1.04 - .13 * k * k / coils); tube([(-.012 + rr * cos(a), rr * .95 * sin(a), zz + .022 * sin(a + k * 1.9)) for a in (i * pi / 10 for i in range(21))], fat * (1.02 - k * .1), m, 10)
    if gem: ball((r + fat * .95, 0, z + .045), (.014, .024, .028), mat(gem, .1), 10); tube([(r + .03, 0, z + .07), (r + .035, 0, z + .2), (r - .02, 0, z + .3)], [.012, .03, .004], cloth(WHITE), 8)
def aventail(m):
    rings([[(rx * cos(math.radians(a)), ry * sin(math.radians(a)), z) for a in range(38, 323, 12)] for z, rx, ry in ((.06, .12, .108), (-.03, .125, .112), (-.1, .14, .14), (-.19, .19, .22))], m, (False, False), 1, .01, wrap=False)
def spiked(m, rim, wrap=None):  # casco cónico acanalado
    loft([(-.005, 0, .025, .128, .115), (-.005, 0, .08, .126, .113), (-.008, 0, .15, .09, .082), (-.01, 0, .21, .04, .038), (-.01, 0, .25, .016, .016), (-.01, 0, .36, .003, .003)], m, 26)
    for i in range(14): a = 2 * pi * i / 14; tube([(-.005 + .128 * cos(a) * k, .115 * sin(a) * k, z) for k, z in ((1.0, .08), (.73, .15), (.34, .21))], .0045, rim, 5, sub=0)
    tube([(-.005 + .131 * cos(i * pi / 12), .118 * sin(i * pi / 12), .035) for i in range(25)], .013, rim, 8); tube([(.13, 0, .1), (.143, 0, .03), (.14, 0, -.035)], [.006, .011, .013], rim, 6, flat=.6)
    if wrap: turban(wrap, .128, .034, .055, 2)
def kaftan(p, m, under, trim, long=.62, sleeve=None, glove=None, puff=.3, forearm=None):
    legs(p, cloth(under), .078, shin=leather('#7a4b22'), shoe=leather('#7a4b22'), bag=.3); skirt(p, m, long, (.14, .172), (.25, .28), folds=8, amp=.07, trim=trim, gap=16); torso(p, m)
    with at(p.body): tube([(.145, -.02, .02), (.163, -.01, .28), (.13, .05, .46), (.06, .085, .56)], .014, trim, 6)
    arms(p, sleeve or m, .062, puff, cuff=trim, glove=glove, skin='ar', forearm=forearm)
def faja(p, c, c2=None):
    with at(p.body): loft([(0, 0, .0, .15, .182), (0, 0, .05, .162, .192), (0, 0, .11, .15, .182)], mat(c, .9, 0, 'stripe', c2 or c, .09, 0), 26); tube([(.15, .06, .05), (.185, .07, -.06), (.2 + push(p, 30, .25), .08, -.24)], [.02, .034, .042], cloth(c), 8, flat=.45); 
def lanza(p, L=1.25, pen=None):
    with at(p.weapon): spear(1.05, L, wood('#8a5c30'), steel(), .015, .3, .032); tube([(L - .06, 0, 0), (L - .02, 0, 0)], .03, cloth(pen or RED), 8)
def sable(p, L=.9, w=.028):
    def g(): tube([(.02, 0, -.09), (.012, 0, 0), (.02, 0, .09)], [.012, .012, .012], gold(), 8); tube([(-.11, 0, 0), (-.135, 0, .03)], [.017, .014], gold(), 8)
    with at(p.weapon): blade(L, steel(), .24, w, leather('#1f1512'), g)
def vaina(p):
    with at(p.body @ T(.05, .2, .02) @ R('Z', 6) @ R('Y', -28)): tube([(.02 - .7 * t, 0, -.17 * t * t) for t in (i / 6 for i in range(7))], .021, leather('#1d3b30'), 8, flat=.6); [tube([(.02 - .7 * t, 0, -.17 * t * t), (-.02 - .7 * t, 0, -.17 * t * t - .01)], .026, gold(), 8, flat=.6) for t in (0, .35, .93)]
def lancero(p):
    kaftan(p, silk(GREEN, '#c79a35', .15), WHITE, cloth(GOLD), .6, glove=None); faja(p, RED, WHITE); vaina(p); head(p, SKIN['ar'], '#120c0a', stache='#120c0a', beard='#120c0a')
    with at(p.head): aventail(mail()); spiked(steel(), gold(), WHITE)
    lanza(p); shield(p, lambda: round_shield(.31, mat('#ffffff', .6, image=P_ROD()), gold(), gold()))
def abanderado(p):
    kaftan(p, silk(RED, GOLD, .15), WHITE, cloth(GOLD), .62); faja(p, GREEN, GOLD); head(p, SKIN['ar'], '#120c0a', beard='#120c0a', stache='#120c0a')
    with at(p.body): loft([(0, 0, .1, .152, .18), (.012, 0, .28, .168, .198), (0, 0, .46, .13, .168)], lamas('#c79a45', '#4a2c10'), 26)
    with at(p.head): spiked(gold(), steel()); turban(WHITE, .13, .04, .05, 2)
    cape(p, cloth(GREEN), .9); sable(p); standard(p, P_BAN(), 1.0, .7, 2.85, lambda z: (ball((0, 0, z + .02), .035, gold(), 12), tube([(.055 * sin(a), 0, z + .11 - .055 * cos(a)) for a in (i * .26 - 2.1 for i in range(17))], [.004 + .012 * sin(pi * i / 16) for i in range(17)], gold(), 6)))
def mameluco(p):
    kaftan(p, cloth('#e0d5b8'), '#5b2a20', cloth(GREEN), .55, sleeve=mail(), glove=leather('#3a2415'), puff=.05, forearm=steel()); la = lamas()
    with at(p.body):
        loft([(0, 0, .02, .148, .178), (.012, 0, .28, .172, .2), (.005, 0, .43, .15, .192), (0, 0, .53, .1, .14)], la, 28)
        for i in range(6): a = -150 + i * 60; q = push(p, a, .28); lames(.03, -.27, (.155, .188), (.215 + q, .245), a - 26, a + 26, 4, la, thick=.008, n=5, edge=None)
        loft([(.02, 0, .26, .001, .001)] * 2, None) if False else None
        with at(T(.183, 0, .3) @ R('Y', 90)): loft([(0, 0, -.01, .085, .085), (0, 0, .004, .085, .085), (0, 0, .018, .05, .05), (0, 0, .03, .01, .01)], gold(), 20)
    for i, s in enumerate((-1, 1)):
        with at(T(*(p.sh[i] + V((0, s * .01, .05)))) @ R('X', s * 24)): lames(0, -.22, (.095, .06), (.115, .08), s * 90 - 80, s * 90 + 80, 3, la, n=6)
    faja(p, RED, GOLD); vaina(p); head(p, SKIN['ar'], '#120c0a', stache='#120c0a')
    with at(p.head): aventail(mail()); rings([[(.012 + .115 * cos(math.radians(a)), .108 * sin(math.radians(a)), z) for a in range(-52, 53, 13)] for z in (-.01, -.07, -.16)], mail(), (False, False), 1, .008, wrap=False); spiked(gold(), mat('#6a4a14', .4, .8)); tube([(-.01, 0, .33), (-.03, 0, .43), (-.1, 0, .5), (-.18, 0, .44)], [.012, .035, .035, .005], cloth(RED), 8)
    sable(p, .95, .031); shield(p, lambda: round_shield(.34, mat('#ffffff', .5, image=P_ROD2()), gold(), gold(), .1))
def arquero(p):
    kaftan(p, cloth('#c9b48a'), GREEN, cloth(GREEN), .5, sleeve=cloth(WHITE), puff=.35, forearm=leather()); faja(p, GREEN, GOLD); head(p, SKIN['ar'], '#120c0a', beard='#120c0a', stache='#120c0a')
    with at(p.body): sheet(lambda u, v: (-.02 + .195 * cos((u - .5) * 5.2), .205 * sin((u - .5) * 5.2), .1 + v * .38), cloth(GREEN), 24, 6, .012)
    with at(p.head): turban(WHITE, .115, .052, .085, 4, gem='#b3202a'); tube([(-.1, .05, .08), (-.16, .06, -.05), (-.17, .05, -.22)], [.035, .045, .03], cloth(WHITE), 8, flat=.5)
    quiver(p, leather('#7c2a1e'), cloth(WHITE)); bow(p, mat('#6b2f1a', .4), mat('#efe2c0', .5))
def camello(p):
    h = beast(p, '#c69a62', '#8c6535', camel=True, hoof='#6b4c2c'); w = p.phase or 0; rug = mat('#ffffff', .9, image=picture('su_rug', 260, 200, lambda d, W, H: [d.rectangle([0, 0, W, H], fill=RED)] + [d.rectangle([W * k, H * k, W * (1 - k), H * (1 - k)], outline=c, width=12) for k, c in ((.03, GOLD), (.1, GREEN), (.17, WHITE))] + [star(d, W * x, H * .5, H * .16, GOLD) for x in (.3, .5, .7)]))
    for s in (-1, 1): sheet(lambda u, v: (-.62 + u * 1.12, s * (.16 + .19 * min(1, (1 - v) * 1.8) + .015 * sin(u * 16 + w) * (1 - v)), 1.86 - (1 - v) * .8), rug, 14, 10, .014); [tube([(-.6 + i * .135, s * .36, 1.07), (-.6 + i * .135, s * .37, .95)], [.012, .024], cloth(GOLD), 6) for i in range(9)]
    wd, ir, g = wood(), iron(), gold(); nod = .03 * sin(w); up = .28
    for x in (-.45, .2): tube([(x, -.3, 1.72), (x, -.2, 2.0), (x, .2, 2.0), (x, .3, 1.72)], .035, wd, 8)
    for s in (-1, 1): tube([(-.62, s * .22, 1.94), (.4, s * .22, 1.94)], .032, wd, 8); ball((-.1, s * .43, 1.4), (.24, .1, .17), leather('#7a5a38'), 12)
    for q in ((1.04, 1.84, .1), (1.3, 1.79, .078)): tube([(q[0] + up * 0, q[2] * sin(a), q[1] + up + nod + q[2] * cos(a)) for a in (i * pi / 9 for i in range(19))], .013, cloth(RED), 6)
    [tube([(.72 + i * .1, 0, 1.0 + up + abs(i - 1) * .02), (.72 + i * .1, 0, .84 + up)], [.015, .035], cloth(RED), 8) for i in range(3)]
    b = -.12 if p.k == 1 else 0
    with at(T(.34 + b, 0, 2.16) @ R('Y', 1)): lathe([(-.42, .03), (-.4, .07), (-.3, .09), (.1, .08), (.62, .066), (.66, .09), (.74, .09), (.75, .06)], mat('#a87432', .3, .85), 22); [lathe([(x, .085), (x + .02, .1), (x + .05, .1), (x + .06, .085)], g, 22) for x in (-.26, .02, .3)]; lathe([(.7, .055), (.755, .055)], mat('#030303', .9), 16); tube([(0, -.1, 0), (0, .1, 0)], .025, ir, 8); tube([(0, 0, -.02), (0, 0, -.2)], .04, ir, 8); p.k == 1 and muzzle(.74, 0, 2.2)
    with at(T(-.36, 0, 1.12)):
        kaftan(p, cloth(GREEN), WHITE, cloth(GOLD), .3); faja(p, RED); head(p, SKIN['ar'], '#120c0a', beard='#120c0a', stache='#120c0a')
        with at(p.head): turban(WHITE, .115, .055, .085, 4)
        with at(p.weapon): staff((-.1, 0, 0), (.5, 0, 0), .011, wd); ball((.52, 0, 0), .024, mat('#ff8a2b', .5, glow=5), 8)
def sultan(p):
    gr = cloth(GREEN); beast(p, '#e6e0d4', '#cfc6b4', hoof='#4b4038'); bridle(p, gold(), mat('#b3202a', .1)); saddle(p, silk(GREEN, GOLD, .13), leather('#7c2a1e'), .62, gold())
    for i in range(7): a = (i - 3) / 3; c = V((.74 - abs(a) * .24, a * .26, 1.2 - .1 * (1 - a * a))); tube([c, c + V((0, 0, -.2))], [.02, .042], cloth(RED), 8); ball(c, .028, gold(), 8)
    with rider(p):
        kaftan(p, cloth('#efe6d0'), RED, cloth(GOLD), .45, sleeve=silk('#efe6d0', GOLD, .12), forearm=gold(), glove=leather('#3a2415'))
        with at(p.body): loft([(0, 0, .06, .152, .182), (.012, 0, .28, .172, .2), (.005, 0, .43, .15, .192), (0, 0, .53, .1, .14)], lamas('#d9a94a', '#5a3710'), 28)
        faja(p, RED, GOLD); vaina(p); cape(p, gr, .85, .27, .3, gold()); head(p, SKIN['ar'], '#1a1210', beard='#241a16', stache='#241a16')
        with at(p.head): loft([(-.01, 0, .1, .1, .095), (-.01, 0, .24, .085, .08), (-.01, 0, .31, .04, .04)], cloth(RED), 20); turban(WHITE, .13, .068, .1, 4, gem='#1fae7a')
        sable(p, 1.0, .032); shield(p, lambda: round_shield(.3, mat('#ffffff', .5, image=P_ROD()), gold(), gold(), .1))
SPEC = dict(inf=dict(f=lancero, hold='spear'), cap=dict(f=abanderado, hold='standard'), guard=dict(f=mameluco, hold='sword'), shot=dict(f=arquero, hold='bow'), siege=dict(f=camello, hold='crew', mounted=True), hero=dict(f=sultan, hold='sword', mounted=True))
