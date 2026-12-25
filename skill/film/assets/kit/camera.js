/* Camera moves. Each returns what g.cam takes, so they can be put together: g.cam(cams(fly(t, PLACES), live(t), shake(t, hits))).
   chain, through and dive follow recipes of the cinetic skill, (c) 2026 Leonxlnx, MIT licence. */
import { clamp, ex, inOut, lerp, smooth } from "./math.js";

/* One smooth curve through all keys: [[time, value], ...]. It never overshoots, rests at both ends and wherever two neighbours are equal, and keeps its speed through every other key. With rest: false it is already moving at its first key and still moving at its last, as a camera is that rolls before and after the cut. */
export const chain = (t, K, { rest = true } = {}) => {
  const n = K.length - 1;
  if (t <= K[0][0]) return K[0][1];
  if (t >= K[n][0]) return K[n][1];
  const i = K.findIndex(([at]) => t < at) - 1,
    h = j => K[j + 1][0] - K[j][0],
    s = j => (K[j + 1][1] - K[j][1]) / h(j);
  const m = j => {
    if (j === 0 || j === n) return rest ? 0 : s(j && n - 1);
    const a = s(j - 1),
      b = s(j),
      p = h(j - 1),
      q = h(j);
    return a * b <= 0 ? 0 : (3 * (p + q)) / ((2 * q + p) / a + (q + 2 * p) / b);
  };
  const d = h(i),
    u = (t - K[i][0]) / d,
    v = 1 - u;
  return v * v * ((1 + 2 * u) * K[i][1] + u * d * m(i)) + u * u * ((3 - 2 * u) * K[i + 1][1] - v * d * m(i + 1));
};
/* A flight that rests at every place: [[time, { x, y, zoom, z, rx, ry, rz }], [time, place, ease], ...]. Zoom runs by ratio, and while it changes one point of the frame stays still, so the eye has something to hold. */
export const fly = (t, K, ease = inOut) => {
  if (t <= K[0][0]) return K[0][1];
  const i = K.findIndex(([at]) => t < at);
  if (i < 0) return K.at(-1)[1];
  const [t0, a] = K[i - 1],
    [t1, b, e = ease] = K[i],
    p = e((t - t0) / (t1 - t0)),
    z0 = a.zoom ?? 1,
    z1 = b.zoom ?? 1,
    zoom = ex(z0, z1, p),
    u = Math.abs(Math.log(z1 / z0)) < 0.02 ? p : (1 / zoom - 1 / z0) / (1 / z1 - 1 / z0),
    at = (k, q) => lerp(a[k] ?? 0, b[k] ?? 0, q);
  return { x: at("x", u), y: at("y", u), zoom, z: at("z", p), rx: at("rx", p), ry: at("ry", p), rz: at("rz", p) };
};
/* What a held camera does: a push of `push` a second and a drift too small to notice. It starts from rest at `from`. */
export const live = (t, { from = 0, push = 0.012, sway = 1, seed = 0 } = {}) => {
  const s = Math.max(0, t - from),
    k = sway * (1 - (1 + 3 * s) * Math.exp(-3 * s)),
    w = (period, j) => Math.sin((s / period + ((seed * 0.37 + j * 0.61) % 1)) * 2 * Math.PI);
  return {
    x: k * (3.5 * w(9.3, 0) + 1.5 * w(5.1, 1)),
    y: k * (2.1 * w(10.7, 2) + 0.9 * w(6.3, 3)),
    rz: k * 0.002 * w(11.3, 4),
    zoom: Math.exp(push * (s - (1 - Math.exp(-3 * s)) / 3)),
  };
};
/* Several cameras as one: places and angles add up, zooms multiply. */
export const cams = (...L) =>
  L.filter(Boolean).reduce(
    (s, c) => {
      for (const k of ["x", "y", "z", "rx", "ry", "rz"]) s[k] += c[k] ?? 0;
      s.zoom *= c.zoom ?? 1;
      return s;
    },
    { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, zoom: 1 },
  );

const STEPS = Array.from({ length: 48 }, (_, k) => Math.exp(-0.47 * (k + 1) ** 0.76)).reduce(
    (s, v) => [...s, s.at(-1) + v],
    [0],
  ),
  WAY = STEPS.at(-1);
/* Speed that runs through a hard cut, for both sides at once: how far the old shot has gone before `at`, and how far the new one still is from its place after it.
   v is the speed on the cut for each 1/60 s. x: through(t, 4.2, 90) is a strong push to the side, zoom: Math.exp(through(t, 4.2, 0.07)) a push in.
   The shots travel 2.8 v and 3.3 v, so draw their grounds that much wider than the frame, and name the cut in the film's `cuts`. */
export const through = (t, at, v) => {
  const n = (t - at) * 60;
  if (n >= 0) return -0.7 * v * (0.4 ** n + (0.4 / 0.11) * 0.89 ** n);
  const k = Math.min(-n, STEPS.length - 1),
    i = Math.min(Math.floor(k), STEPS.length - 2);
  return v * (WAY - lerp(STEPS[i], STEPS[i + 1], k - i));
};

/* How much a window of w x h with corners r has to grow until no corner of it shows in a frame of W x H. */
export const cover = (W, H, w, h, r = 0) => {
  const q = Math.min(r, w / 2, h / 2),
    a = w / 2 - q,
    b = h / 2 - q,
    s = Math.max(W / w, H / h),
    X = W / 2 - a * s,
    Y = H / 2 - b * s;
  if (X <= 0 || Y <= 0 || X * X + Y * Y <= (q * s) ** 2) return s * 1.002;
  const A = a * a + b * b - q * q,
    B = a * W + b * H,
    C = (W * W + H * H) / 4;
  return (1.002 * 2 * C) / (B + Math.sqrt(Math.max(0, B * B - 4 * A * C)));
};
/* Flies into a window until it is the frame. p runs from 0 to 1; win is { x, y, w, h, r } in the units of `outside`. The world inside grows less than its window, so it feels farther away, and the old one goes out of focus.
   Give the window of the old scene the ground colour of the new one, or a halo of it shows at the edge. */
export function dive(g, p, win, outside, inside, { from, soft = 30 } = {}) {
  if (p >= 1) return inside();
  const { W, H } = g,
    S = cover(W, H, win.w, win.h, win.r),
    s = S ** p,
    x = lerp(win.x, 0, p),
    y = lerp(win.y, 0, p),
    w = win.w * s,
    h = win.h * s,
    f = soft * smooth(0.08, 0.6, p);
  const old = () => g.group({ x: x - win.x * s, y: y - win.y * s, s }, outside);
  if (f > 0.5) {
    const m = 4 * soft;
    g.box({ w: W + m, h: H + m, tex: g.layer("dive", old, { w: W + m, h: H + m }), soften: f });
  } else old();
  const near = Math.max(
    ex(from ?? Math.min(1, 2.2 * Math.max(win.w / W, win.h / H)), 1, p),
    clamp(w / W),
    clamp(h / H),
  );
  g.clip([x, y, w, h, (win.r ?? 0) * s, 0], () => g.group({ x, y, s: near }, inside));
}
