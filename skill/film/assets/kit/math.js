/* Time curves, seeded randomness and colour. Everything here is a pure function. */
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const inv = (a, b, x) => clamp((x - a) / (b - a));
export const smooth = (a, b, x) => (t => t * t * t * (t * (t * 6 - 15) + 10))(inv(a, b, x));
/* Size, distance and zoom feel even when they change by a ratio, not by an amount. */
export const ex = (a, b, t) => a * (b / a) ** t;

export const outC = t => 1 - (1 - clamp(t)) ** 3;
export const outQ = t => 1 - (1 - clamp(t)) ** 5;
export const outX = t => (t >= 1 ? 1 : 1 - 2 ** (-10 * clamp(t)));
export const inC = t => clamp(t) ** 3;
export const inQ = t => clamp(t) ** 5;
export const inX = t => (t <= 0 ? 0 : 2 ** (10 * clamp(t) - 10));
export const inOut = t => (u => (u < 0.5 ? 16 * u ** 5 : 1 - (-2 * u + 2) ** 5 / 2))(clamp(t));
export const inOutS = t => (u => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2))(clamp(t));
/* Overshoots its end by about `s` tenths before it settles. */
export const back = (t, s = 1.7) => (u => 1 + (s + 1) * (u - 1) ** 3 + s * (u - 1) ** 2)(clamp(t));
export const bounce = t => {
  const u = clamp(t),
    n = 7.5625,
    d = 2.75;
  if (u < 1 / d) return n * u * u;
  if (u < 2 / d) return n * (u - 1.5 / d) ** 2 + 0.75;
  if (u < 2.5 / d) return n * (u - 2.25 / d) ** 2 + 0.9375;
  return n * (u - 2.625 / d) ** 2 + 0.984375;
};
/* The CSS curve, for matching a product's own motion token. */
export const bezier = (x1, y1, x2, y2) => {
  const c = (a, b, s) => ((1 - 3 * b + 3 * a) * s + (3 * b - 6 * a)) * s * s + 3 * a * s;
  return t => {
    const x = clamp(t);
    let lo = 0,
      hi = 1,
      s = x;
    for (let i = 0; i < 24; i++) {
      const v = c(x1, x2, s);
      if (v < x) lo = s;
      else hi = s;
      s = (lo + hi) / 2;
    }
    return c(y1, y2, s);
  };
};
/* Four curves measured on films whose text moves well. settle arrives at full speed and takes its time to rest; leave is the same curve backwards.
   Let one thing leave and the next settle from the same moment, along the same axis, and a hard cut reads as one gesture.
   surge makes room in a line: it is fastest at 0.6 of its time, which is when the new word should appear. snap covers half its way in one frame. */
export const settle = bezier(0.05, 0.95, 0.25, 0.985),
  leave = bezier(0.75, 0.015, 0.95, 0.05),
  surge = bezier(1, 0.28, 0.23, 0.92),
  snap = bezier(1, 0, 0, 1);
/* A spring in seconds: k is how fast it settles, w how fast it swings. 0 at t = 0, 1 at rest, a small overshoot between. */
export const spring = (t, k = 9, w = 11) =>
  t <= 0 ? 0 : 1 - Math.exp(-k * t) * (Math.cos(w * t) + (k / w) * Math.sin(w * t));
/* A hit that dies away: 1 at t = 0. */
export const decay = (t, k = 6) => (t < 0 ? 0 : Math.exp(-k * t));
/* 0 to 1 to 0 across a to b, with ramps of f and h seconds. */
export const on = (t, a, b, f = 0.25, h = f) => smooth(a, a + f, t) * (1 - smooth(b - h, b, t));
/* Keyframes: [[time, value], ...] with one ease between neighbours, or [time, value, ease] for the move that arrives there. */
export const keys = (t, K, ease = inOutS) => {
  if (t <= K[0][0]) return K[0][1];
  for (let i = 1; i < K.length; i++)
    if (t < K[i][0]) return lerp(K[i - 1][1], K[i][1], (K[i][2] ?? ease)((t - K[i - 1][0]) / (K[i][0] - K[i - 1][0])));
  return K.at(-1)[1];
};

export const rng = seed => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/* A fixed random number for item i, channel k. */
export const rnd = (i, k = 0) => rng((i * 7919 + k * 104729 + 17) | 0)();
/* Smooth noise along x, from -1 to 1. */
export const wob = (x, k = 0) =>
  ((i, u) => lerp(rnd(i, k), rnd(i + 1, k), u * u * (3 - 2 * u)) * 2 - 1)(Math.floor(x), x - Math.floor(x));
/* Camera shake: position and roll that die away after each hit. hits is [[time, strength], ...]. */
export const shake = (t, hits, { k = 7, rate = 17 } = {}) =>
  hits.reduce(
    (s, [at, a], i) =>
      (e => ({
        x: s.x + e * wob(t * rate, i * 3 + 1),
        y: s.y + e * wob(t * rate, i * 3 + 2),
        rz: s.rz + e * 0.0009 * wob(t * rate, i * 3 + 3),
      }))(t < at ? 0 : a * Math.exp(-k * (t - at))),
    { x: 0, y: 0, rz: 0 },
  );
export const halton = (i, b) => {
  let f = 1,
    x = 0;
  while (i > 0) {
    f /= b;
    x += f * (i % b);
    i = Math.floor(i / b);
  }
  return x;
};

const HEX = {};
/* '#rrggbb' or [r, g, b]; numbers above 1 are light sources and spill into the bloom. */
export const rgb = c => (Array.isArray(c) ? c : (HEX[c] ??= [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255)));
export const hot = (c, k) => rgb(c).map(v => v * k);
export const mix = (a, b, t) => ((p, q) => p.map((v, i) => lerp(v, q[i], t)))(rgb(a), rgb(b));
const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
  gam = v => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export const toLinear = c => rgb(c).map(lin);
const lab = c => {
  const [r, g, b] = toLinear(c),
    l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};
/* Mixes through OKLab, so two bright colours never pass through mud. */
export const blend = (a, b, t) => {
  const p = lab(a),
    q = lab(b),
    [L, A, B] = p.map((v, i) => lerp(v, q[i], t)),
    l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3,
    m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3,
    s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map(v => clamp(gam(Math.max(0, v))));
};
/* A colour from a list of stops, t from 0 to 1. */
export const ramp = (stops, t) => {
  const u = clamp(t) * (stops.length - 1),
    i = Math.min(stops.length - 2, Math.floor(u));
  return blend(stops[i], stops[i + 1], u - i);
};
