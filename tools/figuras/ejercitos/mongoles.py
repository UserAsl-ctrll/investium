from kit import *
from europa import steel, iron, gold, cloth, leather, wood, mail
from sultanato import sable, vaina, aventail, spiked, star
TEAL, BROWN, RUST, FUR, GOLD = '#22616b', '#5a3a25', '#a24a22', '#7d5a38', '#cf9a34'
def lam(c='#7a4a2c', l='#1f130c'): return mat(c, .5, .1, 'scale', l, .07, 1)
def nudo(d, W, H, bg, c, k=.36):
    d.rectangle([0, 0, W, H], fill=bg); x, y, r = W / 2, H / 2, min(W, H) * k; w = int(r * .13)
    for q in (-.5, 0, .5): d.line([x - r * (1 - abs(q)) + q * r, y - r * (1 - abs(q)) - q * r, x + r * (1 - abs(q)) + q * r, y + r * (1 - abs(q)) - q * r], fill=c, width=w); d.line([x - r * (1 - abs(q)) + q * r, y + r * (1 - abs(q)) + q * r, x + r * (1 - abs(q)) + q * r, y - r * (1 - abs(q)) + q * r], fill=c, width=w)
    d.polygon([(x, y - r * 1.15), (x + r * 1.15, y), (x, y + r * 1.15), (x - r * 1.15, y)], outline=c, width=w)
P_ROD = lambda: picture('mo_rod', 160, 160, lambda d, W, H: (nudo(d, W, H, TEAL, GOLD, .28), d.ellipse([6, 6, W - 6, H - 6], outline=RUST, width=22)))
P_BAN = lambda: picture('mo_ban', 200, 260, lambda d, W, H: (nudo(d, W, H, TEAL, GOLD, .3), d.rectangle([0, 0, W, H * .06], fill=RUST), [d.polygon([(W * i / 3, H), (W * (i + .5) / 3, H * .84), (W * (i + 1) / 3, H)], fill=RUST) for i in range(3)]))
def furry(pts, r, c=FUR, n=None):
    """Tira de pelo: mechones alrededor de una línea."""
    m = mat(c, 1, pat='wood', c2='#1a0f08', size=.05, bump=1); tube(pts, r, m, 10); rng = np.random.default_rng(len(pts)); P = [V(p) for p in pts]; k = n or len(P) * 5
    for i in range(k): t = i / k * (len(P) - 1); j = min(int(t), len(P) - 2); c0 = P[j].lerp(P[j + 1], t - j); d = V(rng.normal(size=3)).normalized(); tube([c0 + d * r * .6, c0 + d * r * 1.55 + V((0, 0, -r * .35))], [r * .5, r * .05], m, 5, sub=0)
ring_ = lambda rx, ry, z, a0=0, a1=360, n=18: [(rx * cos(math.radians(a0 + (a1 - a0) * i / n)), ry * sin(math.radians(a0 + (a1 - a0) * i / n)), z) for i in range(n + 1)]
def deel(p, m, trim, long=.55, sleeve=None, under=BROWN, forearm=None, glove=None):
    b = leather('#3b2618'); legs(p, cloth(under), .08, shin=b, shoe=b, bag=.22, boot=1); skirt(p, m, long, (.14, .172), (.24, .275), folds=6, amp=.06, trim=trim, gap=14); torso(p, m)
    with at(p.body): tube([(.15, -.13, .1), (.165, -.1, .3), (.13, .04, .47), (.05, .09, .57)], .018, trim, 6)
    arms(p, sleeve or m, .066, .22, cuff=trim, glove=glove, skin='mo', forearm=forearm)
def coraza(p, m, edge, long=.4, chest=None):  # coraza laminar larga con hombreras
    with at(p.body):
        loft([(0, 0, .02, .148, .18), (.012, 0, .28, .172, .202), (.005, 0, .43, .15, .192), (0, 0, .53, .1, .14)], m, 28)
        for i in range(4): a = -135 + i * 90; q = push(p, a, long); lames(.04, .04 - long, (.158, .19), (.235 + q, .27), a - 41, a + 41, 5, m, thick=.009, n=8, edge=edge)
        if chest:
            with at(T(.18, 0, .32) @ R('Y', 90)): loft([(0, 0, -.01, .075, .075), (0, 0, .006, .075, .075), (0, 0, .025, .02, .02)], chest, 20)
    for i, s in enumerate((-1, 1)):
        with at(T(*(p.sh[i] + V((0, s * .01, .05)))) @ R('X', s * 22)): lames(0, -.25, (.1, .06), (.125, .085), s * 90 - 80, s * 90 + 80, 4, m, n=6, edge=edge)
def gorro(c=RUST, fur=FUR, tail=True):  # gorro cónico con vuelta de piel
    loft([(-.005, 0, .05, .125, .115), (-.008, 0, .13, .1, .092), (-.01, 0, .22, .05, .046), (-.01, 0, .29, .01, .01)], mat(c, .85, 0, 'pleat', '#4a1c0c', .12, .6), 24); furry(ring_(.13, .12, .055), .036, fur, 60); ball((-.01, 0, .3), .02, gold(), 8)
    for s in (-1, 1): furry([(-.01, s * .115, .03), (.0, s * .118, -.06), (.01, s * .1, -.12)], .03, fur, 12)
    if tail: tube([(-.03, 0, .27), (-.12, 0, .22), (-.2, 0, .08)], [.012, .026, .006], cloth('#a5231f'), 8, flat=.4)
def bigote(p, c='#120d0b', b=True):
    head(p, SKIN['mo'], c)
    with at(p.head): [tube([(.106, s * .006, -.038), (.1, s * .035, -.05), (.088, s * .045, -.11)], [.007, .009, .003], mat(c, .9), 6) for s in (-1, 1)]; b and tube([(.085, 0, -.095), (.088, 0, -.13), (.08, 0, -.18)], [.018, .02, .004], mat(c, .95), 8)
def guerrero(p):
    deel(p, cloth(TEAL), cloth(GOLD), .5, under=BROWN, forearm=leather()); coraza(p, lam(), cloth(RUST), .34); belt(p, leather('#2c1a10'), gold(), .06, (.158, .19)); bigote(p)
    with at(p.head): gorro()
    with at(p.weapon): spear(1.05, 1.2, wood(), steel(), .015, .28, .032); [tube([(1.14, 0, 0), (1.1, .04 * cos(a), .04 * sin(a)), (.96, .05 * cos(a), .05 * sin(a))], [.01, .018, .002], cloth('#1c1412'), 6) for a in range(6)]
    shield(p, lambda: round_shield(.3, mat('#ffffff', .7, image=P_ROD()), leather(), steel()))
def abanderado(p):
    deel(p, cloth(RUST), cloth(GOLD), .55, forearm=leather()); coraza(p, lam('#8b9096', '#2a1d14'), cloth(RUST), .34); belt(p, leather('#2c1a10'), gold(), .06, (.158, .19)); bigote(p)
    with at(p.head): aventail(lam()); spiked(steel(), gold()); furry(ring_(.13, .12, .045), .028, FUR, 50)
    with at(p.body): furry([(.03, -.2, .5), (-.1, -.12, .56), (-.13, 0, .57), (-.1, .12, .56), (.03, .2, .5)], .06, '#5d4028', 50)
    sable(p)
    def tug(z):
        ball((0, 0, z + .02), .04, gold(), 12); tube([(0, 0, z), (0, 0, z + .22)], [.02, .002], gold(), 8); h = mat('#17110f', .9, pat='wood', c2='#000000', size=.05, bump=1); loft([(0, 0, z - .06, .09, .09), (0, 0, z - .03, .02, .02)], gold(), 16)
        for i in range(11): a = 2 * pi * i / 11; tube([(.07 * cos(a), .07 * sin(a), z - .05), (.1 * cos(a), .1 * sin(a), z - .2), (.075 * cos(a) - .03, .075 * sin(a), z - .42)], [.022, .034, .004], h, 7)
    standard(p, P_BAN(), .55, .8, 2.45, tug)
def keshig(p):
    st = lam('#aeb5bb', '#2d1c14'); deel(p, cloth('#27323f'), cloth(RUST), .5, forearm=steel(), glove=leather()); coraza(p, st, leather('#7c2a1e'), .46, gold()); belt(p, leather('#2c1a10'), gold(), .06, (.16, .192)); bigote(p, b=False)
    with at(p.head): aventail(st); spiked(steel(), gold()); furry(ring_(.13, .12, .042), .026, '#3b2a1e', 50); h = cloth('#a5231f'); [tube([(-.01, 0, .34), (-.02 + .05 * cos(a), .05 * sin(a), .4), (-.02 + .09 * cos(a), .09 * sin(a), .3)], [.01, .022, .003], h, 6) for a in range(6)]
    with at(p.weapon):
        staff((-.16, 0, 0), (.62, 0, 0), .017, wood('#3b2416')); lathe([(.5, .018), (.53, .03), (.72, .03), (.76, .008)], gold(), 12)
        for i in range(6): 
            with at(R('X', i * 60)): plate([(.54, .02), (.6, .085), (.66, .085), (.72, .02)], .012, steel(), .003)
    shield(p, lambda: round_shield(.35, mat('#ffffff', .6, image=picture('mo_rod2', 160, 160, lambda d, W, H: (nudo(d, W, H, '#7c2a1e', '#d9c9a0', .27), d.ellipse([6, 6, W - 6, H - 6], outline='#27323f', width=22)))), steel(), gold(), .1))
def arquero(p):
    deel(p, cloth('#8a6a3c'), cloth(TEAL), .5, sleeve=cloth(TEAL), under='#3b2c22', forearm=leather('#3b2618')); belt(p, cloth(RUST), gold(), .06, (.15, .182)); bigote(p, b=False)
    with at(p.body): furry([(.12, -.1, .3), (.05, -.17, .48), (-.1, -.1, .56), (-.13, 0, .57), (-.1, .1, .56), (.05, .17, .48), (.12, .1, .3)], .05, FUR, 60); sheet(lambda u, v: (.02 + .165 * cos((u - .5) * 5), .195 * sin((u - .5) * 5), .1 + v * .36), leather('#4c3020'), 22, 6, .01)
    with at(p.head): gorro(TEAL, '#8c6a48')
    quiver(p, leather('#7c3a1e'), cloth('#d9d0b8')); bow(p, mat('#8a4a22', .4), mat('#efe2c0', .5), .56)
def mangana(p):
    w, w2, ir = wood('#7d5230'), wood('#5b3820'), iron(); turn = (p.phase or 0) * .5; arm = {None: -28, 0: -34, 1: 74, 2: 58}[p.k if p.k != 3 else None]
    for s in (-1, 1):
        [at_(T(x, s * .5, .3), lambda: wheel(.3, turn, w2, ir, 6, .07)) for x in (-.55, .6)]
        tube([(-.95, s * .36, .42), (.95, s * .36, .42)], .065, w, 4, sub=0); tube([(-.62, s * .36, .42), (0, s * .32, 1.62)], .05, w, 4, sub=0); tube([(.62, s * .36, .42), (0, s * .32, 1.62)], .05, w, 4, sub=0); tube([(-.34, s * .35, .98), (.34, s * .35, .98)], .036, w2, 4, sub=0); [tube([(-.05 + .1 * i, s * .32, 1.5), (.05 - .1 * i, s * .32, 1.66)], .02, cloth('#c9b28a'), 6) for i in (0, 1)]
    for x in (-.8, 0, .8): tube([(x, -.42, .42), (x, .42, .42)], .05, w2, 4, sub=0)
    tube([(0, -.42, 1.62), (0, .42, 1.62)], .055, ir, 10, sub=0)
    with at(T(0, 0, 1.62) @ R('Y', arm)):   # brazo: -X es la cuchara, +X el contrapeso
        tube([(-1.45, 0, 0), (-.4, 0, 0), (.62, 0, 0)], [.03, .05, .065], w, 8, sub=0); [tube([(x, 0, 0), (x + .06, 0, 0)], .068, cloth('#c9b28a'), 10, sub=0) for x in (-.9, -.45, -.05, .3)]
        with at(T(.62, 0, 0) @ R('Y', -arm)): box((0, 0, -.32), (.42, .4, .4), w2, .02); [box((0, 0, -.32 + z), (.44, .42, .04), ir) for z in (-.15, .15)]; [tube([(0, s * .15, -.12), (0, 0, .02)], .014, ir, 6) for s in (-1, 1)]; [ball((-.12 + .12 * i, .1 * (-1) ** i, -.1), .09, mat('#85827c', .9), 10) for i in range(3)]
        with at(T(-1.5, 0, .02)):
            loft([(0, 0, -.05, .06, .06), (0, 0, .0, .13, .13), (0, 0, .05, .16, .16)], ir, 18)
            if p.k != 1 and p.k != 2: ball((0, 0, .1), .12, mat('#9c4a2c', .7), 14); [ball((.02 * i - .03, .02 * (-1) ** i, .22 + .06 * i), .06 - .014 * i, mat(['#ff7a1c', '#ffa02c', '#ffd35a'][i], .5, glow=5), 8) for i in range(3)]
    for dx, dy, c in ((-1.05, -.55, TEAL), (.95, .62, RUST)):
        with at(T(dx, dy, 0)): deel(p, cloth(c), cloth(GOLD), .45); belt(p, leather('#2c1a10'), gold()); bigote(p); at_(p.head, gorro); 
def at_(m, f):
    with at(m): f()
def kan(p):
    beast(p, '#3a2a24', '#0f0b0a', '#c9bda4'); bridle(p, cloth(RUST), gold()); saddle(p, mat('#ffffff', .9, image=picture('mo_sad', 200, 160, lambda d, W, H: nudo(d, W, H, TEAL, GOLD, .3))), leather('#7c2a1e'), .6, cloth(RUST)); la = lam('#c99a3e', '#4a2408')
    for i in range(4): a0 = V((.5 + .02 * i, 0, 1.36 - i * .1)); lames(1.36 - i * .11, 1.24 - i * .11, (.27, .27), (.29, .29), -78, 78, 1, la, (.48, 0), n=10)
    with rider(p):
        deel(p, cloth('#27323f'), cloth(GOLD), .4, forearm=gold(), glove=leather()); coraza(p, la, cloth('#7c1f1a'), .3, gold()); belt(p, leather('#2c1a10'), gold(), .06, (.16, .192)); cape(p, cloth('#7c1f1a'), .8, .27, .28); head(p, SKIN['mo'], '#1a1412', beard='#241b17'); bigote_ = None
        with at(p.body): furry([(.1, -.17, .43), (.02, -.21, .52), (-.1, -.14, .57), (-.14, 0, .58), (-.1, .14, .57), (.02, .21, .52), (.1, .17, .43)], .075, '#6b4a30', 80)
        with at(p.head): aventail(la); spiked(gold(), steel()); furry(ring_(.135, .124, .045), .034, '#4a3324', 60); h = cloth('#17110f'); [tube([(-.01, 0, .34), (-.02 + .06 * cos(a), .06 * sin(a), .44), (-.05 + .12 * cos(a), .12 * sin(a), .28)], [.01, .028, .003], h, 6) for a in range(7)]
        sable(p, 1.0, .034); shield(p, lambda: round_shield(.3, mat('#ffffff', .6, image=P_ROD()), gold(), gold(), .1))
SPEC = dict(inf=dict(f=guerrero, hold='spear'), cap=dict(f=abanderado, hold='standard'), guard=dict(f=keshig, hold='mace'), shot=dict(f=arquero, hold='bow'), siege=dict(f=mangana, hold='crew'), hero=dict(f=kan, hold='sword', mounted=True))
