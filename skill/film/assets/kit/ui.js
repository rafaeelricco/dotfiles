/* Pieces of interface and graphics for product and app films, drawn with the stage so they stay sharp at any size.
   A piece is (g, t, options). It draws around its own middle in the points of a real interface: put it in g.group({ x, y, s }).
   t is seconds, and every moment in the options is on the same clock. Every piece takes `theme`.
   A value that changes is a number or a list of moves [[time, value], ...]. The first of them is where it starts, whatever its time: [[0, 0], [1.5, 1]] is 0 until 1.5.
   A press is a time or a list, and each entry of the list is a time or, when it is held, [down, up]: 1.2, [1.2, 3], [[1.2, 2.5], 3].
   Other files of the kit have a glide, a follow and a swap too, so import this one whole: import * as U from 'kit/ui.js'. */
import { blend, clamp, inC, inOutS, lerp, outC, rnd, smooth, spring, toLinear } from "./math.js";
import { PAINTS } from "./paint.js";
import { cover } from "./footage.js";
import { plate } from "./stage.js";
import { capHeight, layout, put as stamp, spell, width } from "./type.js";

/* Neutral colours for an interface on a light ground. A product's own take their place. */
export const LIGHT = {
  ink: "#1a1a1a",
  quiet: "#737373",
  paper: "#f5f5f5",
  raised: "#ffffff",
  line: "#e2e2e2",
  accent: "#1a1a1a",
  onAccent: "#ffffff",
  good: "#1f9254",
  bad: "#d4392e",
};
/* The same on a dark ground. */
export const DARK = {
  ink: "#f5f5f5",
  quiet: "#999999",
  paper: "#0e0e0e",
  raised: "#1b1b1b",
  line: "#303030",
  accent: "#f5f5f5",
  onAccent: "#111111",
  good: "#3ccb7f",
  bad: "#ff6155",
};
let NOW = LIGHT,
  begun = false;
/* The colours of the film, set once before it is returned. Inside a scene they would leak into the frames drawn after it: use themed there. */
export const useTheme = c => {
  if (begun)
    throw new Error(
      "useTheme was called while a frame is drawn: call it before the film is returned, or use themed(colours, () => ...) in the scene",
    );
  NOW = { ...NOW, ...c };
};
/* Other colours for everything drawn inside f. */
export const themed = (c, f) => {
  const was = NOW;
  NOW = { ...NOW, ...c };
  const r = f(NOW);
  NOW = was;
  return r;
};
const piece =
  f =>
  (g, t, o = {}) => {
    begun = true;
    return o.theme ? themed(o.theme, c => f(g, t, c, o)) : f(g, t, NOW, o);
  };
const kept = new Map(),
  once = (k, f) => {
    let v = kept.get(k);
    if (v === undefined) kept.set(k, (v = f()));
    return v;
  };
const night = c => toLinear(c.paper)[1] < 0.2;
/* The surface with a little of the ink in it: tracks, hovered rows, keys. */
const tone = (c, k) => blend(c.raised, c.ink, k);
/* How much of a colour to lay over a thing: light is mixed by amount, so a thin veil of white shows as much as a thick one of black. */
const veil = (fill, k) => (toLinear(fill)[1] > 0.35 ? k * 0.38 : k);
/* A corner inside a corner shares its centre. */
const nest = (r, gap) => Math.max(2, r - gap);
/* The light is above: the higher a thing floats, the wider and lower its shadow. Blur rounds corners, so a rounder box hidden under the thing casts it. */
const cast = (g, c, w, h, r, blur, k = 0.2, fill = c.raised) =>
  g.box({
    w,
    h,
    r: Math.max(r, blur * 0.8),
    fill,
    sh: night(c) ? Math.min(0.9, k * 3) : k,
    sb: blur,
    so: blur * 0.42,
    sc: "#000000",
  });

/* Where a value is at t. Springs add up, so a move that starts before the last one has settled carries its speed along. */
export const follow = (t, v, k = 13, w = 11) =>
  Array.isArray(v) ? v.reduce((s, [at, x], i) => (i ? s + (x - v[i - 1][1]) * spring(t - at, k, w) : x), 0) : v;
const moves = v => (Array.isArray(v) ? v : [[-1e9, v]]),
  latest = (t, v) =>
    Math.max(
      0,
      moves(v).findLastIndex(([at]) => t >= at),
    );
const presses = p =>
  (p === undefined ? []
  : Array.isArray(p) ? p
  : [p]
  ).map(q => (Array.isArray(q) ? q : [q, q + 0.12]));
/* How far down a press is: 1 at the bottom, a touch below 0 as it springs back. */
export const held = (t, press) =>
  presses(press).reduce((s, [a, b]) => (t < a ? s : s + outC((t - a) / 0.09) - spring(t - b, 15, 15)), 0);
/* The way a hand covers a distance: off quickly, then a long careful approach. */
export const hand = u => smooth(0, 1, clamp(u) ** 0.72);
/* The two ends of a thing that slides from place to place. The end in front goes first and pulls the other along, so it stretches on the way. */
const slide = (t, v, ends, lo = -Infinity, hi = Infinity) => {
  const V = moves(v);
  let [a, b] = ends(V[0][1]);
  for (let i = 1; i < V.length; i++) {
    const [p, q] = ends(V[i - 1][1]),
      [x, y] = ends(V[i][1]),
      u = t - V[i][0],
      quick = spring(u, 20, 15),
      slow = spring(u, 13, 9);
    a += (x - p) * (x > p ? slow : quick);
    b += (y - q) * (y > q ? quick : slow);
  }
  return [Math.max(lo, a), Math.min(hi, b)];
};
/* Something that changes for something else: the old one has left before the new one comes, so they are never seen across each other. */
const swap = (t, v, draw) => {
  const V = moves(v),
    i = latest(t, v),
    u = j => (j ? t - V[j][0] : 9),
    a = j => clamp((u(j) - 0.1) / 0.1),
    y = j => 9 * (1 - spring(u(j) - 0.1, 17, 14));
  if (u(i) < 0.1) draw(V[i - 1][1], a(i - 1) * (1 - clamp(u(i) / 0.08)), y(i - 1) - 7 * inC(u(i) / 0.08));
  else draw(V[i][1], a(i), y(i));
};

/* Frame pixels per unit at this place, to choose how finely a picture is drawn. */
const scale = g => {
  begun = true;
  const [x, y] = g.project(0, 0),
    [a, b] = g.project(10, 0),
    [c, d] = g.project(0, 10);
  return Math.max(Math.hypot(a - x, b - y), Math.hypot(c - x, d - y)) / 10;
};
const face = (size, weight) => ({
  weight,
  track:
    size > 30 ? -0.028
    : size > 15 ? -0.012
    : 0,
});
/* Where light is mixed, light letters on dark spread and dark ones on light shrink, more so the fewer pixels they have. So they are drawn with another weight of the font, by amounts measured against the same words in a browser. What lies behind them is guessed from the colour. */
const heft = (weight, px, fill) => {
  const c = NOW,
    l = toLinear(fill)[1],
    under = toLinear(
      fill === c.onAccent ? c.accent
      : fill === c.paper ? c.ink
      : c.paper,
    )[1];
  return l > under ?
      weight - (3100 * Math.max(0, 1 - 1.1 * Math.sqrt(under))) / px ** 0.85
    : weight + (2500 * Math.max(0, 1 - 1.6 * l)) / px ** 0.92;
};
/* The other weight takes the room of the plain one, so words stand and break at the same places on light and on dark. */
const weigh = (q, to) => {
  const weight = clamp(Math.round(to / 10) * 10, 100, 900),
    n = [...q.s].length - 1,
    spare = q.w - width(q.s, q.size, { ...q.font, weight });
  return {
    ...q,
    x: n ? q.x : q.x + spare / 2,
    font: { ...q.font, weight, track: q.font.track + (n ? spare / n / q.size : 0) },
  };
};
const put = (g, q, pose, o, to = heft(q.font.weight, q.size * o.res, o.fill)) => stamp(g, weigh(q, to), pose, o);
const wide = (s, size, weight = 500) => width(s, size, face(size, weight));
const cutTo = (s, size, weight, max) => {
  if (wide(s, size, weight) <= max) return s;
  let n = s.length;
  while (n > 1 && wide(`${s.slice(0, n).trimEnd()}…`, size, weight) > max) n--;
  return `${s.slice(0, n).trimEnd()}…`;
};
/* Words placed by the middle of their capitals, so labels in a row share a baseline whatever their letters. align 0, .5 or 1.
   max breaks lines, cut ends a line that is too long with dots. */
export const text = (
  g,
  s,
  x,
  y,
  size,
  { weight = 500, align = 0, fill = NOW.ink, max, lh = 1.32, cut, pose = {}, ...o } = {},
) => {
  const L = lay(cut ? cutTo(String(s), size, weight, cut) : s, x, y, size, { weight, align, max, lh }),
    res = scale(g);
  for (const q of L.words) put(g, q, pose, { fill, res, ...o });
  return L;
};
/* A word wider than a line starts one of its own and goes on in the next. */
const chop = (s, size, weight, max) =>
  s.replace(/\S+/g, (w, i) => {
    if (wide(w, size, weight) <= max) return w;
    const L = [""];
    for (const c of w) {
      const l = L.at(-1);
      l && wide(l + c, size, weight) > max ? L.push(c) : (L[L.length - 1] += c);
    }
    return (i && s[i - 1] !== "\n" ? "\n" : "") + L.join("\n");
  });
const broken = (s, size, weight, max) =>
  layout(chop(s, size, weight, max), { size, font: face(size, weight), max }).words.reduce(
    (o, q, i, W) => o + ("\n".repeat(q.line - (W[i - 1]?.line ?? 0)) || (i ? " " : "")) + q.s,
    "",
  );
const lay = (s, x, y, size, { weight = 500, align = 0, max, lh = 1.32 } = {}) => {
  const font = face(size, weight),
    L = layout(
      typeof s === "number" ? String(s)
      : max && typeof s === "string" ? broken(s, size, weight, max)
      : s,
      { size, font, x, y, align, lh, max: typeof s === "string" ? undefined : max },
    ),
    d = L.words.length ? capHeight(size, font) / 2 - L.words[0].mid : 0;
  return { ...L, words: L.words.map(q => ({ ...q, y: q.y + d })) };
};

const whole = font => layout("0", { font }).words[0].font;
/* One string from its left edge x, with the middle of its capitals at y. */
const set = (g, s, x, y, size, font, pose, o) => {
  const up = capHeight(size, font);
  put(g, { s, x, y: y + up / 2, w: width(s, size, font), mid: up / 2, size, font, i: 0 }, pose, o);
};

/* A number whose wheels roll. A new first digit makes room as it comes, so nothing beside it jumps. unit follows it, smaller.
   At rest each digit has its own width. even: 1 gives all the same, for a number that runs too fast to be read. For a number in a film's own lettering, with a gradient or a glow, take digits from type.js. */
export const number = (
  g,
  value,
  x,
  y,
  size,
  {
    weight = 600,
    align = 0.5,
    decimals = 0,
    group = true,
    before = "",
    unit = "",
    fill = NOW.ink,
    quiet = fill,
    unitSize = size,
    even = 0,
    ...o
  } = {},
) => {
  const font = whole(face(size, weight)),
    v = Math.abs(value) * 10 ** decimals,
    up = capHeight(size, font),
    res = scale(g),
    high = up * 1.5,
    wd = d => width(String(d), size, font) + font.track * size,
    cell = Math.max(...DIGITS.map(wd));
  const room = i => (i <= decimals ? 1 : smooth(0, 1, v - 10 ** i + 1)),
    n = Math.max(decimals, Math.floor(Math.log10(v + 1))) + 1,
    dot = width(".", size, font) + size * 0.02,
    sep = width(",", size, font) + size * 0.02,
    mark = i =>
      i === decimals && decimals ? dot
      : group && i > decimals && (i - decimals) % 3 === 0 ? sep * room(i)
      : 0;
  const wheels = Array.from({ length: n }, (_, k) => {
    const i = n - 1 - k,
      p = 10 ** i,
      e = smooth(0.12, 0.88, i ? clamp((v % p) - p + 1) : v % 1),
      d = Math.floor(v / p) % 10,
      first = v < p && i > decimals;
    return { i, d, e, first, w: lerp(first ? wd(1) : lerp(wd(d), wd((d + 1) % 10), e), cell, even) * room(i) };
  });
  const less = value < 0 ? smooth(0, 1, v) : 0,
    sign = less * (width("−", size, font) + size * 0.05),
    pre = before ? width(before, size, font) + size * 0.04 : 0,
    tail = unit ? wide(unit, unitSize, weight) + size * (unit === "%" ? 0.04 : 0.16) : 0,
    all = wheels.reduce((s, q) => s + q.w + mark(q.i), sign + pre + tail);
  let X = x - all * align;
  const left = X,
    at = (s, cx, dy, a, roll) => {
      if (a > 0.01)
        set(
          g,
          s,
          cx - width(s, size, font) / 2,
          y,
          size,
          font,
          { dy, a, ...(roll && { clip: [cx, y, cell * 1.5, up * 1.34, 0, up * 0.13] }) },
          { fill, res, ...o },
        );
    };
  at("−", X + sign / 2 - size * 0.025 * less, 0, less);
  X += sign;
  if (before) at(before, X + (pre - size * 0.04) / 2, 0, 1);
  X += pre;
  for (const { i, d, e, first, w } of wheels) {
    const cx = X + w / 2,
      rolls = e < 1;
    if (!first && rolls) at(String(d), cx, -e * high, 1, e > 0);
    if (e > 0) at(String((d + 1) % 10), cx, (1 - e) * high, room(i), rolls);
    X += w;
    if (mark(i)) {
      at(i === decimals && decimals ? "." : ",", X + mark(i) / 2, 0, i === decimals ? 1 : room(i));
      X += mark(i);
    }
  }
  if (unit)
    text(g, unit, X + tail, y + up / 2 - capHeight(unitSize, font) / 2, unitSize, {
      weight,
      align: 1,
      fill: quiet,
      ...o,
    });
  return { left, right: left + all, w: all };
};
/* A number that runs to its value and comes to rest without passing it. value is a number or moves, of what one of it counts for; the rest as in number. */
export const counter = piece((g, t, c, { value = 0, of = 1, x = 0, y = 0, size = 64, ...o }) => {
  const k = 10 ** (o.decimals ?? 0),
    V = Array.isArray(value) ? value.map(([at, v]) => [at, Math.round(v * of * k) / k]) : value * of,
    f = t => follow(t, V, 8, 0.5);
  return number(g, f(t), x, y, size, { even: smooth(1, 10, Math.abs(f(t + 0.01) - f(t)) * 100 * k), ...o });
});

/* Words with a number that runs in them: every digit takes the same room, so the rest does not tremble. */
const DIGITS = [..."0123456789"],
  pieces = s => s.match(/\d|\D+/g) ?? [],
  roomOf = (q, size, weight) =>
    /\d/.test(q) ?
      once(`d${size}|${weight}`, () => Math.max(...DIGITS.map(d => wide(d, size, weight))))
    : wide(q, size, weight);
const running = (g, s, x, y, size, { weight = 600, align = 0.5, fill = NOW.ink } = {}) => {
  const font = whole(face(size, weight)),
    o = { fill, res: scale(g) };
  let X = x - align * runs(s, size, weight);
  for (const q of pieces(s)) {
    const w = roomOf(q, size, weight);
    set(g, q, X + (/\d/.test(q) ? (w - width(q, size, font)) / 2 : 0), y, size, font, {}, o);
    X += w;
  }
};
const runs = (s, size, weight = 600) => pieces(s).reduce((sum, q) => sum + roomOf(q, size, weight), 0);

/* A 24 by 24 grid. What stands after the bar is cut out of the icon when it is filled. */
export const ICONS = {
  arrow: "M4.5 12H19.5M13 5.5L19.5 12L13 18.5",
  chevron: "M9.25 5.5L15.75 12L9.25 18.5",
  plus: "M12 4.75V19.25M4.75 12H19.25",
  check: "M4.5 12.75L9.5 17.75L19.5 6.75",
  cross: "M6 6L18 18M18 6L6 18",
  search: "M17.25 10.75A6.5 6.5 0 1 1 4.25 10.75A6.5 6.5 0 1 1 17.25 10.75ZM15.5 15.5L20 20",
  heart:
    "M12 20C9.2 18.3 3.25 14.3 3.25 8.95C3.25 6.2 5.35 4.25 7.8 4.25C9.55 4.25 11.1 5.2 12 6.75C12.9 5.2 14.45 4.25 16.2 4.25C18.65 4.25 20.75 6.2 20.75 8.95C20.75 14.3 14.8 18.3 12 20Z",
  star: "M12 3.4L14.56 9.18L20.84 9.83L16.14 14.04L17.47 20.22L12 17.05L6.53 20.22L7.86 14.04L3.16 9.83L9.44 9.18Z",
  bell: "M6 10.25A6 6 0 0 1 18 10.25C18 13.9 18.9 15.3 19.7 16.1C20.3 16.7 19.9 17.75 19 17.75H5C4.1 17.75 3.7 16.7 4.3 16.1C5.1 15.3 6 13.9 6 10.25ZM10 20.6C10.55 21.1 11.25 21.35 12 21.35C12.75 21.35 13.45 21.1 14 20.6",
  play: "M7.5 5.9C7.5 4.75 8.75 4.05 9.7 4.65L19 10.75C19.9 11.35 19.9 12.65 19 13.25L9.7 19.35C8.75 19.95 7.5 19.25 7.5 18.1Z",
  pause:
    "M7.9 5.25A.65 .65 0 0 1 8.55 4.6H8.7A.65 .65 0 0 1 9.35 5.25V18.75A.65 .65 0 0 1 8.7 19.4H8.55A.65 .65 0 0 1 7.9 18.75ZM14.65 5.25A.65 .65 0 0 1 15.3 4.6H15.45A.65 .65 0 0 1 16.1 5.25V18.75A.65 .65 0 0 1 15.45 19.4H15.3A.65 .65 0 0 1 14.65 18.75Z",
  mic: "M12 3A3.5 3.5 0 0 0 8.5 6.5V11.5A3.5 3.5 0 0 0 15.5 11.5V6.5A3.5 3.5 0 0 0 12 3ZM5.25 11.25A6.75 6.75 0 0 0 18.75 11.25M12 18V21.25",
  camera:
    "M5 7.25H6.6C7.25 7.25 7.85 6.9 8.2 6.35L8.8 5.4C9.15 4.85 9.75 4.5 10.4 4.5H13.6C14.25 4.5 14.85 4.85 15.2 5.4L15.8 6.35C16.15 6.9 16.75 7.25 17.4 7.25H19A2.25 2.25 0 0 1 21.25 9.5V17.25A2.25 2.25 0 0 1 19 19.5H5A2.25 2.25 0 0 1 2.75 17.25V9.5A2.25 2.25 0 0 1 5 7.25Z|M15.5 13A3.5 3.5 0 1 1 8.5 13A3.5 3.5 0 1 1 15.5 13Z",
  flame:
    "M12 21.25C15.9 21.25 18.75 18.5 18.75 14.7C18.75 11.2 16.4 9.4 14.9 7.1C14 5.7 13.6 4.3 13.6 2.75C10.7 3.9 8.8 6.6 9 9.8C9.05 10.6 8.2 11 7.65 10.45C7.2 10 6.95 9.45 6.85 8.8C5.8 10.4 5.25 12.4 5.25 14.7C5.25 18.5 8.1 21.25 12 21.25Z",
  dumbbell:
    "M6.2 6.25H7.3A1.3 1.3 0 0 1 8.6 7.55V16.45A1.3 1.3 0 0 1 7.3 17.75H6.2A1.3 1.3 0 0 1 4.9 16.45V7.55A1.3 1.3 0 0 1 6.2 6.25ZM16.7 6.25H17.8A1.3 1.3 0 0 1 19.1 7.55V16.45A1.3 1.3 0 0 1 17.8 17.75H16.7A1.3 1.3 0 0 1 15.4 16.45V7.55A1.3 1.3 0 0 1 16.7 6.25ZM8.6 12H15.4M2.5 10V14M21.5 10V14",
  apple:
    "M12 7.4C10.9 6.7 9.7 6.35 8.5 6.35C5.6 6.35 3.75 8.7 3.75 12C3.75 16.4 6.3 20.9 9.2 20.9C10.3 20.9 11 20.4 12 20.4C13 20.4 13.7 20.9 14.8 20.9C17.7 20.9 20.25 16.4 20.25 12C20.25 8.7 18.4 6.35 15.5 6.35C14.3 6.35 13.1 6.7 12 7.4ZM12 7.4C12 5.4 13 3.75 15 3",
  clock: "M20.75 12A8.75 8.75 0 1 1 3.25 12A8.75 8.75 0 1 1 20.75 12Z|M12 7.25V12L15 14",
  calendar:
    "M6 5H18A2.75 2.75 0 0 1 20.75 7.75V17.5A2.75 2.75 0 0 1 18 20.25H6A2.75 2.75 0 0 1 3.25 17.5V7.75A2.75 2.75 0 0 1 6 5ZM8 2.9V5M16 2.9V5|M3.5 9.9H20.5",
  chart: "M5 13.5V19.5M12 4.5V19.5M19 9.5V19.5",
  chat: "M12 3.75C17.1 3.75 21 7.1 21 11.4C21 15.7 17.1 19.05 12 19.05C10.9 19.05 9.9 18.9 8.9 18.6L5.4 20.2C4.9 20.4 4.4 20 4.5 19.5L5 16.3C3.75 15 3 13.3 3 11.4C3 7.1 6.9 3.75 12 3.75Z",
  lock: "M7 10.5H17A2.25 2.25 0 0 1 19.25 12.75V18.25A2.25 2.25 0 0 1 17 20.5H7A2.25 2.25 0 0 1 4.75 18.25V12.75A2.25 2.25 0 0 1 7 10.5ZM8 10.5V7.25A4 4 0 0 1 16 7.25V10.5|M12 14.5V16.5",
  gear: "M10.16 5.35L10.5 3.02A9.1 9.1 0 0 1 13.5 3.02L13.84 5.35A6.9 6.9 0 0 1 15.4 5.99L17.28 4.59A9.1 9.1 0 0 1 19.41 6.72L18.01 8.6A6.9 6.9 0 0 1 18.65 10.16L20.98 10.5A9.1 9.1 0 0 1 20.98 13.5L18.65 13.84A6.9 6.9 0 0 1 18.01 15.4L19.41 17.28A9.1 9.1 0 0 1 17.28 19.41L15.4 18.01A6.9 6.9 0 0 1 13.84 18.65L13.5 20.98A9.1 9.1 0 0 1 10.5 20.98L10.16 18.65A6.9 6.9 0 0 1 8.6 18.01L6.72 19.41A9.1 9.1 0 0 1 4.59 17.28L5.99 15.4A6.9 6.9 0 0 1 5.35 13.84L3.02 13.5A9.1 9.1 0 0 1 3.02 10.5L5.35 10.16A6.9 6.9 0 0 1 5.99 8.6L4.59 6.72A9.1 9.1 0 0 1 6.72 4.59L8.6 5.99A6.9 6.9 0 0 1 10.16 5.35Z|M15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12Z",
  home: "M4 10.6C4 9.85 4.35 9.15 4.9 8.7L10.45 4.1C11.35 3.35 12.65 3.35 13.55 4.1L19.1 8.7C19.65 9.15 20 9.85 20 10.6V17.75A2.5 2.5 0 0 1 17.5 20.25H6.5A2.5 2.5 0 0 1 4 17.75Z|M9.5 20.25V15.75C9.5 14.9 10.15 14.25 11 14.25H13C13.85 14.25 14.5 14.9 14.5 15.75V20.25",
  user: "M16 7.75A4 4 0 1 1 8 7.75A4 4 0 1 1 16 7.75ZM6.25 20.25C5.4 20.25 4.75 19.55 4.75 18.7C4.75 16.3 7.7 14.75 12 14.75C16.3 14.75 19.25 16.3 19.25 18.7C19.25 19.55 18.6 20.25 17.75 20.25Z",
  share:
    "M8.75 12A2.75 2.75 0 1 1 3.25 12A2.75 2.75 0 1 1 8.75 12ZM20.75 5.75A2.75 2.75 0 1 1 15.25 5.75A2.75 2.75 0 1 1 20.75 5.75ZM20.75 18.25A2.75 2.75 0 1 1 15.25 18.25A2.75 2.75 0 1 1 20.75 18.25ZM8.45 10.7L15.55 7.05M8.45 13.3L15.55 16.95",
  bolt: "M13.25 3L5 13.4H11.25L10.75 21L19 10.6H12.75Z",
  moon: "M20.25 14.4A8.6 8.6 0 1 1 9.6 3.75A7 7 0 0 0 20.25 14.4Z",
  sun: "M16 12A4 4 0 1 1 8 12A4 4 0 1 1 16 12ZM19.1 12H21.4M17.02 17.02L18.65 18.65M12 19.1V21.4M6.98 17.02L5.35 18.65M4.9 12H2.6M6.98 6.98L5.35 5.35M12 4.9V2.6M17.02 6.98L18.65 5.35",
  drop: "M12 3C9.2 6 5.25 10.4 5.25 14.5A6.75 6.75 0 0 0 18.75 14.5C18.75 10.4 14.8 6 12 3Z",
  pin: "M12 21.25C9.3 18.8 4.75 14.4 4.75 10A7.25 7.25 0 0 1 19.25 10C19.25 14.4 14.7 18.8 12 21.25Z|M14.25 10A2.25 2.25 0 1 1 9.75 10A2.25 2.25 0 1 1 14.25 10Z",
  cmd: "M9 9H15V15H9ZM9 9H6.5A2.5 2.5 0 1 1 9 6.5V9M15 9V6.5A2.5 2.5 0 1 1 17.5 9H15M15 15H17.5A2.5 2.5 0 1 1 15 17.5V15M9 15V17.5A2.5 2.5 0 1 1 6.5 15H9",
  shift: "M12 4.25L4.25 12.25H8.25V18.75H15.75V12.25H19.75Z",
  option: "M3.5 6.5H8.5L15 17.5H20.5M14.5 6.5H20.5",
  enter: "M19 6V11.5A2.5 2.5 0 0 1 16.5 14H5M9.5 9.5L5 14L9.5 18.5",
};
const svg = d => {
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", d);
  return p;
};
/* Each line of a path as points close enough to look curved, and which of them are corners. */
const trace = d =>
  once(`t${d}`, () => {
    const L = d.replace("|", "").split(/(?=[Mm])/),
      all = svg(L.join(""));
    let from = 0;
    return L.map((_, k) => {
      const to = svg(L.slice(0, k + 1).join("")).getTotalLength(),
        n = Math.max(1, Math.ceil((to - from) / 0.25)),
        pts = Array.from({ length: n + 1 }, (_, i) => {
          const q = all.getPointAtLength(from + 1e-3 + ((to - from - 2e-3) * i) / n);
          return [q.x - 12, q.y - 12];
        });
      from = to;
      const turn = i =>
        Math.abs(
          Math.sin(
            Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0])
              - Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]),
          ),
        );
      return { pts, corners: pts.map((_, i) => i).filter(i => i > 0 && i < n && turn(i) > 0.3) };
    });
  });
const drawn = (d, stroke, filled, px) =>
  once(`i${d}|${stroke}|${filled}|${px}`, () =>
    plate(px, px, x => {
      const [shape, details] = d.split("|");
      x.scale(px / 28, px / 28);
      x.translate(2, 2);
      x.lineWidth = stroke;
      x.lineCap = x.lineJoin = "round";
      x.strokeStyle = x.fillStyle = "#fff";
      if (filled && !stroke) return x.fill(new Path2D(d));
      if (filled) for (const q of shape.split(/(?=M)/)) if (/z/i.test(q)) x.fill(new Path2D(q));
      x.stroke(new Path2D(shape));
      if (filled) x.globalCompositeOperation = "destination-out";
      if (details) x.stroke(new Path2D(details));
    }),
  );
/* An icon by name, or any SVG path in a 24 grid. filled fills its closed shapes (with stroke: 0 the path is only filled). p from 0 to 1 draws the lines on. */
export const icon = (
  g,
  name,
  { x = 0, y = 0, size = 24, fill = NOW.ink, stroke = 1.75, filled = false, p, a = 1, s = 1, rz = 0, ...o } = {},
) => {
  const d = ICONS[name] ?? name;
  if (p === undefined || p >= 1) {
    const px = Math.min(1024, 2 ** Math.ceil(Math.log2(Math.max(48, size * s * scale(g) * 1.6)))),
      w = (size * 28) / 24;
    return g.box({ x, y, w, h: w, s, rz, a, tex: drawn(d, stroke, filled, px), mask: true, fill, ...o });
  }
  if (p <= 0) return;
  g.group({ x, y, s: (s * size) / 24, rz, a }, () => {
    const L = trace(d),
      w = stroke + 1 / scale(g);
    L.forEach(({ pts, corners }, i) => {
      const q = clamp(p * (1 + (L.length - 1) * 0.4) - i * 0.4),
        n = pts.length - 1,
        dot = ([X, Y]) => g.box({ x: X, y: Y, w: stroke, h: stroke, r: stroke, fill, ...o }),
        k = Math.min(n - 1, Math.floor(q * n)),
        f = q * n - k;
      if (q <= 0) return;
      if (q * n > 0.2) g.path(pts, { w, fill, trim: [0, q], ...o });
      dot(pts[0]);
      dot([lerp(pts[k][0], pts[k + 1][0], f), lerp(pts[k][1], pts[k + 1][1], f)]);
      for (const j of corners) if (j <= q * n) dot(pts[j]);
    });
  });
};

/* A picture or a piece of footage that covers a rounded box without stretching. zoom from 1 up; pan is the part that shows, 0 to 1 each way. */
export const photo = (g, tex, { w = 320, h = 200, r = 16, zoom = 1, pan, ...o } = {}) => {
  const [W, H] = tex.size ?? [tex.image.width, tex.image.height];
  g.box({ w, h, r, tex, cut: true, crop: cover(W, H, w, h, { zoom, at: pan }), ...o });
};

/* A box with its own radius at each corner, clockwise from the top left, that may fade from its top to its bottom. */
PAINTS.panel = `vec4 paint(vec2 p,vec2 q){vec2 b=hs-2.;float r=p.x<0.?(p.y<0.?k[0]:k[3]):(p.y<0.?k[1]:k[2]),d=sbox(p,b,min(r,min(b.x,b.y))),w=fwidth(p.y)*.6,u=clamp(p.y/b.y*.5+.5,0.,1.);return vec4(mix(c[0],c[1],u),(1.-smoothstep(-w,w,d))*mix(k[4],k[5],u));}`;
const panel = (g, { w, h, r, fill, fill2 = fill, top = 1, bottom = 1, ...o }) => {
  if (w > 0.2 && h > 0.2) g.paint("panel", { w: w + 4, h: h + 4, c: [fill, fill2], k: [...r, top, bottom], ...o });
};

/* The body of a device: a slab with a lit metal edge. When it leans, its side shows: the same outline again and again behind the front. keys are its side buttons, [side, y, length]: those on the side in view lie on top of it. */
const slab = (g, w, h, r, deep, body, [rx, ry], blur, keys = []) => {
  const lean = Math.hypot(Math.sin(rx), Math.sin(ry)),
    z = -deep * Math.min(1, lean * 6),
    n = Math.min(72, Math.ceil(-z * lean * scale(g))),
    white = k => blend(body, "#ffffff", k),
    black = k => blend(body, "#000000", k);
  const seen = side => {
    const x = (side * w) / 2,
      [a, b] = g.project(x, 0),
      [p, q] = g.project(x + side, 0),
      [u, v] = g.project(x, 0, z);
    return (p - a) * (u - a) + (q - b) * (v - b) > 0;
  };
  const press = inView => {
    for (const [side, y, l] of keys)
      if (seen(side) === inView)
        g.group({ x: (side * w) / 2, y, z: z / 2 }, () => {
          if (inView)
            for (let i = 0; i < 4; i++)
              g.box({
                x: side * i,
                ry: Math.PI / 2,
                w: -z * 0.36 + (i ? 0 : 2),
                h: l + (i ? 0 : 2),
                r: 7,
                fill: i ? white(0.3) : black(0.7),
                fill2: i ? black(0.12) : black(0.7),
                ang: Math.PI / 2,
              });
          g.box({
            x: side * (inView ? 1 : -0.5),
            z: -z * 0.18,
            w: inView ? 4 : 7,
            h: l,
            r: 2,
            fill: white(0.2),
            fill2: black(0.5),
            ang: side < 0 ? 0 : Math.PI,
          });
        });
  };
  if (blur) g.box({ z, w: w - 2, h: h - 2, r, fill: black(0.5), sh: 0.55, sb: blur, so: blur * 0.62, sc: "#000000" });
  press(false);
  for (let i = n; i > 0; i--) {
    const u = i / n,
      k = 0.5 * Math.exp(-(((u - 0.14) / 0.1) ** 2)) + 0.2 * Math.exp(-(((u - 0.62) / 0.2) ** 2));
    g.box({ z: z * u, w, h, r, fill: white(k), fill2: black(0.25 - k * 0.4), ang: 1.2 });
  }
  press(true);
  g.box({ w, h, r, fill: white(0.12), fill2: black(0.35), ang: 1 });
  g.lum({
    w: w - 3.4,
    h: h - 3.4,
    r: r - 1.7,
    fill: black(0.6),
    edge: white(0.1),
    iw: 3,
    light: "#ffffff",
    L: [w * (-0.45 + ry * 1.6), h * (-0.42 - rx * 1.2), h * 0.62],
    rim: 0.95,
    rw: 1,
    over: 1,
  });
};
/* A thing of many layers fades as one: it is there in some instants of the frame and not in the others, so nothing under its glass shows through. */
const asOne = (g, f) => {
  const a = g.alpha,
    i = g.sub.i % 16,
    k = clamp(a * 16 - (i % 8) * 2 - (i >> 3));
  a >= 1 ? f() : g.group({ a: k / a }, f);
};
/* The light a sheet of glass throws back. It crosses the glass as the glass turns. */
const glare = (g, w, h, r, k, [rx, ry]) => {
  if (k > 0)
    g.clip([0, 0, w, h, r], () => {
      const x = w * (-0.32 + ry * 2.4 + rx * 0.8);
      g.box({ x, rz: 0.46, w: w * 1.5, h: h * 2, fill: "#000000", add: 1, sheen: [0.5, 0.15, 0.017 * k] });
      g.box({ x: x + w * 0.62, rz: 0.46, w: w * 0.5, h: h * 2, fill: "#000000", add: 1, sheen: [0.5, 0.17, 0.01 * k] });
    });
};
const statusBar = (g, y, clock, battery, fill) => {
  text(g, clock, -138, y, 17, { weight: 600, align: 0.5, fill });
  for (let i = 0; i < 4; i++)
    g.box({ x: 102 + i * 5, y: y + 5.8 - (4 + i * 2.6) / 2, w: 3.2, h: 4 + i * 2.6, r: 1, fill });
  for (const r of [10.2, 5.9]) g.arc({ x: 133, y: y + 6, r, w: 2.5, from: -0.126, to: 0.126, cap: 0, fill });
  g.arc({ x: 133, y: y + 6, r: 1.7, w: 3.4, from: -0.126, to: 0.126, cap: 0, fill });
  g.box({ x: 159, y, w: 25, h: 12.6, r: 4, ring: 1.1, fill, a: 0.4 });
  g.box({ x: 173.4, y, w: 1.6, h: 4.4, r: 0.8, fill, a: 0.45 });
  const w = 21 * clamp(battery);
  g.box({ x: 148.5 + w / 2, y, w, h: 8.6, r: 2, fill });
};
/* A phone, h tall in the frame. screen(w, h) draws the app on 393 by 852 points and is cut to the corners of the glass.
   tilt: [back, sideways] turns it, shows its side and moves the light on the glass. bar is the colour of the clock and the home bar. */
export const phone = piece(
  (
    g,
    t,
    c,
    {
      h = 900,
      screen,
      tilt = [0, 0],
      glass = 1,
      body = "#3a3b3f",
      clock = "9:41",
      battery = 0.82,
      bar = c.ink,
      paper = c.paper,
    },
  ) =>
    g.group({ s: h / 878, rx: tilt[0], ry: tilt[1] }, () =>
      asOne(g, () => {
        slab(g, 419, 878, 68, 44, body, tilt, 84, [
          [-1, -258, 32],
          [-1, -186, 62],
          [-1, -108, 62],
          [1, -160, 102],
        ]);
        g.box({ w: 411, h: 870, r: 64, fill: "#040405" });
        g.clip([0, 0, 393, 852, 55], () => {
          g.box({ w: 393, h: 852, fill: paper });
          screen?.(393, 852);
        });
        g.box({ y: -397, w: 124, h: 36, r: 18, fill: "#000000" });
        g.box({ x: 42, y: -397, w: 11, h: 11, r: 5.5, fill: "#14161d", fill2: "#07080b", ang: 1 });
        statusBar(g, -397, clock, battery, bar);
        g.box({ y: 415.5, w: 139, h: 5, r: 2.5, fill: bar });
        glare(g, 411, 870, 64, glass, tilt);
      }),
    ),
);
/* The same for a tablet on its side: 1194 by 834 points, w wide in the frame. */
export const tablet = piece(
  (g, t, c, { w = 1100, screen, tilt = [0, 0], glass = 1, body = "#3a3b3f", bar = c.ink, paper = c.paper }) =>
    g.group({ s: w / 1250, rx: tilt[0], ry: tilt[1] }, () =>
      asOne(g, () => {
        slab(g, 1250, 890, 46, 34, body, tilt, 120);
        g.box({ w: 1242, h: 882, r: 42, fill: "#040405" });
        g.box({ y: -429, w: 7, h: 7, r: 3.5, fill: "#15171d" });
        g.clip([0, 0, 1194, 834, 18], () => {
          g.box({ w: 1194, h: 834, fill: paper });
          screen?.(1194, 834);
        });
        g.box({ y: 405, w: 260, h: 5, r: 2.5, fill: bar });
        glare(g, 1242, 882, 42, glass, tilt);
      }),
    ),
);
/* A laptop from the front: 1440 by 900 points, w wide in the frame. open from 0 to 1 lifts the lid. */
export const laptop = piece((g, t, c, { w = 1300, screen, open = 1, glass = 1, body = "#c4c5c9", paper = c.paper }) =>
  g.group({ s: w / 1790, y: -14 }, () =>
    asOne(g, () => {
      const lean = (1 - open) * -1.5;
      g.box({ y: 492, w: 1700, h: 20, r: 10, fill: "#000000", soft: 18, a: 0.5 });
      g.group({ y: 470, rx: lean }, () => {
        g.group({ y: -470 }, () => {
          slab(g, 1484, 946, 34, 12, body, [lean, 0]);
          g.box({ w: 1478, h: 940, r: 31, fill: "#040405" });
          g.box({ y: -461, w: 7, h: 7, r: 3.5, fill: "#15171d" });
          g.clip([0, -4, 1440, 900, 11], () => {
            g.box({ w: 1440, h: 920, fill: paper });
            g.group({ y: -4, a: smooth(0.12, 0.5, open) }, () => screen?.(1440, 900));
          });
          glare(g, 1478, 940, 31, glass, [lean, 0]);
        });
      });
      panel(g, {
        y: 484,
        w: 1790,
        h: 30,
        r: [5, 5, 24, 24],
        fill: blend(body, "#ffffff", 0.45),
        fill2: blend(body, "#000000", 0.32),
      });
      g.box({ y: 470.2, w: 1786, h: 1.4, r: 1, fill: blend(body, "#ffffff", 0.8) });
      panel(g, {
        y: 475.5,
        w: 250,
        h: 13,
        r: [0, 0, 11, 11],
        fill: blend(body, "#000000", 0.3),
        fill2: blend(body, "#000000", 0.12),
      });
    }),
  ),
);
const windowOf = (g, c, { w, h, r, bar, screen, head }) =>
  asOne(g, () => {
    cast(g, c, w, h, r, 90, 0.3);
    g.box({ w, h, r, fill: c.raised });
    g.clip([0, 0, w, h, r], () => {
      g.box({ y: bar / 2, w, h: h - bar, fill: c.paper });
      g.group({ y: bar / 2 }, () => screen?.(w, h - bar));
      g.box({ y: (bar - h) / 2, w, h: bar, fill: c.raised });
      g.box({ y: bar - h / 2 - 0.5, w, h: 1, fill: c.line });
    });
    for (let i = 0; i < 3; i++)
      g.box({ x: 27 + i * 20 - w / 2, y: (bar - h) / 2, w: 12, h: 12, r: 6, fill: tone(c, 0.15) });
    g.group({ y: (bar - h) / 2 }, head);
    g.box({ w, h, r, ring: 1, fill: night(c) ? tone(c, 0.12) : c.line });
  });
/* A window of a desktop app. screen(w, h) draws below its title bar, cut to its corners. */
export const appWindow = piece((g, t, c, { w = 1200, h = 760, r = 14, title = "", screen }) =>
  windowOf(g, c, {
    w,
    h,
    r,
    bar: 44,
    screen,
    head: () => text(g, title, 0, 0, 14, { weight: 600, align: 0.5, cut: w - 240 }),
  }),
);
/* A browser with one tab. loading from 0 to 1 draws the line under the bar. */
export const browser = piece((g, t, c, { w = 1200, h = 760, r = 14, url = "", loading, screen }) =>
  windowOf(g, c, {
    w,
    h,
    r,
    bar: 54,
    screen,
    head: () => {
      const x = -w / 2 + 112,
        f = Math.min(520, w * 0.46, w - 250),
        X = Math.max(0, f / 2 - w / 2 + 160);
      icon(g, "chevron", { x, size: 17, rz: Math.PI, fill: c.quiet });
      icon(g, "chevron", { x: x + 32, size: 17, fill: c.quiet, a: 0.45 });
      icon(g, "share", { x: w / 2 - 66, size: 17, fill: c.quiet });
      icon(g, "plus", { x: w / 2 - 30, size: 18, fill: c.quiet });
      g.box({ x: X, w: f, h: 34, r: 10, fill: tone(c, night(c) ? 0.08 : 0.05) });
      const s = cutTo(url, 14, 500, f - 90),
        q = wide(s, 14);
      icon(g, "lock", { x: X - q / 2 - 8, y: -0.5, size: 13, fill: c.quiet });
      text(g, s, X + 4, 0, 14, { align: 0.5 });
      if (loading > 0 && loading < 1) {
        const l = w * loading;
        g.box({ x: (l - w) / 2, y: 26, w: l, h: 2, fill: c.accent });
      }
    },
  }),
);
/* A card that floats. lift raises it: a number or moves. at brings it in. */
export const card = piece(
  (g, t, c, { w = 320, h = 200, r = 24, at, lift = 0, tilt = [0, 0], fill = c.raised, draw }) => {
    const e = at === undefined ? 1 : spring(t - at, 11, 9),
      up = follow(t, lift);
    if (at !== undefined && t <= at) return;
    g.group(
      {
        y: 40 * (1 - e) - 10 * up,
        s: lerp(0.95, 1, e) * (1 + 0.025 * up),
        rx: tilt[0],
        ry: tilt[1],
        a: at === undefined ? 1 : clamp((t - at) / 0.14),
      },
      () => {
        cast(g, c, w, h, r, 34 + 40 * up, 0.2 + 0.06 * up, fill);
        g.box({ w, h, r, fill, bw: 1, bc: night(c) ? tone(c, 0.09) : c.line });
        draw?.(w, h);
      },
    );
  },
);

/* Words that take another colour where a pill [a, b] lies under them, changed exactly at its ends. */
const dyed = (g, s, x, y, size, [a, b], out, over, o) => {
  const res = scale(g),
    W = fill => heft(o.weight, size * res, fill);
  for (const q of lay(s, x, y, size, o).words) {
    const l = (a - q.x) / q.w,
      r = (b - q.x) / q.w,
      soft = 0.4 / q.w;
    put(
      g,
      q,
      r <= 0 || l >= 1 ? { look: { fill: out } }
      : l <= 0 && r >= 1 ? { look: { fill: over } }
      : l <= 0 ? { split: [r, soft, over], look: { fill: out } }
      : { split: [l, soft, out], look: { fill: over } },
      { res },
      lerp(W(out), W(over), clamp(r) - clamp(l)),
    );
  }
};
/* A wave from a finger, cut to the shape it runs through. */
const ripple = (g, t, press, w, h, r, [x, y], fill) => {
  for (const [a] of presses(press)) {
    const u = t - a;
    if (u > 0 && u < 0.7) {
      const d = 2 * Math.hypot(w / 2 + Math.abs(x), h / 2 + Math.abs(y)) * outC(u / 0.48);
      g.clip([0, 0, w, h, r], () =>
        g.box({ x, y, w: d, h: d, r: d / 2, soft: 3, fill, a: veil(fill, 0.14) * (1 - smooth(0.12, 0.66, u)) }),
      );
    }
  }
};
/* A button. kind: solid, soft, line or bare. It sinks under a press, lets a wave out from `spot` and springs back.
   busy: [from, to] closes it to a turning ring and then a tick; done is the label it opens with again. */
export const button = piece(
  (
    g,
    t,
    c,
    {
      label = "",
      icon: pic,
      w,
      h = 50,
      r = h * 0.32,
      size = h * 0.34,
      kind = "solid",
      fill = c.accent,
      on = c.onAccent,
      press,
      spot = [0, 0],
      busy,
      done,
      weight = 600,
    },
  ) => {
    const own = s => w ?? (s ? wide(s, size, weight) + h * 0.9 : h) + (pic && s ? size * 1.6 : 0),
      d = held(t, press),
      shut = busy ? spring(t - busy[0], 13, 11) * (done === undefined ? 1 : 1 - spring(t - busy[1] - 0.5, 13, 11)) : 0,
      after = busy && t > busy[1] + 0.4 ? (done ?? "") : label;
    const W = Math.max(h * 0.98, lerp(own(after), h, shut)),
      R = lerp(r, h / 2, clamp(shut)),
      ink = kind === "solid" ? on : c.ink,
      a = 1 - smooth(0, 0.3, shut);
    g.group({ sx: 1 - 0.03 * d * Math.min(1, 200 / W), sy: 1 - 0.055 * d }, () => {
      if (kind === "solid") {
        cast(g, c, W, h, R, 16 - 8 * d, 0.24 - 0.12 * d, fill);
        g.box({
          w: W,
          h,
          r: R,
          fill: blend(blend(fill, "#ffffff", 0.13), "#000000", 0.07 * clamp(d)),
          fill2: blend(fill, "#000000", 0.05 + 0.07 * clamp(d)),
          ang: Math.PI / 2,
          bw: 1,
          bc: blend(fill, "#ffffff", 0.16),
        });
      } else if (kind !== "bare")
        g.box({
          w: W,
          h,
          r: R,
          fill: kind === "soft" ? tone(c, 0.07 + 0.05 * clamp(d)) : blend(c.raised, c.ink, 0.05 * clamp(d)),
          bw: kind === "line" ? 1.2 : 0,
          bc: c.line,
        });
      ripple(g, t, press, W, h, R, spot, ink);
      if (a > 0)
        g.group({ a }, () => {
          const q = pic && !(busy && t > busy[1]) ? size * 1.24 : 0,
            said = w && after ? cutTo(after, size, weight, w - h * 0.5 - q * 1.35) : after,
            l = said ? wide(said, size, weight) : 0,
            all = l + (q && l ? size * 0.44 : 0) + q;
          if (q) icon(g, pic, { x: (q - all) / 2, size: q, fill: ink, stroke: 2 });
          if (l) text(g, said, all / 2 - l, 0, size, { weight, fill: ink });
        });
      if (busy) {
        const k = smooth(busy[0] + 0.14, busy[0] + 0.3, t) * (1 - smooth(busy[1], busy[1] + 0.12, t)),
          v = t - busy[1] - 0.09;
        if (k > 0) turning(g, t, h * 0.44, h * 0.05, ink, k);
        if (v > 0)
          g.group({ a: done === undefined ? 1 : 1 - smooth(0.33, 0.43, v), s: 0.8 + 0.2 * spring(v, 14, 13) }, () =>
            icon(g, "check", { size: h * 0.5, fill: ink, stroke: 2.3, p: outC(v / 0.26) }),
          );
      }
    });
    return { w: W, h };
  },
);
/* A ring that chases its own tail. */
const turning = (g, t, size, w, fill, a = 1) => {
  const u = t / 1.15,
    n = Math.floor(u),
    f = u - n,
    turn = t * 0.72,
    head = n * 0.68 + 0.68 * inOutS(f * 1.7),
    tail = n * 0.68 + 0.68 * inOutS(f * 1.7 - 0.7);
  g.arc({ r: size / 2 - w / 2, w, from: turn + tail, to: turn + head + 0.07, fill, a });
};
/* Three dots that rise one after another. */
const waiting = (g, t, size, fill, a = 1) => {
  for (let i = 0; i < 3; i++) {
    const k = Math.max(0, Math.sin((t * 1.5 - i * 0.17) * Math.PI * 2)) ** 1.5;
    g.box({
      x: (i - 1) * size * 1.62,
      y: -size * 0.5 * k,
      w: size,
      h: size,
      r: size / 2,
      fill,
      a: a * (0.42 + 0.58 * k),
    });
  }
};
/* kind: ring or dots. */
export const loader = piece((g, t, c, { size = 28, kind = "ring", fill = c.ink, w = size * 0.11 }) =>
  kind === "dots" ?
    waiting(g, t, size * 0.27, fill)
  : (g.arc({ r: size / 2 - w / 2, w, from: 0, to: 1, fill: tone(c, 0.12) }), turning(g, t, size, w, fill)),
);
/* A switch: value 0 or 1, or moves between them. */
export const toggle = piece((g, t, c, { value = 0, w = 51, h = 31, fill = c.good }) => {
  const pad = 2,
    d = h - pad * 2,
    go = w - pad * 2 - d,
    k = clamp(follow(t, value, 16, 12)),
    lean = moves(value)
      .slice(1)
      .reduce((q, [at]) => q + smooth(at - 0.12, at, t) * (1 - spring(t - at, 14, 11)), 0);
  const [a, b] = slide(t, value, v => [pad - w / 2 + go * v, pad - w / 2 + go * v + d], pad - w / 2, w / 2 - pad),
    swell = lean * h * 0.17,
    far = clamp((a + w / 2 - pad) / go),
    l = a - swell * far,
    e = b + swell * (1 - far);
  g.box({ w, h, r: h / 2, fill: blend(tone(c, 0.16), fill, k) });
  g.box({
    x: (l + e) / 2,
    w: e - l,
    h: d,
    r: d / 2,
    fill: toLinear(fill)[1] > 0.7 ? blend("#ffffff", c.onAccent, k) : "#ffffff",
    sh: 0.42,
    sb: h * 0.3,
    so: h * 0.1,
    sc: "#000000",
  });
});
/* A box that ticks: value 0 or 1, or moves. label stands to its right. */
export const checkbox = piece(
  (
    g,
    t,
    c,
    { value = 0, size = 24, r = size * 0.3, fill = c.accent, on = c.onAccent, label, text: big = size * 0.7 },
  ) => {
    const V = moves(value),
      i = latest(t, value),
      u = t - V[i][0],
      yes = V[i][1] > 0.5,
      k = clamp(
        follow(
          t,
          V.map(([at, v]) => [v > 0.5 ? at : at + 0.06, v]),
          17,
          14,
        ),
      ),
      hit = V.slice(1).reduce((q, [at]) => q + smooth(at - 0.08, at, t) * (1 - spring(t - at, 14, 15)), 0);
    g.group({ s: 1 - 0.1 * hit }, () => {
      g.box({
        w: size,
        h: size,
        r,
        fill: c.raised,
        bw: lerp(size * 0.075, size * 0.6, k),
        bc: blend(blend(c.line, c.ink, 0.22), fill, clamp(k * 3)),
      });
      icon(g, "check", {
        size: size * 0.8,
        stroke: 3,
        fill: on,
        p:
          yes ?
            i ? outC((u - 0.12) / 0.24)
            : 1
          : i ? 1 - clamp(u / 0.07)
          : 0,
      });
    });
    if (label) text(g, label, size / 2 + size * 0.5, 0, big);
  },
);
/* One of a few. kind: soft or solid. */
export const segmented = piece(
  (g, t, c, { items, value = 0, w = 345, h = 40, r = h * 0.3, size = h * 0.37, kind = "soft", weight = 550 }) => {
    const pad = 3,
      cell = (w - pad * 2) / items.length,
      x0 = pad - w / 2,
      E = slide(t, value, v => [x0 + cell * v, x0 + cell * (v + 1)], x0, -x0),
      solid = kind === "solid",
      pill = { x: (E[0] + E[1]) / 2, w: E[1] - E[0], h: h - pad * 2, r: nest(r, pad) };
    g.box({ w, h, r, fill: tone(c, night(c) ? 0.05 : 0.07) });
    g.box({
      ...pill,
      fill:
        solid ? c.accent
        : night(c) ? tone(c, 0.2)
        : c.raised,
      sh: 0.2,
      sb: 9,
      so: 2.5,
      sc: "#000000",
    });
    items.forEach((s, i) =>
      dyed(
        g,
        cutTo(s, size, weight, cell - 10),
        x0 + cell * (i + 0.5),
        0,
        size,
        E,
        c.quiet,
        solid ? c.onAccent : c.ink,
        { align: 0.5, weight },
      ),
    );
  },
);
/* value from 0 to 1, or moves. press is while it is held: the knob swells and `show` writes the value above it. */
export const slider = piece((g, t, c, { value = 0.5, w = 320, h = 5, press, show, fill = c.accent }) => {
  const v = clamp(follow(t, value, 12, 10)),
    d = clamp(held(t, press), 0, 1.1),
    x = (v - 0.5) * w,
    knob = 26 * (1 + 0.16 * d),
    H = h + 2.5 * d;
  g.box({ w: w + H, h: H, r: H / 2, fill: tone(c, 0.13) });
  g.box({ x: (x - w / 2) / 2, w: x + w / 2 + H, h: H, r: H / 2, fill });
  g.box({
    x,
    w: knob,
    h: knob,
    r: knob / 2,
    fill: "#ffffff",
    sh: 0.45,
    sb: 12 + 6 * d,
    so: 4 + 2 * d,
    sc: "#000000",
    bw: 0.5,
    bc: "#d9d9d9",
  });
  if (show && d > 0.01) {
    const s = show(v),
      l = runs(s, 14) + 22;
    g.group({ x, y: -knob / 2 - 24 + 10 * (1 - d), s: 0.7 + 0.3 * d, a: clamp(d * 1.6) }, () => {
      g.box({ w: Math.max(38, l), h: 28, r: 9, fill: c.ink });
      running(g, s, 0, 0, 14, { fill: c.paper });
    });
  }
});
/* A value that opens with a spring and shuts faster than it opened. */
const gate = (t, v) =>
  moves(v).reduce(
    (k, [at, x], i) =>
      !i ? x
      : t < at ? k
      : x ? k + (1 - k) * spring(t - at, 15, 13)
      : k * (1 - outC((t - at) / 0.13)),
    0,
  );

const chosen = (t, v, j) =>
  gate(
    t,
    moves(v).map(([at, x]) => [at, x === j ? 1 : 0]),
  );

/* What a typed text is from moment to moment: [[second, text, letters shown], ...]. A new text keeps the start it shares with the old one, deletes the rest and types on.
   Letters come as fingers bring them: quick inside a word, a breath after a space, a longer one after a stop. The seconds are also the ones for the sound of the keys. */
export const typing = (v, { cps = 13, seed = 1 } = {}) => {
  const V = moves(v),
    S = [[-1e9, V[0][1], V[0][1].length]];
  for (const [at, s] of V.slice(1)) {
    let [last, was, n] = S.at(-1),
      t = Math.max(at, last + 0.05),
      same = 0;
    while (same < n && was[same] === s[same]) same++;
    while (n > same) {
      S.push([t, was, --n]);
      t += 0.045;
    }
    while (n < s.length) {
      const p = s[n];
      S.push([t, s, ++n]);
      t +=
        (0.6 + 0.8 * rnd(n, seed) + (p === " " ? 0.5 : 0) + (/[.,!?:]/.test(p) ? 2.4 : 0) - (p === s[n] ? 0.3 : 0))
        / cps;
    }
  }
  return S;
};
/* Draws what is typed by now from [x, y], the middle of its first line, and a caret that uncovers each letter as it passes, or covers it on the way back.
   Returns the caret's x. */
const written = (g, t, S, x, y, size, { max, lh = 1.42, fill, caret, on = 0, weight = 500 }) => {
  const i = S.findLastIndex(([at]) => t >= at),
    res = scale(g),
    of = ([, s, n]) => {
      const L = spell(lay(s, x, 0, size, { max, lh, weight })),
        q = s.slice(0, n),
        m = [...q.replace(/\s/g, "")].length,
        l = L.words[m - 1];
      return { L, m, line: l?.line ?? 0, X: l ? l.x + l.w + (q.length - q.trimEnd().length) * L.space : x };
    };
  const now = of(S[i]),
    was = i ? of(S[i - 1]) : now,
    u = was.line === now.line ? outC((t - S[i][0]) / 0.045) : 1,
    X = lerp(was.X, now.X, u),
    { L, m } = u < 1 && was.m > now.m ? was : now;
  g.group({ y: y + ((L.lines - 1) / 2) * lh * size }, () =>
    L.words
      .slice(0, m)
      .forEach((q, k) => put(g, q, u < 1 && k === m - 1 ? { wipe: [(X - q.x) / q.w, 0.06] } : {}, { fill, res })),
  );
  const idle = t - S[i][0] - 0.5,
    still =
      idle < 0 || S[i + 1]?.[0] - t < 0.3 ? 1 : 1 - smooth(0, 0.09, idle % 1.06) + smooth(0.53, 0.62, idle % 1.06);
  g.box({
    x: X + size * 0.06,
    y: y + now.line * lh * size,
    w: Math.max(1.6, size * 0.1),
    h: size * 1.24,
    r: size * 0.05,
    fill: caret,
    a: clamp(on) * still,
  });
  return X;
};
const typed = (v, cps) => once(`k${JSON.stringify([v, cps])}`, () => typing(v, { cps }));
/* A line to type in. value is its text, or moves from text to text. It is in focus from just before the first letter, or by focus: 0 or 1, or moves. */
export const field = piece(
  (
    g,
    t,
    c,
    {
      value = "",
      placeholder = "",
      w = 345,
      h = 50,
      r = h * 0.3,
      size = h * 0.34,
      icon: pic,
      focus,
      cps,
      fill = c.accent,
    },
  ) => {
    const S = typed(value, cps),
      on = clamp(
        follow(
          t,
          focus
            ?? (S[1] ?
              [
                [0, 0],
                [S[1][0] - 0.45, 1],
              ]
            : 0),
          16,
          14,
        ),
      ),
      left = h * (pic ? 0.92 : 0.36) - w / 2,
      room = w / 2 - h * 0.36 - left,
      n = S[S.findLastIndex(([at]) => t >= at)][2];
    g.box({ w: w + 7 * on, h: h + 7 * on, r: r + 3.5 * on, fill, a: veil(fill, 0.16) * on });
    g.box({ w, h, r, fill: c.raised, bw: 1 + 0.5 * on, bc: blend(night(c) ? tone(c, 0.12) : c.line, fill, on) });
    if (pic) icon(g, pic, { x: h * 0.5 - w / 2, size: size * 1.18, fill: blend(c.quiet, c.ink, on), stroke: 1.9 });
    if (!n) text(g, placeholder, left, 0, size, { fill: blend(c.quiet, c.raised, 0.3), cut: room });
    const long = X => Math.max(0, X - left - room),
      draw = dx => written(g, t, S, left - dx, 0, size, { fill: c.ink, caret: fill, on }),
      over = Math.max(...S.map(([, s]) => wide(s, size))) > room;
    if (!over) draw(0);
    else {
      let X;
      g.group({ a: 0.003 }, () => {
        X = draw(0);
      });
      const dx = long(X);
      g.clip([left + room / 2 + 2, 0, room + 8, h, 0, dx > 0 ? 6 : 1], () => draw(dx));
    }
  },
);
/* A box to ask something in. It grows line by line with the text, its button wakes with the first letter, and send is the moment it is pressed: the words leave upwards. */
export const promptBox = piece(
  (
    g,
    t,
    c,
    {
      value = "",
      placeholder = "Ask anything",
      w = 620,
      size = 17,
      icon: pic = "plus",
      send,
      cps,
      fill = c.accent,
      on = c.onAccent,
    },
  ) => {
    const S = typed(value, cps),
      h = 56,
      pad = 10,
      d = h - pad * 2,
      lh = 1.42,
      left = (pic ? 54 : 24) - w / 2,
      max = w / 2 - pad - d - 14 - left,
      sent = send === undefined ? 1e9 : send + 0.1,
      gone = clamp((t - sent) / 0.12),
      i = S.findLastIndex(([at]) => t >= at);
    const rows = once(`r${JSON.stringify([value, cps, max, size, send])}`, () => {
      let was = 0;
      const out = [[0, 0]];
      S.forEach(([at, s, n]) => {
        const L = spell(lay(s, 0, 0, size, { max, lh })),
          l = L.words[[...s.slice(0, n).replace(/\s/g, "")].length - 1]?.line ?? 0;
        if (l !== was && at < sent) out.push([at - 0.12, (was = l)]);
      });
      if (was) out.push([sent + 0.08, 0]);
      return out;
    });
    const first = S.find(([, , n]) => n),
      wake = follow(
        t,
        first ?
          [
            [0, first[0] < 0 ? 1 : 0],
            [Math.max(-1e8, first[0]), 1],
            [sent + 0.06, 0],
          ]
        : 0,
        16,
        11,
      ),
      H = h + follow(t, rows, 20, 12) * lh * size,
      y = h / 2 - H / 2,
      act = clamp(
        follow(
          t,
          S[1] ?
            [
              [0, 0],
              [S[1][0] - 0.45, 1],
            ]
          : 0,
          14,
          13,
        ),
      );
    cast(g, c, w, H, h / 2, 34 + 10 * act, 0.16 + 0.05 * act);
    g.box({
      w,
      h: H,
      r: h / 2,
      fill: c.raised,
      bw: 1,
      bc: blend(night(c) ? tone(c, 0.12) : c.line, c.ink, 0.22 * act),
    });
    if (pic) icon(g, pic, { x: 30 - w / 2, y: H / 2 - h / 2, size: size * 1.25, fill: c.quiet });
    if (!S[i][2] || t > sent + 0.2)
      g.group({ a: t > sent ? clamp((t - sent - 0.2) / 0.16) : 1 }, () =>
        text(g, placeholder, left, y, size, { fill: blend(c.quiet, c.raised, 0.3), cut: max }),
      );
    g.group({ a: 1 - gone, y: -10 * inC(gone) }, () =>
      written(g, Math.min(t, sent), S, left, y, size, { max, lh, fill: c.ink, caret: c.accent, on: act }),
    );
    const k = clamp(wake),
      dip = send === undefined ? 0 : held(t, send);
    g.group({ x: w / 2 - pad - d / 2, y: H / 2 - pad - d / 2, s: 0.92 + 0.08 * wake - 0.1 * dip }, () => {
      const e = d * k,
        arrow = fill => icon(g, "arrow", { size: d * 0.56, rz: -Math.PI / 2, fill, stroke: 2.2 });
      g.box({ w: d, h: d, r: d / 2, fill: tone(c, 0.1) });
      if (k < 1) arrow(c.quiet);
      if (k > 0) {
        g.box({ w: e, h: e, r: e / 2, fill });
        k < 1 ? g.clip([0, 0, e, e, e / 2], () => arrow(on)) : arrow(on);
      }
    });
    return { h: H };
  },
);
/* A choice that opens. open: 0 or 1, or moves; over: the row under the pointer; value: the chosen row. The list hangs below the button. */
export const dropdown = piece((g, t, c, { items, value = 0, open = 0, over = value, w = 260, h = 46, size = 15.5 }) => {
  const r = 12,
    k = gate(t, open),
    row = 40,
    pad = 6,
    H = items.length * row + pad * 2,
    dip = held(
      t,
      moves(open)
        .slice(1)
        .map(([at]) => at - 0.08),
    );
  g.group({ s: 1 - 0.018 * dip }, () => {
    g.box({
      w,
      h,
      r,
      fill: c.raised,
      bw: 1,
      bc: blend(night(c) ? tone(c, 0.12) : c.line, c.ink, 0.3 * clamp(k)),
      sh: 0.08,
      sb: 8,
      so: 2,
      sc: "#000000",
    });
    swap(t, value, (v, a, dy) => g.group({ a, y: dy }, () => text(g, items[v], 16 - w / 2, 0, size, { cut: w - 58 })));
    icon(g, "chevron", { x: w / 2 - 22, size: 17, rz: Math.PI / 2 - Math.PI * k, fill: c.quiet, stroke: 2 });
  });
  if (k > 0.01)
    g.group({ y: h / 2 + 8, s: 0.94 + 0.06 * k, a: clamp(k * 1.7) }, () =>
      g.group({ y: H / 2 }, () => {
        const at = i => pad + row * (i + 0.5) - H / 2;
        cast(g, c, w, H, 14, 44, 0.24);
        g.box({ w, h: H, r: 14, fill: c.raised, bw: 1, bc: night(c) ? tone(c, 0.12) : c.line });
        g.box({ y: at(follow(t, over, 24, 14)), w: w - pad * 2, h: row, r: 14 - pad, fill: tone(c, 0.07) });
        const now = moves(value)[latest(t, value)][1];
        items.forEach((s, i) => {
          text(g, s, 16 - w / 2, at(i), size, { cut: w - 58 });
          if (i === now) icon(g, "check", { x: w / 2 - 24, y: at(i), size: 17, stroke: 2.2 });
        });
      }),
    );
});
/* Words in a row over a line. The mark under the chosen one is as wide as the word and stretches on its way. */
export const tabs = piece(
  (g, t, c, { items, value = 0, w = 345, h = 44, size = 15, weight = 550, fill = c.accent }) => {
    const cell = w / items.length,
      S = items.map(s => cutTo(s, size, weight, cell - 8)),
      mid = v => cell * (v + 0.5) - w / 2,
      [a, b] = slide(t, value, v => {
        const l = wide(S[v], size, weight) / 2 + 3;
        return [mid(v) - l, mid(v) + l];
      });
    g.box({ y: h / 2 - 0.5, w, h: 1, fill: c.line });
    g.box({ x: (a + b) / 2, y: h / 2 - 1.25, w: b - a, h: 2.5, r: 1.25, fill });
    S.forEach((s, i) =>
      text(g, s, mid(i), -1, size, {
        align: 0.5,
        weight,
        fill: blend(c.quiet, c.ink, clamp(1.15 - Math.abs((a + b) / 2 - mid(i)) / cell)),
      }),
    );
  },
);
/* The bar at the foot of a phone app, home bar included: items are [icon, label]. Put it at y: 384 of the screen. */
export const tabBar = piece((g, t, c, { items, value = 0, w = 393, h = 84, fill: lit = c.ink }) => {
  const cell = (w - 24) / items.length;
  g.box({ w, h, fill: c.raised });
  g.box({ y: 0.5 - h / 2, w, h: 1, fill: c.line });
  items.forEach(([pic, s], j) => {
    const k = chosen(t, value, j),
      on = clamp(k),
      x = cell * (j + 0.5) - (w - 24) / 2,
      fill = blend(c.quiet, lit, on),
      o = { x, y: -18, size: 25, s: k > 0 ? 0.9 + 0.1 * k : 1 };
    icon(g, pic, { ...o, fill });
    if (on > 0) icon(g, pic, { ...o, fill, filled: true, a: on });
    text(g, s, x, 3.5, 10.5, { align: 0.5, weight: 600, fill, cut: cell - 6 });
  });
});
/* A message from the system. It drops in at `at`, bounces a little and leaves upwards at `until`. */
export const notification = piece(
  (
    g,
    t,
    c,
    {
      icon: pic = "bell",
      tex,
      title = "",
      body = "",
      when = "now",
      at = 0,
      until = 1e9,
      w = 361,
      h = 70,
      fill = c.accent,
      on = c.onAccent,
    },
  ) => {
    const e = spring(t - at, 11, 8.5) - inC((t - until) / 0.24),
      off = (h + 90) * (1 - e);
    if (t <= at || t > until + 0.24) return;
    g.group(
      { y: -off, s: 0.94 + 0.06 * Math.min(1, e), a: clamp((t - at) / 0.1) * clamp((until + 0.18 - t) / 0.12) },
      () => {
        const r = 24,
          pad = 13,
          d = h - pad * 2,
          x = pad + d + 12 - w / 2,
          l = wide(when, 13);
        cast(g, c, w, h, r, 40, 0.26);
        g.box({ w, h, r, fill: c.raised, bw: 1, bc: night(c) ? tone(c, 0.12) : c.line });
        const q = { x: pad + d / 2 - w / 2, w: d, h: d, r: nest(r, pad) };
        g.group({ x: q.x }, () => {
          if (tex) return photo(g, tex, { w: d, h: d, r: q.r });
          g.box({ w: d, h: d, r: q.r, fill: blend(fill, "#ffffff", 0.13), fill2: fill, ang: Math.PI / 2 });
          icon(g, pic, { size: d * 0.56, fill: on, stroke: 2 });
        });
        text(g, title, x, -9.5, 15, { weight: 600, cut: w / 2 - 16 - x - l - 10 });
        text(g, body, x, 10.5, 14.5, { fill: blend(c.quiet, c.ink, 0.35), cut: w / 2 - 16 - x });
        text(g, when, w / 2 - 16, -9.5, 13, { align: 1, fill: c.quiet });
      },
    );
  },
);
/* Grey shapes [x, y, w, h, r] where the content will be, with one light that runs across all of them. */
export const skeleton = piece((g, t, c, { shapes, every = 1.5 }) => {
  const lo = Math.min(...shapes.map(([x, , w]) => x - w / 2)),
    hi = Math.max(...shapes.map(([x, , w]) => x + w / 2)),
    band = Math.max(60, (hi - lo) * 0.16),
    X = lerp(lo - band * 3, hi + band * 3, (t / every) % 1);
  for (const [x, y, w, h, r = 8] of shapes)
    g.box({
      x,
      y,
      w,
      h,
      r,
      fill: tone(c, night(c) ? 0.07 : 0.085),
      sheen: [(X - x + w / 2) / w, band / w, night(c) ? 0.035 : 0.32],
    });
});
/* Keys pressed together: letters, words, or cmd, shift, option, enter and other icons by name. Returns the width of the row. */
export const keycaps = piece((g, t, c, { keys, press, size = 48, gap = size * 0.18 }) => {
  const W = keys.map(k => (ICONS[k] || k.length < 2 ? size : wide(k, size * 0.34, 550) + size * 0.7)),
    all = W.reduce((a, b) => a + b + gap, -gap),
    r = size * 0.24,
    deep = size * 0.09;
  let x = -all / 2;
  keys.forEach((k, i) => {
    const d = held(t - i * 0.035, press),
      w = W[i];
    g.group({ x: x + w / 2 }, () => {
      g.box({
        y: size / 4 + deep / 2,
        w,
        h: size / 2 + deep,
        r,
        fill: night(c) ? "#000000" : tone(c, 0.24),
        sh: night(c) ? 0.6 : 0.22,
        sb: 16 - 7 * d,
        so: 7 - 4 * d,
        sc: "#000000",
      });
      g.group({ y: deep * 0.86 * d }, () => {
        g.box({
          w,
          h: size,
          r,
          fill: night(c) ? tone(c, 0.13) : c.raised,
          fill2: tone(c, night(c) ? 0.06 : 0.045),
          ang: Math.PI / 2,
          bw: 1,
          bc: night(c) ? tone(c, 0.2) : c.line,
        });
        ICONS[k] ?
          icon(g, k, { size: size * 0.42, stroke: 2 })
        : text(g, k, 0, 0, size * (k.length < 2 ? 0.4 : 0.34), { align: 0.5, weight: 550 });
      });
    });
    x += w + gap;
  });
  return all;
});

/* Where a hand is on its way through stops [[arrival, x, y, seconds of travel], ...]. It moves in a shallow arc, and straight while something is held. */
export const glide = (t, stops, press) => {
  const i = stops.findIndex(([at]) => at > t);
  if (i < 1) return (i ? stops.at(-1) : stops[0]).slice(1, 3);
  const [p, a, b] = stops[i - 1],
    [q, x, y, last] = stops[i],
    far = Math.max(1e-3, Math.hypot(x - a, y - b)),
    u = hand((t - q) / Math.min(q - p, last ?? clamp(0.26 + far / 2200, 0.3, 0.8)) + 1),
    drag = presses(press).some(([d, e]) => d < q && e >= q - 0.02),
    bow = drag ? 0 : far * 0.1 * Math.sin(Math.PI * u) * (x < a ? -1 : 1);
  return [lerp(a, x, u) + (bow * (y - b)) / far, lerp(b, y, u) - (bow * (x - a)) / far];
};
const POINTER = {
  arrow: ["M5 2.75V18.9L9.05 15.35L11.55 21.15L14.35 19.95L11.9 14.25L17.3 13.9Z", [5, 2.75]],
  hand: [
    "M8.6 4.4A1.6 1.6 0 0 1 11.8 4.4V10.1A1.5 1.5 0 0 1 14.75 10.45A1.45 1.45 0 0 1 17.6 11.1A1.35 1.35 0 0 1 20.25 11.6V15.9C20.25 19.35 18 21.6 14.8 21.6H13.5C11.4 21.6 9.9 20.8 8.7 19.1L4.85 13.6C4.35 12.85 4.5 11.9 5.2 11.4C5.95 10.9 6.9 11.05 7.5 11.7L8.6 12.9Z|M11.8 10.1V13.4M14.75 10.45V13.6M17.6 11.1V13.9",
    [10.2, 3],
  ],
};
const pointer = (kind, px) =>
  once(`p${kind}${px}`, () =>
    plate(px, px, x => {
      const [shape, lines] = POINTER[kind][0].split("|");
      x.scale(px / 28, px / 28);
      x.translate(2, 2);
      x.lineJoin = x.lineCap = "round";
      x.lineWidth = 3;
      x.strokeStyle = "#fff";
      x.fillStyle = "#0b0b0c";
      x.stroke(new Path2D(shape));
      x.fill(new Path2D(shape));
      if (lines) {
        x.lineWidth = 0.9;
        x.strokeStyle = "#8c8c90";
        x.stroke(new Path2D(lines));
      }
    }),
  );
/* A mouse pointer whose tip follows glide. kind: arrow or hand, or moves between them. Returns where it is. */
export const cursor = piece((g, t, c, { stops, press, kind = "arrow", size = 26 }) => {
  const [x, y] = glide(t, stops, press),
    k = moves(kind)[latest(t, kind)][1],
    d = held(t, press),
    px = Math.min(512, 2 ** Math.ceil(Math.log2(Math.max(64, size * scale(g) * 1.8)))),
    w = (size * 28) / 24,
    tex = pointer(k, px),
    [tx, ty] = POINTER[k][1].map(v => ((12 - v) * size) / 24);
  g.group({ x, y, s: 1 - 0.13 * d }, () => {
    g.box({
      x: tx + size * 0.02,
      y: ty + size * 0.09,
      w,
      h: w,
      tex,
      mask: true,
      fill: "#000000",
      a: 0.34,
      soften: size * 0.11,
    });
    g.box({ x: tx, y: ty, w, h: w, tex, cut: true });
  });
  return [x, y];
});
/* A finger on glass: it lands just before each press, follows glide while it is down and lets go with a ring where it left. Returns where it is. */
export const touch = piece((g, t, c, { stops, press, size = 46, fill = night(c) ? "#ffffff" : "#000000" }) => {
  for (const [a, b] of presses(press)) {
    const [x, y] = glide(clamp(t, a, b), stops, press),
      k = smooth(a - 0.13, a, t) * (1 - smooth(b + 0.02, b + 0.2, t)),
      u = (t - b) / 0.4,
      on = outC((t - a) / 0.08) * (1 - clamp((t - b) / 0.12));
    if (k > 0)
      g.group({ x, y, a: k, s: 1.35 - 0.35 * smooth(a - 0.13, a, t) - 0.12 * on }, () => {
        g.box({ w: size, h: size, r: size / 2, fill, a: veil(fill, 0.2 + 0.1 * on) });
        g.box({ w: size, h: size, r: size / 2, ring: 1.5, fill, a: veil(fill, 0.45) });
      });
    if (u > 0 && u < 1) {
      const d = size * (1 + 0.9 * outC(u));
      g.box({ x, y, w: d, h: d, r: d / 2, ring: 2 * (1 - u) + 0.4, fill, a: veil(fill, 0.5) * (1 - u) ** 2 });
    }
  }
  return glide(t, stops, press);
});

/* The moments a moving value passes a whole step, for the ticks of a wheel or a counter. */
export const passes = (f, from, to) => {
  const out = [];
  let was = Math.round(f(from));
  for (let t = from; t < to; t += 1 / 240) {
    const n = Math.round(f(t));
    if (n !== was) out.push(t);
    was = n;
  }
  return out;
};
/* A list that grows from nothing at `at`, or moves from list to list, one place after another. */
const spread = (t, values, at) => {
  const V = Array.isArray(values[0]) ? values : [[-1e9, values]],
    M = at === undefined ? V : [[-1e9, V[0][1].map(() => 0)], [at, V[0][1]], ...V.slice(1)];
  const all = V.flatMap(([, l]) => l),
    side = (i, f) => f(0, ...V.map(([, l]) => l[i])),
    of = (i, w) =>
      clamp(
        follow(
          t - i * 0.04,
          M.map(([a, l]) => [a, l[i]]),
          12,
          w,
        ),
        side(i, Math.min) && -Infinity,
        side(i, Math.max) && Infinity,
      );
  return {
    at: i => of(i, 11),
    calm: i => of(i, 0.5),
    over: i =>
      clamp(
        follow(
          t - i * 0.04,
          V.map(([a, l]) => [a, l[i] < 0 ? 0 : 1]),
          12,
          11,
        ),
      ),
    come: i => (at === undefined ? 1 : clamp((t - at - i * 0.04) / 0.2)),
    n: V[0][1].length,
    lo: Math.min(0, ...all),
    hi: Math.max(0, ...all),
  };
};
const spot = (r, turn) => ({ x: Math.sin(turn * Math.PI * 2) * r, y: -Math.cos(turn * Math.PI * 2) * r });
/* An arc on its track, p of the way. Past a whole turn it runs on over its own start. Its round ends are dots under it, so each has the colour of its end. */
const meter = (g, r, w, from, len, p, { fill, fill2, track }) => {
  g.arc({ r, w, from, to: from + len, cap: len < 1 ? 1 : 0, fill: track });
  if (p <= 0) return;
  const W = w * smooth(0, 0.03, p),
    to = from + len * p,
    end = (turn, c) => g.box({ ...spot(r, turn), w: W, h: W, r: W / 2, fill: c }),
    near = len < 1 ? 0 : smooth(0.93, 1, p);
  if (p < 1 || len < 1) {
    end(from, fill);
    end(to, fill2);
  }
  g.arc({ r, w: W, from: Math.max(from, to - 1), to, cap: 0, fill, fill2 });
  if (near) {
    g.box({
      ...spot(r, to + (w * 0.24) / (r * Math.PI * 2)),
      w: w * 0.78,
      h: w * 0.78,
      r: w,
      soft: w * 0.24,
      fill: "#000000",
      a: 0.3 * near,
    });
    end(to, fill2);
  }
};
/* A ring that fills to value (0 to 1, more goes round again) with its number in the middle. of: what the number says at 1. */
export const progressRing = piece(
  (
    g,
    t,
    c,
    {
      value = 0,
      size = 180,
      w = size * 0.1,
      fill = c.accent,
      fill2 = fill,
      track = tone(c, 0.1),
      of = 100,
      unit = "%",
      label,
      show = true,
    },
  ) => {
    meter(g, (size - w) / 2, w, 0, 1, Math.max(0, follow(t, value, 8.5, 7.5)), { fill, fill2, track });
    if (show)
      counter(g, t, {
        value,
        of,
        y: label ? -size * 0.045 : 0,
        size: size * 0.25,
        unit,
        unitSize: size * 0.13,
        quiet: c.quiet,
      });
    if (label)
      text(g, label, 0, size * 0.145, size * 0.078, { align: 0.5, fill: c.quiet, cut: size - w * 2 - size * 0.12 });
  },
);
/* A dial open at the bottom, with marks that light up as it passes them. value from 0 to 1, or moves. */
export const gauge = piece(
  (
    g,
    t,
    c,
    {
      value = 0,
      size = 220,
      w = size * 0.075,
      fill = c.accent,
      fill2 = fill,
      track = tone(c, 0.1),
      of = 100,
      unit = "",
      label,
      marks = 31,
    },
  ) => {
    const r = (size - w) / 2,
      p = clamp(follow(t, value, 8.5, 7.5));
    meter(g, r, w, -0.375, 0.75, p, { fill, fill2, track });
    for (let i = 0; i < marks; i++) {
      const u = i / (marks - 1),
        turn = -0.375 + 0.75 * u,
        on = smooth(-0.02, 0.005, p - u);
      g.box({
        ...spot(r - w * 1.35, turn),
        rz: turn * Math.PI * 2,
        w: size * 0.008,
        h: size * (i % 5 ? 0.022 : 0.036),
        r: 1,
        fill: blend(tone(c, 0.24), blend(fill, fill2, u), on),
      });
    }
    counter(g, t, { value, of, y: unit ? -size * 0.03 : 0, size: size * 0.27 });
    if (unit) text(g, unit, 0, size * 0.15, size * 0.08, { align: 0.5, fill: c.quiet, cut: size * 0.56 });
    if (label) text(g, label, 0, size * 0.375, size * 0.07, { align: 0.5, fill: c.quiet, cut: size * 0.52 });
  },
);
/* Bars that grow one after another. values is a list, or moves from list to list; those below 0 hang from a line; at grows them from nothing. pick lights one bar, show(value) writes above it, and above its neighbours when the words are wider than the gap. */
export const bars = piece(
  (g, t, c, { values, labels = [], w = 345, h = 180, at, top, pick, show, gap = 0.4, fill = c.accent, size = 13 }) => {
    const V = spread(t, values, at),
      cell = w / V.n,
      b = cell * (1 - gap),
      r = Math.min(10, b * 0.32),
      foot = h / 2 - (labels.length ? 26 : 0) - (show && V.lo ? 26 : 0),
      head = (show ? 26 : 0) - h / 2,
      y = v => lerp(foot, head, (v - V.lo) / ((top ?? V.hi) - V.lo || 1)),
      zero = y(0),
      x = i => cell * (i + 0.5) - w / 2;
    for (let i = 0; i < V.n; i++) {
      const k = pick === undefined ? 1 : clamp(chosen(t, pick, i)),
        v = V.at(i),
        H = Math.max(3 * V.come(i), Math.abs(zero - y(v))),
        full = blend(tone(c, 0.15), fill, k);
      panel(g, {
        x: x(i),
        y: zero + (v < 0 ? H : -H) / 2,
        w: b,
        h: H,
        r: v < 0 ? [3, 3, r, r] : [r, r, 3, 3],
        fill: blend(full, "#ffffff", 0.1),
        fill2: full,
      });
      if (labels[i] !== undefined)
        text(g, labels[i], x(i), h / 2 - 7, size, {
          align: 0.5,
          fill: blend(c.quiet, c.ink, pick === undefined ? 0 : k),
        });
    }
    if (V.lo) g.box({ y: zero, w, h: 1, fill: blend(c.line, c.ink, 0.2) });
    if (show && pick !== undefined)
      swap(t, pick, (i, a, dy) => {
        const s = show(V.calm(i)),
          l = runs(s, size) / 2 + 6 + b / 2;
        let up = 0,
          down = 0;
        for (let j = 0; j < V.n; j++)
          if (Math.abs(j - i) * cell < l) {
            up = Math.max(up, V.at(j));
            down = Math.min(down, V.at(j));
          }
        const side = V.over(i) - 0.5;
        g.group({ a: a * V.come(i) * smooth(0.1, 0.45, Math.abs(side)), y: dy }, () =>
          running(g, s, x(i), side < 0 ? y(down) + 14 : y(up) - 14, size),
        );
      });
  },
);
/* A curve through the values that never swings past them (Fritsch and Carlson's slopes), as points about px apart. */
const curve = (P, px) => {
  const n = P.length - 1,
    d = P.slice(1).map((q, i) => (q[1] - P[i][1]) / (q[0] - P[i][0])),
    m = P.map((_, i) =>
      i === 0 ? d[0]
      : i === n ? d[n - 1]
      : d[i - 1] * d[i] <= 0 ? 0
      : (d[i - 1] + d[i]) / 2,
    );
  d.forEach((s, i) => {
    if (!s) {
      m[i] = m[i + 1] = 0;
      return;
    }
    const a = m[i] / s,
      b = m[i + 1] / s,
      q = Math.hypot(a, b);
    if (q > 3) {
      m[i] = (3 * a * s) / q;
      m[i + 1] = (3 * b * s) / q;
    }
  });
  return P.slice(1).flatMap((q, i) => {
    const p = P[i],
      w = q[0] - p[0],
      k = Math.max(2, Math.ceil(w / px));
    return Array.from({ length: k + (i === n - 1 ? 1 : 0) }, (_, j) => {
      const u = j / k,
        v = 1 - u;
      return [
        p[0] + w * u,
        p[1] * (1 + 2 * u) * v * v + m[i] * w * u * v * v + q[1] * u * u * (3 - 2 * u) - m[i + 1] * w * u * u * v,
      ];
    });
  });
};
/* A line that draws itself from `at` in `last` seconds, with light at its head and a soft area under it. show(value) writes at the head, over all of the line that is as wide as the words. */
export const lineChart = piece(
  (
    g,
    t,
    c,
    {
      values: list,
      labels = [],
      w = 520,
      h = 240,
      at,
      last = 1.3,
      lo = Math.min(...list),
      hi = Math.max(...list),
      grid = 4,
      fill = c.accent,
      line = 3,
      show,
      size = 13,
    },
  ) => {
    const values = list.length > 1 ? list : [list[0], list[0]],
      foot = h / 2 - (labels.length ? 28 : 0),
      head = -h / 2 + (show ? 34 : 8),
      Y = v => lerp(foot - 10, head, (v - lo) / (hi - lo || 1)),
      key = JSON.stringify([values, w, h, lo, hi, labels.length, !!show]),
      pts = once(`c${key}`, () =>
        curve(
          values.map((v, i) => [(w * i) / (values.length - 1) - w / 2, Y(v)]),
          5,
        ),
      );
    const u = at === undefined ? 1 : clamp((t - at) / last),
      p = u * u * (3 - 2 * u) * 0.6 + u * 0.4,
      n = pts.length - 1,
      X = lerp(-w / 2, w / 2, p),
      i = Math.min(n - 1, Math.max(0, pts.findIndex(([x]) => x >= X) - 1)),
      f = clamp((X - pts[i][0]) / (pts[i + 1][0] - pts[i][0])),
      y = lerp(pts[i][1], pts[i + 1][1], f);
    for (let j = 0; j < grid; j++) g.box({ y: lerp(foot, head, j / grid), w, h: 1, fill: c.line, a: j ? 0.65 : 1 });
    labels.forEach((s, j) =>
      text(g, s, lerp(-w / 2, w / 2, j / Math.max(1, labels.length - 1)), h / 2 - 7, size, {
        align: j / Math.max(1, labels.length - 1),
        fill: c.quiet,
      }),
    );
    if (p <= 0) return;
    const px = Math.min(2048, 2 ** Math.ceil(Math.log2(w * scale(g)))),
      H = foot - head,
      area = once(`a${px}${key}`, () =>
        plate(px, Math.round((px * H) / w), x => {
          const k = px / w;
          x.scale(k, k);
          x.translate(w / 2, -head);
          const q = x.createLinearGradient(0, head, 0, foot);
          for (let j = 0; j <= 8; j++) q.addColorStop(j / 8, `rgba(255,255,255,${(1 - j / 8) ** 1.5})`);
          x.fillStyle = q;
          x.beginPath();
          x.moveTo(-w / 2, foot);
          pts.forEach(q => x.lineTo(...q));
          x.lineTo(w / 2, foot);
          x.fill();
        }),
      );
    g.box({
      y: (foot + head) / 2,
      w,
      h: H,
      tex: area,
      mask: true,
      fill,
      a: veil(fill, 0.34),
      wipe: p < 1 ? [p * 1.02 - 0.02, 0.02] : [0, 0],
    });
    const S = once(`l${key}`, () => {
        const S = [0];
        for (let j = 1; j <= n; j++)
          S.push(S[j - 1] + Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]));
        return S;
      }),
      dot = (x, y, d, o) => g.box({ x, y, w: d, h: d, r: d / 2, fill, ...o });
    const done = lerp(S[i], S[i + 1], f);
    if (done > 0.1) g.path(pts, { w: line + 1 / scale(g), fill, trim: [0, done / S[n]] });
    dot(...pts[0], line);
    const calm = at === undefined ? 1 : smooth(0, 0.5, t - at - last);
    if (night(c))
      for (const [d, k] of [
        [60, 0.06],
        [30, 0.12],
      ])
        dot(X, y, 1, { soft: d * (1 - 0.35 * calm), a: k * (1 - 0.4 * calm) });
    else dot(X, y, line * lerp(10, 8, calm), { a: 0.13 });
    dot(X, y, line * 3.4, { fill, bw: line * 0.75, bc: c.raised, sh: 0.2, sb: 8, so: 2, sc: "#000000" });
    if (show) {
      const s = show(lerp(lo, hi, (foot - 10 - y) / (foot - 10 - head))),
        l = Math.max(...[s, show(lo), show(hi)].map(q => runs(q, size))),
        mid = X => clamp(X, l / 2 - w / 2, w / 2 - l / 2),
        on = x => {
          const j = clamp(
              pts.findIndex(([q]) => q >= x),
              1,
              n,
            ),
            [a, b] = pts[j - 1],
            [e, d] = pts[j];
          return lerp(b, d, clamp((x - a) / (e - a)));
        };
      const top = X => {
        const a = mid(X) - l / 2 - 4,
          b = Math.min(X, mid(X) + l / 2 + 4);
        return Math.min(on(a), on(b), ...pts.filter(([x]) => x > a && x < b).map(q => q[1]));
      };
      /* The mean of a few places beside the head rounds the corner where the line turns up again. */
      let high = 0;
      for (let j = -4; j <= 4; j++) high += top(clamp(X + j * 3, -w / 2, w / 2)) / 9;
      g.group({ a: clamp(p * 14) }, () => running(g, s, mid(X), high - 20, size));
    }
    return [X, y];
  },
);
/* One bar made of shares: parts are { value, label, fill }. They push in one after another; labels stand under it, in as many lines as they need. */
export const stackedBar = piece(
  (
    g,
    t,
    c,
    { parts, w = 345, h = 18, at, gap = 2, fill = c.accent, show = u => `${Math.round(u * 100)}%`, size = 13 },
  ) => {
    const sum = parts.reduce((s, q) => s + q.value, 0),
      room = w - gap * (parts.length - 1),
      W = parts.map(
        (q, i) => (at === undefined ? 1 : Math.max(0, spring(t - at - i * 0.09, 12, 10))) * (q.value / sum) * room,
      ),
      fit = Math.min(1, room / W.reduce((a, b) => a + b, 0));
    let x = -w / 2,
      X = -w / 2,
      line = 0;
    g.box({ w, h, r: h / 2, fill: tone(c, 0.08) });
    parts.forEach((q, i) => {
      const l = W[i] * fit,
        end = lerp(h / 2, 3, clamp((W[i + 1] ?? 0) / h)),
        hue = q.fill ?? blend(fill, c.raised, (0.78 * i) / Math.max(1, parts.length - 1));
      panel(g, { x: x + l / 2, w: l, h, r: [i ? 3 : h / 2, end, end, i ? 3 : h / 2], fill: hue });
      x += l + gap * clamp(l / 4);
      if (!q.label) return;
      const e = at === undefined ? 1 : spring(t - at - 0.12 - i * 0.09, 12, 11),
        v = show(q.value / sum),
        b = wide(v, size, 600),
        name = cutTo(q.label, size, 500, w - b - 21),
        a = wide(name, size);
      if (X > -w / 2 && X + 21 + a + b > w / 2) {
        X = -w / 2;
        line++;
      }
      if (e > 0)
        g.group({ y: h / 2 + 22 + line * size * 1.7 + 8 * (1 - e), a: clamp(e * 2) }, () => {
          g.box({ x: X + 4, w: 8, h: 8, r: 2.5, fill: hue });
          text(g, name, X + 15, 0, size, { fill: c.quiet });
          text(g, v, X + 15 + a + 6, 0, size, { weight: 600 });
        });
      X += 15 + a + 6 + b + 20;
    });
  },
);
/* Where a wheel stands: [[time, item, seconds], ...] spins to each item and lands on it. Close to rest it is drawn from one item to the next, as by a spring catch. */
export const spin = (t, v) => {
  const V = moves(v),
    raw = t =>
      V.reduce((s, [at, x, last], i) => {
        if (!i) return x;
        const far = x - V[i - 1][1],
          u = clamp((t - at) / (last ?? clamp(0.5 + Math.abs(far) * 0.04, 0.55, 2)));
        return s + far * (1 - (1 - u) ** 4);
      }, 0),
    r = raw(t),
    speed = (raw(t + 1e-3) - r) * 1e3;
  return r - ((Math.sin(r * Math.PI * 2) / Math.PI / 2) * 0.85) / (1 + (speed / 7) ** 2);
};
/* Drums side by side, as for a date or a weight on a phone. For big words that turn on a drum, take drum from type.js. columns are { items, value, w, align, loop }; value is the chosen item, or moves [[time, item, seconds], ...]. */
export const wheel = piece((g, t, c, { columns, w = 320, size = 21, row = size * 1.62, weight = 500 }) => {
  const R = row * 2.5,
    all = columns.reduce((s, q) => s + (q.w ?? w / columns.length), 0);
  let x = -all / 2;
  g.box({ w, h: row, r: row * 0.27, fill: tone(c, 0.075) });
  for (const { items, value = 0, w: l = w / columns.length, align = 0.5, loop } of columns) {
    const p = spin(t, value),
      n = items.length,
      X = x + 12 + (l - 24) * align;
    x += l;
    for (let k = Math.ceil(p - 4); k <= p + 4; k++) {
      const th = ((k - p) * row) / R,
        d = Math.abs(k - p);
      if (Math.abs(th) > 1.42 || (!loop && (k < 0 || k >= n))) continue;
      g.group({ y: Math.sin(th) * R, sy: Math.cos(th), a: clamp(Math.cos(th) * 1.5 - 0.22) }, () =>
        text(g, items[((k % n) + n) % n], X, 0, size, { align, weight, fill: blend(c.ink, c.quiet, clamp(d * 1.4)) }),
      );
    }
  }
});
/* Rows that arrive in turn. columns are { title, w, align }; a cell is a text, a number or a function (g, t) that draws at the cell's anchor. pick is the row under a light band. */
export const table = piece((g, t, c, { columns, rows, w = 620, row = 46, at, step = 0.05, pick, size = 14.5 }) => {
  const head = columns.some(q => q.title) ? 38 : 0,
    H = head + rows.length * row,
    share = (w - columns.reduce((s, q) => s + (q.w ?? 0), 0)) / Math.max(1, columns.filter(q => !q.w).length),
    X = columns.reduce((s, q) => [...s, s.at(-1) + (q.w ?? share)], [-w / 2]),
    x = j => {
      const { align = 0 } = columns[j];
      return lerp(X[j] + 14, X[j + 1] - 14, align);
    },
    y = i => head + row * (i + 0.5) - H / 2;
  const top = head ? 1 : 0,
    come = (i, f) => {
      const u = at === undefined ? 1e3 : t - at - i * step,
        e = spring(u, 13, 11);
      if (u > 0) g.group({ y: 14 * (1 - e), a: clamp(u / 0.12) }, f);
    };
  if (head)
    come(0, () => {
      columns.forEach((q, j) => text(g, q.title ?? "", x(j), 17 - H / 2, 12.5, { align: q.align ?? 0, fill: c.quiet }));
      g.box({ y: head - 0.5 - H / 2, w, h: 1, fill: c.line });
    });
  if (pick !== undefined)
    come(moves(pick)[latest(t, pick)][1] + top, () =>
      g.box({ y: y(follow(t, pick, 22, 14)), w, h: row - 4, r: 9, fill: tone(c, 0.065) }),
    );
  rows.forEach((cells, i) =>
    come(i + top, () => {
      cells.forEach((v, j) => {
        const { align = 0 } = columns[j];
        typeof v === "function" ?
          g.group({ x: x(j), y: y(i) }, () => v(g, t))
        : text(g, v, x(j), y(i), size, {
            align,
            weight: j ? 450 : 550,
            fill: j ? blend(c.quiet, c.ink, 0.4) : c.ink,
            cut: X[j + 1] - X[j] - 20,
          });
      });
      if (i < rows.length - 1) g.box({ y: y(i) + row / 2, w, h: 1, fill: c.line, a: 0.6 });
    }),
  );
});
/* A pin whose tip is at the middle. It falls at `at`, gives a little and sends a ring over the ground. */
export const pin = piece((g, t, c, { at, size = 56, fill = c.accent, on = c.onAccent, icon: pic, tex }) => {
  const u = at === undefined ? 9 : t - at,
    fall = 0.26,
    k = clamp(u / fall),
    up = (1 - k * k) * size * 2.4,
    v = u - fall,
    give = v > 0 && v < 1.2 ? 0.24 * Math.exp(-9 * v) * Math.sin(v * 21) : 0;
  if (u <= 0) return;
  if (at !== undefined && v > 0 && v < 0.7)
    g.group({ sy: 0.42 }, () => {
      const d = size * 2.3 * outC(v / 0.7);
      g.box({ w: d, h: d, r: d / 2, ring: size * 0.045 * (1 - v / 0.7), fill, a: 0.5 * (1 - v / 0.7) });
    });
  g.group({ sy: 0.32 }, () => {
    const d = size * 0.42 + up * 0.16;
    g.box({ w: d, h: d, r: d / 2, soft: d * 0.34, fill: "#000000", a: 0.5 * k * k });
  });
  g.group({ y: -up, sx: 1 + give * 0.7, sy: 1 - give, a: clamp(u / 0.06) }, () => {
    const z = (size * 24) / 18.5,
      d = size * 0.4;
    icon(g, ICONS.pin.split("|")[0], {
      y: -(9.25 / 24) * z,
      size: z,
      filled: true,
      stroke: 0,
      fill: blend(fill, "#ffffff", 0.14),
      fill2: fill,
      ang: Math.PI / 2,
    });
    g.group({ y: -(11.25 / 24) * z }, () => {
      if (tex) photo(g, tex, { w: d * 1.35, h: d * 1.35, r: d });
      else if (pic) icon(g, pic, { size: d * 1.05, fill: on, stroke: 2.2 });
      else g.box({ w: d * 0.72, h: d * 0.72, r: d, fill: on });
    });
  });
});
/* A line of moments: items are { title, note, icon }. The line runs from `at` in `last` seconds, each dot pops as the line touches it and its words follow. down: true stands it up, words at the right. */
export const timeline = piece(
  (
    g,
    t,
    c,
    { items, w = 900, h = 420, at, last = items.length * 0.28, down = false, fill = c.accent, size: full = 17 },
  ) => {
    const n = items.length,
      long = down ? h : w,
      cell = long / n,
      longest = Math.max(...items.flatMap(q => q.title.split(/\s+/)).map(s => (wide(s, 15, 600) * full) / 15)),
      size = down ? full : full * clamp((cell - 14) / longest, 0.6, 1),
      place = i => cell * (i + 0.5) - long / 2,
      a = place(0),
      b = place(n - 1),
      u = at === undefined ? 1 : clamp((t - at) / last),
      p = lerp(a, b, u),
      bar = (from, to, o) =>
        g.box(
          down ?
            { y: (from + to) / 2, w: 2, h: to - from, r: 1, ...o }
          : { x: (from + to) / 2, w: to - from, h: 2, r: 1, ...o },
        );
    bar(a, b, { fill: tone(c, 0.13) });
    if (p > a) bar(a, p, { fill });
    items.forEach(({ title, note, icon: pic }, i) => {
      const d = pic ? 40 : 14,
        v = at === undefined ? 9 : t - at - (last * Math.max(0, i * cell - d / 2)) / Math.max(1, b - a),
        e = spring(v, 15, 13),
        q = clamp((v - 0.05) / 0.14),
        rise = 10 * (1 - spring(v - 0.05, 13, 11));
      g.group(down ? { y: place(i) } : { x: place(i) }, () => {
        g.box({ w: d, h: d, r: d / 2, fill: c.paper });
        g.box({ w: d, h: d, r: d / 2, fill: tone(c, 0.13) });
        g.box({ w: d - 4, h: d - 4, r: d / 2, fill: c.paper });
        if (v <= 0) return;
        g.box({ w: d * e, h: d * e, r: d, fill });
        if (pic) icon(g, pic, { size: 20 * e, fill: c.onAccent, stroke: 2 });
        else g.box({ w: 5 * e, h: 5 * e, r: 3, fill: c.onAccent });
        if (down)
          g.group({ x: d / 2 + 18 + rise, a: q }, () => {
            text(g, title, 0, note ? -size * 0.66 : 0, size, { weight: 600 });
            if (note) text(g, note, 0, size * 0.72, size * 0.84, { fill: c.quiet });
          });
        else
          g.group({ y: d / 2 + 26 + rise, a: q }, () => {
            const o = { align: 0.5, max: cell - 13 },
              L = text(g, title, 0, 0, size, { weight: 600, ...o });
            if (note) {
              const N = lay(note, 0, 0, size * 0.84, o);
              text(g, note, 0, (L.lines - 1) * size * 0.66 + size * 1.42 + (N.lines - 1) * size * 0.56, size * 0.84, {
                fill: c.quiet,
                ...o,
              });
            }
          });
      });
    });
  },
);

/* A face in a circle, or the first letters of a name. here: 0 or 1, or moves, shows a dot. */
export const avatar = piece(
  (g, t, c, { size = 44, tex, name = "", here = 0, fill = tone(c, 0.12), ink = c.ink, around = c.paper }) => {
    if (tex) photo(g, tex, { w: size, h: size, r: size / 2 });
    else {
      g.box({
        w: size,
        h: size,
        r: size / 2,
        fill: blend(fill, "#ffffff", night(c) ? 0.06 : 0.3),
        fill2: fill,
        ang: Math.PI / 2,
      });
      text(
        g,
        name
          .split(" ")
          .map(q => q[0])
          .join("")
          .slice(0, 2)
          .toUpperCase(),
        0,
        0,
        size * 0.37,
        { align: 0.5, weight: 600, fill: ink },
      );
    }
    const k = gate(t, here),
      d = size * 0.27;
    if (k > 0)
      g.group({ x: size * 0.354, y: size * 0.354, s: k }, () => {
        g.box({ w: d + size * 0.1, h: d + size * 0.1, r: d, fill: around });
        g.box({ w: d, h: d, r: d / 2, fill: c.good });
      });
  },
);
const talk = (t, { text: s, at, typing: wait = 0 }, size, max) => {
  const L = lay(s, 0, 0, size, { max: max - size * 1.8, lh: 1.32 }),
    W = L.w + size * 1.8,
    H = L.h + size * 1.08,
    u = at === undefined ? 1e3 : t - at,
    w0 = size * 3.9,
    h0 = size * 2.4,
    k = wait ? spring(u - wait, 13, 10) : 1;
  return { W, H, u, v: u - wait, w: lerp(w0, W, k), h: lerp(h0, H, k), come: spring(u, 13, 10) };
};
/* Something said: { text, mine, at, typing }. It grows out of its corner. typing: seconds with waiting dots before the words, which come as the bubble opens over them. */
export const bubble = piece(
  (
    g,
    t,
    c,
    {
      mine = false,
      max = 270,
      size = 16,
      fill = mine ? c.accent : tone(c, 0.1),
      ink = mine ? c.onAccent : c.ink,
      ...m
    },
  ) => {
    const q = talk(t, m, size, max),
      side = mine ? 1 : -1,
      X = (side * q.W) / 2,
      r = Math.min(size * 1.2, q.h / 2),
      low = size * 0.3;
    if (q.u <= 0) return q;
    g.group({ x: X, y: q.H / 2, s: Math.max(0.01, q.come), a: clamp(q.u / 0.09) }, () => {
      g.group({ x: (-side * q.w) / 2, y: -q.h / 2 }, () => {
        panel(g, { w: q.w, h: q.h, r: mine ? [r, r, low, r] : [r, r, r, low], fill });
        if (m.typing && q.v < 0.09) waiting(g, t, size * 0.44, ink, 1 - clamp(q.v / 0.09));
      });
      const pad = size * 0.9,
        inside = it =>
          m.typing ?
            Math.min(
              clamp((q.v - 0.08) / 0.12),
              clamp((q.h / q.H - 0.9) / 0.1),
              clamp((q.w - (mine ? q.W / 2 - it.x : it.x + it.w + q.W / 2)) / pad),
            )
          : 1,
        o = { fill: ink, res: scale(g) };
      g.group({ x: -X, y: -q.H / 2 }, () => {
        for (const it of lay(m.text, pad - q.W / 2, 0, size, { max: max - pad * 2 }).words)
          put(g, it, { a: inside(it) }, o);
      });
    });
    return q;
  },
);
const veiled = (g, side, w, h, fade, fill, k) => {
  if (k > 0)
    panel(g, {
      y: (side * (h - fade)) / 2,
      w,
      h: fade,
      r: [0, 0, 0, 0],
      fill,
      top: side < 0 ? k : 0,
      bottom: side < 0 ? 0 : k,
    });
};
/* A talk: messages as in bubble, the newest at the foot. Each one makes its room and lifts what was said before, which fades into `fill` and is cut at the top of the box. */
export const chat = piece(
  (g, t, c, { messages, w = 361, h = 480, gap = 8, size = 16, max = w * 0.76, fade = 32, fill = c.paper }) =>
    g.clip([0, 1, w + 4, h + 2], () => {
      let y = h / 2;
      for (const m of [...messages].reverse()) {
        const q = talk(t, m, size, max);
        if (q.u <= 0) continue;
        g.group({ x: ((m.mine ? 1 : -1) * (w - q.W)) / 2, y: y - q.H / 2 }, () => bubble(g, t, { max, size, ...m }));
        y -= (q.h + gap) * q.come;
        if (y < -h / 2 - fade) break;
      }
      veiled(g, -1, w + 4, h, fade, fill, clamp((-h / 2 - y - gap) / fade));
    }),
);
/* A window on something longer. draw(w, y) draws downwards from 0, the top of the list. y is how far it is scrolled, a number or moves. length is the height of all of it; edges with more behind them fade into `fill`. */
export const scroller = piece(
  (g, t, c, { w = 393, h = 600, r = 0, y = 0, length = Infinity, fade = 32, fill = c.paper, draw }) => {
    const at = follow(t, y, 8, 2),
      edge = (side, k) => veiled(g, side, w, h, fade, fill, k);
    g.clip([0, 0, w, h, r], () => {
      g.group({ y: -h / 2 - at }, () => draw(w, at));
      edge(-1, clamp(at / fade));
      edge(1, clamp((length - h - at) / fade));
    });
    return at;
  },
);
/* A line of a list: a picture or an icon, a title, a note under it, and at the right a value or what end(g, t) draws. */
export const row = piece(
  (g, t, c, { w = 361, h = 64, icon: pic, tex, title = "", note, value, end, press, size = 16 }) => {
    const d = h - 18,
      left = pic || tex ? d + 13 : 0,
      dip = held(t, press),
      k = clamp(dip),
      half = (w - left) * 0.5,
      l = value === undefined ? 0 : Math.min(half, wide(String(value), size)) + 10;
    g.group({ s: 1 - 0.015 * dip }, () => {
      if (k > 0) g.box({ w: w + 16, h, r: 14, fill: tone(c, 0.07), a: k });
      if (tex) g.group({ x: (d - w) / 2 }, () => photo(g, tex, { w: d, h: d, r: 11 }));
      else if (pic)
        g.group({ x: (d - w) / 2 }, () => {
          g.box({ w: d, h: d, r: 11, fill: tone(c, 0.08) });
          icon(g, pic, { size: d * 0.5 });
        });
      text(g, title, left - w / 2, note ? -size * 0.62 : 0, size, {
        weight: 550,
        cut: w - left - Math.max(l, end ? 40 : 0),
      });
      if (note)
        text(g, note, left - w / 2, size * 0.68, size * 0.86, {
          fill: c.quiet,
          cut: w - left - Math.max(l, end ? 40 : 0),
        });
      if (value !== undefined) text(g, value, w / 2, 0, size, { align: 1, fill: c.quiet, cut: half });
      if (end) g.group({ x: w / 2 }, () => end(g, t));
    });
  },
);
