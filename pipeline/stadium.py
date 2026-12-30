"""Film-grade the rendered stadium and save it for the page.  python pipeline/stadium.py stadium.f32 width height
(stadium.f32 is pipeline/stadium.glsl rendered to raw floats.)"""
import sys, numpy as np, cv2
from PIL import Image
f, w, h = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
X = np.fromfile(f, '<f4').reshape(h, w, 4)[::-1]; a = X[..., 3:].clip(0, 1); v = np.nan_to_num(np.where(a > .02, X[..., :3]/np.maximum(a, .02), 0))*.46*np.array([1.06, 1, 1.04])
glow = cv2.GaussianBlur(np.minimum(v*a, 6), (0, 0), w/90); v = v + .10*glow
v = v*(2.51*v + .03)/(v*(2.43*v + .59) + .14); v = v.clip(0, 1)**(1/2.2); l = v @ np.array([.3, .59, .11]); v = (l[..., None] + (v - l[..., None])*1.2).clip(0, 1)
m = a[..., 0] > .3; k = np.where(m, np.arange(h)[:, None], 0); k = np.maximum.accumulate(k, 0); v = np.where(m[..., None], v, np.take_along_axis(v, k[..., None], 0))   # no dark fringe where it turns see-through
Image.fromarray((np.dstack([v, a])*255).round().astype('u1')).save('assets/stadium.webp', quality=82, method=6)
