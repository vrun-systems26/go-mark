"""Sculpt a 1.80 m sprinter from distance fields, mesh it and bind it to a skeleton. Writes assets/runner.bin (+ .json).
Axes: +x forward, +y up, +z the runner's right. python pipeline/body.py [cell_mm]"""
import json, sys, numpy as np
from skimage.measure import marching_cubes
cell = float(sys.argv[1] if len(sys.argv) > 1 else 11) / 1000
V = np.array
# name: (parent, joint position). s = -1 left, +1 right
J = {'hips': (None, V([0, .96, 0])), 'spine': ('hips', V([-.012, 1.10, 0])), 'chest': ('spine', V([-.018, 1.26, 0])), 'neck': ('chest', V([-.005, 1.505, 0])), 'head': ('neck', V([.012, 1.585, 0]))}
for n, s in (('L', -1), ('R', 1)):
    J |= {f'thigh{n}': ('hips', V([0, .925, .088*s])), f'shin{n}': (f'thigh{n}', V([.012, .495, .098*s])), f'foot{n}': (f'shin{n}', V([-.012, .085, .098*s])), f'toe{n}': (f'foot{n}', V([.125, .022, .104*s])),
          f'arm{n}': ('chest', V([-.012, 1.432, .178*s])), f'fore{n}': (f'arm{n}', V([-.018, 1.168, .300*s])), f'hand{n}': (f'fore{n}', V([.010, .925, .402*s]))}
names = list(J)
END = {'head': V([.02, 1.80, 0]), 'toeL': V([.19, .015, -.104]), 'toeR': V([.19, .015, .104]), 'handL': V([.02, .745, -.478]), 'handR': V([.02, .745, .478])}

lo, hi = V([-.24, -.02, -.56]), V([.30, 1.86, .56]); n = np.ceil((hi - lo) / cell).astype(int)
G = np.stack(np.meshgrid(*[lo[i] + cell*np.arange(n[i]) for i in range(3)], indexing='ij'), -1).astype('f4')
def cone(p, a, b, ra, rb, sq=(1, 1, 1)):  # capsule that tapers, optionally squashed along axes
    sq = V(sq); q, a, b = (p - a)/sq, 0*a, (b - a)/sq; t = np.clip((q @ b)/(b @ b), 0, 1)[..., None]
    return (np.linalg.norm(q - t*b, axis=-1) - (ra + (rb - ra)*t[..., 0])) * sq.min()
def ell(p, c, r, ry=0, rz=0):
    q = p - c
    if rz: c_, s_ = np.cos(rz), np.sin(rz); q = np.stack([q[..., 0]*c_ + q[..., 1]*s_, -q[..., 0]*s_ + q[..., 1]*c_, q[..., 2]], -1)
    if ry: c_, s_ = np.cos(ry), np.sin(ry); q = np.stack([q[..., 0], q[..., 1]*c_ + q[..., 2]*s_, -q[..., 1]*s_ + q[..., 2]*c_], -1)
    k = np.linalg.norm(q/r, axis=-1); k2 = np.linalg.norm(q/(V(r)**2), axis=-1); return k*(k - 1)/np.maximum(k2, 1e-6)
def sm(a, b, k): h = np.maximum(k - np.abs(a - b), 0)/k; return np.minimum(a, b) - h*h*k*.25
def U(k, *d):
    o = d[0]
    for x in d[1:]: o = sm(o, x, k)
    return o
def parts(p):
    P = {}; j = {k: v[1] for k, v in J.items()}
    torso = U(.07, ell(p, V([-.005, .955, 0]), V([.108, .115, .152])), ell(p, V([.0, 1.10, 0]), V([.096, .16, .138])), ell(p, V([-.010, 1.275, 0]), V([.112, .17, .158])), ell(p, V([-.018, 1.385, 0]), V([.088, .078, .182])))
    for s in (-1, 1):
        torso = U(.035, torso, ell(p, V([.066, 1.335, .073*s]), V([.050, .062, .082])), ell(p, V([-.062, 1.31, .10*s]), V([.052, .125, .075])), ell(p, V([-.060, .925, .070*s]), V([.068, .090, .074])))  # chest, lats, glutes
        torso = sm(torso, cone(p, V([-.022, 1.50, .035*s]), V([-.016, 1.435, .165*s]), .042, .040), .05)
    torso = torso + .006*np.exp(-(p[..., 2]/.012)**2)*np.exp(-((p[..., 1] - 1.2)/.18)**2)   # spine and breastbone groove
    P['torso'] = torso
    P['neck'] = cone(p, V([-.016, 1.46, 0]), V([.008, 1.60, 0]), .060, .055)
    head = U(.03, ell(p, V([.006, 1.695, 0]), V([.098, .108, .077])), ell(p, V([.044, 1.635, 0]), V([.058, .068, .055])))
    head = U(.016, head, cone(p, V([.098, 1.688, 0]), V([.113, 1.655, 0]), .009, .013), ell(p, V([.086, 1.612, 0]), V([.016, .013, .026])), ell(p, V([.080, 1.587, 0]), V([.020, .016, .022])), *[ell(p, V([.0, 1.668, .078*s]), V([.018, .031, .010])) for s in (-1, 1)], *[ell(p, V([.086, 1.708, .030*s]), V([.014, .009, .026])) for s in (-1, 1)])
    for s in (-1, 1): head = -sm(-head, ell(p, V([.103, 1.690, .031*s]), V([.014, .011, .017])), .012)
    P['head'] = head
    hair = ell(p, V([-.004, 1.712, 0]), V([.106, .106, .084])); hair = np.maximum(hair, -(p[..., 1] - 1.715 + (p[..., 0] - .02)*-.62) * .8)
    P['hair'] = hair + .0014*np.sin(p[..., 0]*260)*np.sin(p[..., 1]*240 + 1)*np.sin(p[..., 2]*250)
    for n, s in (('L', -1), ('R', 1)):
        H, K, A, T, S, E, W = (j[q + n] for q in ('thigh', 'shin', 'foot', 'toe', 'arm', 'fore', 'hand'))
        up = lambda a, b, t: a + (b - a)*t
        P['leg' + n] = U(.045, cone(p, H, K, .083, .053), ell(p, up(H, K, .42) + V([.030, 0, .006*s]), V([.062, .165, .066])), ell(p, up(H, K, .45) + V([-.032, 0, 0]), V([.055, .165, .062])), ell(p, K + V([.022, .004, 0]), V([.038, .046, .042])),
                          cone(p, K, A, .047, .030), ell(p, up(K, A, .28) + V([-.030, 0, .010*s]), V([.045, .105, .046])), ell(p, up(K, A, .30) + V([-.024, 0, -.016*s]), V([.040, .095, .038])), cone(p, up(K, A, .55) + V([-.02, 0, 0]), A + V([-.026, .0, 0]), .018, .011))
        P['shoe' + n] = np.maximum(U(.03, cone(p, A + V([-.034, -.038, 0]), T + V([-.005, .014, 0]), .037, .033, (1, 1, 1.0)), cone(p, T + V([-.03, .013, 0]), T + V([.066, .008, -.004*s]), .036, .022, (1, .8, 1.15)), cone(p, A + V([-.02, .012, 0]), A + V([-.03, -.03, 0]), .036, .034)), -(p[..., 1] - .004))
        P['arm' + n] = U(.035, ell(p, S + V([.002, -.018, .014*s]), V([.050, .068, .047]), ry=.35*s), cone(p, S, E, .044, .035), ell(p, up(S, E, .52) + V([.018, 0, 0]), V([.030, .092, .034]), ry=.43*s), ell(p, up(S, E, .45) + V([-.020, 0, .004*s]), V([.030, .100, .035]), ry=.43*s),
                          cone(p, E, W, .035, .023), ell(p, up(E, W, .26) + V([.006, 0, .004*s]), V([.032, .084, .034]), ry=.39*s))
        d = (W - E)/np.linalg.norm(W - E); c = W + d*.055; f = V([1., 0, 0]); hand = ell(p, c, V([.040, .052, .019]), ry=.39*s)
        for i in range(4):  # fingers, slightly spread and curled inward
            b = W + d*.088 + f*(-.027 + .018*i); L = (.066, .074, .070, .056)[i]; m = b + d*L*.55 + V([.002*(i - 1.5), 0, -.004*s]); t = m + d*L*.42 + V([.001*(i - 1.5), 0, -.014*s]); hand = U(.010, hand, cone(p, b, m, .0088, .0080), cone(p, m, t, .0080, .0066))
        th = W + d*.022 + f*.026; hand = U(.014, hand, cone(p, th, th + d*.038 + f*.026 + V([0, 0, -.008*s]), .0125, .0098), cone(p, th + d*.038 + f*.026 + V([0, 0, -.008*s]), th + d*.070 + f*.030 + V([0, 0, -.016*s]), .0098, .0078))
        P['hand' + n] = hand
    return P
P = parts(G)
skin = U(.03, P['torso'], P['neck']); skin = sm(skin, P['head'], .02)
for n in 'LR': skin = sm(sm(skin, P['leg' + n], .055), sm(P['arm' + n], P['hand' + n], .018), .045)
x, y, z = G[..., 0], G[..., 1], G[..., 2]
# The shader draws the exact edges of the clothes from the same shapes (see BODY in js/shaders.js).
# clothes: a little looser than the body, with folds and a real edge where they end
fold = .0014*np.sin(z*46 + 5*np.sin(y*9 + x*8)) + .0010*np.sin(y*34 + 4*z + 2.4*np.sin(z*17))
arms = np.minimum(P['armL'], P['armR'])
neckhole = np.hypot(z/1.0, (y - 1.545 + .12*np.clip(x + .02, 0, 1)*3)/1.0) - .112
strap = np.maximum(np.maximum(sm(P['torso'], P['neck'], .03) - .0075 - fold, -(y - .985)), -neckhole)
armhole = np.minimum(*[np.linalg.norm((G - V([-.01, 1.418, .205*s]))/V([1.7, 1, .62]), axis=-1) - .108 for s in (-1, 1)])
singlet = np.maximum(strap, -armhole)
hipbody = P['torso']
for n in 'LR': hipbody = sm(hipbody, P['leg' + n], .05)
cuff = .012*np.clip((.98 - y)/.22, 0, 1)
shorts = np.maximum(np.maximum(hipbody - .006 - cuff - fold*1.3, y - 1.015), -(y - .755 - .035*np.abs(np.abs(z) - .09)/.09))
shoes = np.minimum(P['shoeL'], P['shoeR'])
D = np.stack([skin, singlet, shorts, shoes, P['hair']], -1); F = D.min(-1)
v, f, _, _ = marching_cubes(F, 0, spacing=(cell,)*3); v = v + lo
from scipy.ndimage import map_coordinates
samp = lambda A, q: map_coordinates(A, ((q - lo)/cell).T, order=1, mode='nearest')
g = np.stack([samp(F, v + e*V(a)) - samp(F, v - e*V(a)) for a in np.eye(3) for e in (cell*.8,)], -1); N = g/np.linalg.norm(g, axis=1, keepdims=True)
mat = np.argmin(np.stack([samp(D[..., i], v) for i in range(5)], -1), -1)
ao = np.ones(len(v))
for k, h in enumerate((.012, .03, .06, .10)): ao -= .38*.72**k*np.clip(1 - samp(F, v + N*h)/h, 0, 1)
ao = np.clip(ao, .12, 1)
# skin weights: only bones from the vertex's own limb compete, blended by distance
chains = {'torso': ['hips', 'spine', 'chest', 'neck', 'head'], **{'leg' + n: ['hips', 'thigh' + n, 'shin' + n, 'foot' + n, 'toe' + n] for n in 'LR'}, **{'arm' + n: ['chest', 'arm' + n, 'fore' + n, 'hand' + n] for n in 'LR'}}
groups = {'torso': np.minimum.reduce([P['torso'], P['neck'], P['head'], P['hair']]), **{'leg' + n: np.minimum(P['leg' + n], P['shoe' + n]) for n in 'LR'}, **{'arm' + n: np.minimum(P['arm' + n], P['hand' + n]) for n in 'LR'}}
gd = np.stack([samp(groups[k], v) for k in groups], -1); gw = np.exp(-np.maximum(gd - gd.min(-1, keepdims=True), 0)/.016); gw /= gw.sum(-1, keepdims=True)
kids = {}; [kids.setdefault(p, []).append(k) for k, (p, _) in J.items() if p]
def seg(k):
    a = J[k][1]; b = END.get(k)
    if b is None: c = [q for q in kids.get(k, []) if q[:-1] not in ('thigh', 'arm')] if k in ('hips', 'chest') else kids[k]; b = J[c[0]][1]
    return a, b
Wt = np.zeros((len(v), len(names)))
for gi, (g_, ch) in enumerate(chains.items()):
    d = []
    for k in ch:
        a, b = seg(k)
        if g_.startswith('leg') and k == 'hips': a, b = V([0, 1.02, 0]), V([0, .965, a[2]*0 + (.05 if g_[-1] == 'R' else -.05)])
        if g_.startswith('arm') and k == 'chest': s = 1 if g_[-1] == 'R' else -1; a, b = V([-.012, 1.42, .03*s]), V([-.012, 1.435, .135*s])
        t = np.clip(((v - a) @ (b - a))/((b - a) @ (b - a)), 0, 1)[:, None]; d.append(np.linalg.norm(v - a - t*(b - a), axis=1))
    d = np.stack(d, -1); w = 1/np.maximum(d, .004)**5; w /= w.sum(-1, keepdims=True)
    for i, k in enumerate(ch): Wt[:, names.index(k)] += gw[:, gi]*w[:, i]
top = np.argsort(-Wt, 1)[:, :4]; tw = np.take_along_axis(Wt, top, 1); tw /= tw.sum(1, keepdims=True); tw8 = np.round(tw*255).astype(int); tw8[:, 0] += 255 - tw8.sum(1)
rec = np.zeros(len(v), dtype=[('p', '<i2', 3), ('m', 'u1'), ('ao', 'u1'), ('n', 'i1', 4), ('b', 'u1', 4), ('w', 'u1', 4)])
rec['p'] = np.round(v*16000); rec['m'] = mat; rec['ao'] = ao*255; rec['n'][:, :3] = np.round(N*127); rec['b'] = top; rec['w'] = tw8
assert len(v) < 65536, len(v)
open('assets/runner.bin', 'wb').write(rec.tobytes() + f.astype('<u2').tobytes())
json.dump({'verts': len(v), 'tris': len(f), 'stride': rec.dtype.itemsize, 'bones': [{'name': k, 'parent': names.index(J[k][0]) if J[k][0] else -1, 'at': [round(float(c), 4) for c in J[k][1]]} for k in names]}, open('assets/runner.json', 'w'))
print(len(v), 'verts', len(f), 'tris', rec.nbytes + f.size*2, 'bytes', np.bincount(mat))
if '--obj' in sys.argv: open('../gomark-work/runner.obj', 'w').write(''.join(f'v {a[0]:.4f} {a[1]:.4f} {a[2]:.4f}\n' for a in v) + ''.join(f'f {a[0]+1} {a[1]+1} {a[2]+1}\n' for a in f))
