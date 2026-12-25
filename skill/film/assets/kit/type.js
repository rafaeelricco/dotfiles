/* Words. Each word or letter is one texture used as a stencil, so its colour, gradient, wipe, blur and light come from the stage.
   A font is { family, weight, track (space between letters, in ems), style }. Sizes are pixels.
   Arabic and Hebrew stand from right to left and move by word, never by letter; a wipe and the way to sing called fill still run from the left. An emoji keeps its own colours when it stands alone between spaces or moves by letter. */
import { texture } from "./stage.js";
import {
  blend,
  clamp,
  halton,
  inC,
  inOutS,
  leave,
  lerp,
  outC,
  outQ,
  ramp,
  rnd,
  settle,
  smooth,
  spring,
  surge,
  toLinear,
  wob,
} from "./math.js";

let BASE = { family: "sans-serif", weight: 500, track: -0.02, style: "normal" };
/* The font every call uses unless it names another. */
export const useFont = f => {
  BASE = { ...BASE, ...f };
};
const full = f => (f ? { ...BASE, ...f } : BASE),
  key = f => `${f.family}|${f.weight}|${f.track}|${f.style}`,
  css = (f, size) =>
    `${f.style} ${f.weight} ${size}px "${f.family}", "Segoe UI", "Helvetica Neue", "Noto Sans", sans-serif`;
const probe = document.createElement("canvas").getContext("2d"),
  memo = new Map(),
  once = (k, f) => {
    let v = memo.get(k);
    if (v === undefined) memo.set(k, (v = f()));
    return v;
  };
const set = (x, f, size, s) => {
  x.font = css(f, size);
  x.textAlign = "left";
  x.direction = BACK.test(s) ? "rtl" : "ltr";
  x.letterSpacing = `${(f.track * size).toFixed(3)}px`;
  x.fontKerning = "normal";
};
const EM = 200,
  BACK = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
const metric = (s, f) =>
  once(`m${key(f)}|${s}`, () => {
    set(probe, f, EM, s);
    const m = probe.measureText(s);
    return {
      w: (m.width - f.track * EM) / EM,
      l: m.actualBoundingBoxLeft / EM,
      r: m.actualBoundingBoxRight / EM,
      a: m.actualBoundingBoxAscent / EM,
      d: m.actualBoundingBoxDescent / EM,
    };
  });
/* How wide a string is, in pixels. */
export const width = (s, size, font) => (s ? metric(s, full(font)).w * size : 0);
/* From the baseline up to the middle of the letters: small letters when there are any, capitals otherwise. */
const rise = (s, f) => metric(/[a-zà-ÿ]/.test(s) ? "x" : "H", f).a / 2;
/* How high its capitals are, in pixels. */
export const capHeight = (size, font) => metric("H", full(font)).a * size;

/* Textures of words, the longest unused first. Past 700 MB those are given back to the graphics card. */
const shelf = new Map();
let held = 0;
const shelved = (k, make) => {
  let v = shelf.get(k);
  if (v) {
    shelf.delete(k);
    shelf.set(k, v);
    return v;
  }
  v = make();
  shelf.set(k, v);
  held += v.bytes;
  for (const [old, q] of shelf) {
    if (held < 7e8 || q === v) break;
    held -= q.bytes;
    q.t.dispose();
    shelf.delete(old);
  }
  return v;
};
/* One string as a texture, 1.5 to 2.1 times as large as it is seen, at most 5800 pixels for one em, or 4900 pixels square. line above 0: only an outline that many ems wide, all of it outside the letters, because the contours of many fonts cross inside them.
   line below 0: the letters grown by that much. pen: the share of the outline that is drawn. */
function glyph(s, px, f, line = 0, pen = 1) {
  const q = Math.min(5793, 2 ** (Math.ceil(2 * Math.log2(Math.max(64, px * 1.5))) / 2));
  return shelved(`${key(f)}|${q}|${line}|${pen}|${s}`, () => {
    const m = metric(s, f),
      thick = Math.abs(line),
      pad = 0.06 + thick,
      left = Math.max(0, m.l) + pad,
      up = m.a + pad,
      w = left + Math.max(m.w, m.r) + pad,
      h = up + Math.max(0, m.d) + pad,
      k = Math.min(q, 8000 / w, Math.sqrt(2.4e7 / (w * h)));
    const c = document.createElement("canvas"),
      x = c.getContext("2d");
    c.width = Math.ceil(w * k);
    c.height = Math.ceil(h * k);
    set(x, f, k, s);
    x.fillStyle = x.strokeStyle = "#fff";
    if (line) {
      x.lineWidth = 2 * thick * k;
      x.lineJoin = "round";
      if (pen < 1) x.setLineDash([pen * 7 * k, 99 * k]);
      x.strokeText(s, left * k, up * k);
    }
    if (line > 0) x.globalCompositeOperation = "destination-out";
    x.fillText(s, left * k, up * k);
    return { t: texture(c), w: c.width / k, h: c.height / k, left, up, bytes: c.width * c.height * 5.4 };
  });
}

/* Splits a word into letters placed where the font's own kerning puts them. */
const parts = globalThis.Intl?.Segmenter ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
const split = s => (parts ? [...parts.segment(s)].map(q => q.segment) : [...s]);
const letters = (s, f) =>
  once(`l${key(f)}|${s}`, () => {
    if (BACK.test(s)) return [{ s, x: 0, w: metric(s, f).w }];
    let done = "";
    return split(s).map(c => {
      done += c;
      const w = metric(c, f).w;
      return { s: c, x: metric(done, f).w - w, w };
    });
  });

const vivid = s => once(`e${s}`, () => split(s).every(c => /\p{Emoji_Presentation}|\ufe0f/u.test(c)));
/* The words of a line from left to right. Those of a script that is read from the right stand the other way round. */
const seated = row => {
  const runs = [];
  for (const q of row) {
    const back = BACK.test(q.s);
    if (runs.at(-1)?.back === back) runs.at(-1).L.push(q);
    else runs.push({ back, L: [q] });
  }
  return (runs[0]?.back ? runs.reverse() : runs).flatMap(r => (r.back ? r.L.reverse() : r.L));
};

/* Places a text. Lines break at \n and at `max` pixels. x is the left edge, the middle or the right edge (align 0, .5, 1); y is the middle of the block.
   A word may carry its own look: pass a list of strings and { s, font, size, fill, ... }. */
export function layout(text, { size = 100, font, x = 0, y = 0, align = 0.5, max = Infinity, lh = 1.12, gap } = {}) {
  const f = full(font),
    space = gap ?? metric("n n", f).w - 2 * metric("n", f).w + f.track,
    rows = [[]],
    raw = (Array.isArray(text) ? text : text.split(/(\n)| +/).filter(Boolean)).map(q =>
      typeof q === "string" ? { s: q } : q,
    );
  let run = 0;
  for (const q of raw) {
    if (q.s === "\n") {
      rows.push([]);
      run = 0;
      continue;
    }
    const ff = full({ ...f, ...q.font }),
      z = q.size ?? size,
      w = q.w ?? metric(q.s, ff).w * z;
    if (rows.at(-1).length && run + space * size + w > max) {
      rows.push([]);
      run = 0;
    }
    run += (rows.at(-1).length ? space * size : 0) + w;
    rows.at(-1).push({ ...q, font: ff, size: z, w });
  }
  const all = raw.map(q => q.s).join(""),
    up = rise(all, f) * size,
    words = [];
  let i = 0,
    n = 0,
    wide = 0;
  rows.forEach((row, r) => {
    const w = row.reduce((s, q, k) => s + q.w + (k ? space * size : 0), 0),
      base = y + (r - (rows.length - 1) / 2) * lh * size + up;
    let X = x - w * align;
    wide = Math.max(wide, w);
    for (const q of seated(row)) {
      q.x = X;
      X += q.w + space * size;
    }
    row.forEach(q => {
      words.push({ ...q, i: i++, line: r, y: base, mid: up, n0: n });
      n += letters(q.s, q.font).length;
    });
  });
  const h = rows.length * lh * size;
  return {
    words,
    size,
    space: space * size,
    lines: rows.length,
    count: n,
    w: wide,
    h,
    left: x - wide * align,
    right: x + wide * (1 - align),
    top: y - h / 2,
    bottom: y + h / 2,
    x,
    y,
    align,
  };
}
/* The same places, one entry per letter. */
export const spell = L =>
  (L.spelled ??= {
    ...L,
    words: L.words.flatMap(w =>
      letters(w.s, w.font).map((c, k) => ({
        ...w,
        s: c.s,
        x: w.x + c.x * w.size,
        w: c.w * w.size,
        i: w.n0 + k,
        word: w.i,
        k,
      })),
    ),
  });

/* How many pixels of the frame one pixel here covers, so letters stay sharp when a group or the camera brings them closer. */
const zoom = (g, x, y) => {
  const [a, b] = g.project(x, y),
    [c, d] = g.project(x + 10, y),
    [e, f] = g.project(x, y + 10),
    k = Math.max(Math.hypot(c - a, d - b), Math.hypot(e - a, f - b)) / 10;
  return k > 0 ? Math.min(k, 99) : 1;
};
/* A texture for every weight would be too many, so weights go in steps of 25 from the font's own. The instants of one frame take the step below or the one above, and their average is the weight asked for. */
const near = (w, own, i) => clamp(own + Math.floor((w - own) / 25 + halton(i + 1, 13)) * 25, 1, 1000);
/* The width of a string in a weight between two steps, in ems. */
const wideAt = (s, f, w) => {
  const a = f.weight + Math.floor((w - f.weight) / 25) * 25,
    at = v => metric(s, { ...f, weight: clamp(v, 1, 1000) }).w;
  return lerp(at(a), at(a + 25), (w - a) / 25);
};
/* One blur is 24 readings and shows them as lumps. Each instant moves it a little, so a frame has hundreds. */
const blurred = (g, r) =>
  r > 2 ? { soften: r * 0.75, x: g.sub.lens[0] * r * 0.5, y: g.sub.lens[1] * r * 0.5 } : { soften: r, x: 0, y: 0 };
/* Runs 0 to 1 and back, so a gradient that moves has no seam. */
const mirror = u => 1 - Math.abs((((u % 2) + 2) % 2) - 1);
let relief = null;
/* For face.js: while draw runs, put lays down the shape of the letters' surface instead of their ink. f(glyph) gives [height, slope, the same slope a quarter turn on]. */
export const asRelief = (f, draw) => {
  relief = f;
  draw();
  relief = null;
};

/* Draws one word or letter from a layout.
   pose moves it about its own middle: dx, dy, z, s, sx, sy, rx, ry, rz, px and py (move the pivot, in ems), a, soften, blur, swap (another string in the same place), weight, clip ([x, y, w, h] in the layout's space), lit (0 to 1: how much of the glow and the shade is there, and clip then leaves those two whole),
   wipe and split ([0 to 1 across the piece, softness, colour]), tint ([colour, amount]), ghosts ([[dx, dy, colour], ...] behind it), flood (how high its ink stands, 0 to 1),
   trace ([share of the outline that is drawn, width in ems]), bands ({ tilt, about, list: [[from, to, dx], ...] } in ems), look (any of o, for this moment).
   o is the look: fill, fill2 or stops (colours over `span`, moved by `shift`), hdr, stroke (outline only, px), sheen [x, width, strength], split [x, softness, colour of all before it], shade [dx, dy, blur, colour, alpha], glow [radius, strength, colour], rim [px, colour].
   part: 'under' draws only what lies behind the letters, 'over' only the letters. */
export function put(g, it, pose = {}, o = {}, part) {
  const a = clamp(pose.a ?? 1) * (o.a ?? 1);
  if (a <= 0.003 || it.s === "") return;
  const z = it.size,
    s = pose.swap ?? it.s,
    font = pose.weight ? { ...it.font, weight: near(pose.weight, it.font.weight, g.sub.i) } : it.font,
    cx = it.x + it.w / 2 + (pose.px ?? 0) * z,
    cy = it.y - it.mid + (pose.py ?? 0) * z,
    scale = zoom(g, cx, cy);
  /* Only the camera coming close to a letter that is in the frame earns it a texture above 1448 pixels for one em; what flies past is seen too briefly. */
  const [mx, my] = g.project(cx, cy),
    here = Math.abs(mx) < g.W / 2 + (it.w * scale) / 2 && Math.abs(my) < g.H / 2 + z * scale,
    still = z * Math.max(o.res ?? 1, scale),
    seen = Math.max(
      here ? still : 0,
      Math.min(965, still * Math.max(1, (pose.s ?? 1) * Math.max(pose.sx ?? 1, pose.sy ?? 1))),
    ),
    shift = pose.swap || pose.weight ? (it.w - metric(s, font).w * z) / 2 : 0,
    left = it.x + shift;
  const look = { mask: true, lod: -1, ang: 0, ...o, ...pose.look },
    stops = pose.look?.stops ?? (pose.look?.fill || it.fill ? null : (it.stops ?? o.stops)),
    [from, to] = look.span ?? [it.x, it.x + it.w],
    { sheen, split } = look;
  const tint = c => (c && pose.tint?.[1] > 0.002 ? blend(c, pose.tint[0], clamp(pose.tint[1])) : c),
    hue = X => tint(ramp(stops, mirror((X - from) / (to - from) + (look.shift ?? 0))));
  for (const k of ["fill", "fill2", "fill3", "hdr"])
    if (it[k] !== undefined && pose.look?.[k] === undefined) look[k] = it[k];
  look.fill = tint(look.fill ?? "#ffffff");
  look.fill2 = tint(look.fill2);
  look.fill3 = tint(look.fill3);
  for (const k of ["x", "y", "z", "s", "rx", "ry", "rz", "clip", "stroke", "glow", "shade", "rim", "stops"])
    delete look[k];
  const ems = v => Math.round((v / z) * 500) / 500,
    stroke = ems(o.stroke ?? it.stroke ?? 0),
    soft = Math.max(o.soften ?? 0, pose.soften ?? 0),
    plain = c => ({
      fill: c,
      fill2: undefined,
      fill3: undefined,
      split: undefined,
      sheen: undefined,
      hdr: 1,
      mask: true,
      plain: true,
    });
  const lay = (line, blur, more = {}, pen = 1) => {
    const q = glyph(s, seen, font, line, pen),
      w = q.w * z,
      h = q.h * z,
      at = u => (q.left * z - shift + u * it.w) / w,
      f = blurred(g, blur),
      X = u => left + (u * q.w - q.left) * z,
      x = left - q.left * z + w / 2 - cx + f.x,
      y = it.y - q.up * z + h / 2 - cy + f.y,
      wipe = pose.wipe && [at(pose.wipe[0]), (pose.wipe[1] * it.w) / w];
    if (relief) {
      const b = { w, h, x, y, wipe },
        [height, slope, turned] = relief(q),
        [ax, ay] = g.project(0, 0),
        [bx, by] = g.project(10, 0),
        k = Math.hypot(bx - ax, by - ay);
      g.box({ ...b, tex: height });
      g.box({ ...b, tex: slope, add: 1, hdr: (bx - ax) / k });
      return g.box({ ...b, tex: turned, add: 1, hdr: (by - ay) / k });
    }
    const b = {
      ...look,
      mask: !vivid(s),
      cut: true,
      tex: q.t,
      w,
      h,
      x,
      y,
      wipe,
      soften: f.soften,
      a: 1,
      blur: pose.blur,
      split:
        pose.split ?
          [at(pose.split[0]), (pose.split[1] * it.w) / w, pose.split[2]]
        : split && [at((split[0] - it.x) / it.w), split[1] / w, split[2]],
      sheen: sheen && [at((sheen[0] - it.x) / it.w), sheen[1] / w, sheen[2]],
    };
    if (!stops || more.plain) return g.box({ ...b, ...more });
    /* A box holds three colours, so a word that spans more of them is drawn in strips. */
    const n = blur > 1 ? 1 : Math.max(1, Math.ceil((w / Math.abs(to - from)) * (stops.length - 1) * 0.75)),
      cut = v => v && [v[0] * n, v[1] * n, ...v.slice(2)];
    for (let k = 0; k < n; k++) {
      const part = v => v && [v[0] - k, ...v.slice(1)];
      g.box({
        ...b,
        crop: [k / n, 0, 1 / n, 1],
        w: w / n,
        x: b.x + ((k + 0.5) / n - 0.5) * w,
        fill: hue(X(k / n)),
        fill3: hue(X((k + 0.5) / n)),
        fill2: hue(X((k + 1) / n)),
        wipe: part(cut(b.wipe)),
        split: part(cut(b.split)),
        sheen: part(cut(b.sheen)),
        ...more,
      });
    }
  };
  const aura = () => {
    if (relief) return;
    if (o.shade) {
      const [x = 0, y = 0, r = 0, c = "#000000", k = 0.4] = o.shade;
      g.group({ x, y, a: k }, () => lay(stroke, Math.max(soft, r), plain(c)));
    }
    if (o.glow) {
      const [r, k = 1, c] = o.glow;
      for (const [u, v] of [
        [1, 0.45],
        [0.4, 0.55],
      ])
        lay(stroke, r * u, { ...(c && plain(c)), add: 1, hdr: k * v });
    }
  };
  const behind = () => {
    if (relief) return;
    if (o.rim) lay(-ems(o.rim[0]), soft, plain(o.rim[1]));
    for (const [x, y, c] of pose.ghosts ?? []) g.group({ x, y }, () => lay(stroke, soft, plain(c)));
  };
  const front = () => {
    const line = pose.trace && Math.floor(pose.trace[1] * 500 + halton(g.sub.i + 1, 13)) / 500;
    if (line) lay(line, soft, {}, Math.ceil(clamp(pose.trace[0]) * 64) / 64);
    if (pose.flood === undefined) return lay(stroke, soft);
    /* The ink is a little larger than the letter while there is an outline, or a hair of the ground would show between them. */
    const m = metric(s, font),
      low = it.mid + (m.d + 0.04) * z,
      high = low - (m.a + m.d + 0.1) * z * pose.flood;
    if (pose.flood > 0)
      g.clip([0, (low + high) / 2 + z, 1e5, low - high + 2 * z, 0, 0.05 * z], () =>
        lay(line ? -ems((line * z) / 2) : stroke, soft),
      );
  };
  const body = () => {
    if (part !== "over") {
      if (pose.lit === undefined) aura();
      behind();
    }
    if (part !== "under") front();
  };
  const banded = f => {
    const { tilt = 0, about: [ax, ay] = [0, 0], list } = pose.bands;
    for (const [y0, y1, dx] of list)
      g.group({ x: ax * z, y: ay * z, rz: tilt }, () =>
        g.clip([0, ((y0 + y1) / 2) * z, 1e5, (y1 - y0) * z + 1.2], () =>
          g.group({ x: dx * z }, () => g.group({ rz: -tilt }, () => g.group({ x: -ax * z, y: -ay * z }, f))),
        ),
      );
  };
  const all = f =>
    g.group(
      {
        x: cx + (pose.dx ?? 0),
        y: cy + (pose.dy ?? 0),
        z: (o.z ?? 0) + (pose.z ?? 0),
        s: (o.s ?? 1) * (pose.s ?? 1),
        sx: pose.sx,
        sy: pose.sy,
        rx: (o.rx ?? 0) + (pose.rx ?? 0),
        ry: (o.ry ?? 0) + (pose.ry ?? 0),
        rz: (o.rz ?? 0) + (pose.rz ?? 0),
        a,
      },
      () => (pose.bands ? banded(f) : f()),
    );
  const cut = (c, f) => (c ? g.clip(c, f) : f());
  cut(o.clip, () => {
    if (pose.lit !== undefined && part !== "over") all(() => g.group({ a: pose.lit }, aura));
    cut(pose.clip, () => all(body));
  });
}

const mid = it => it.x + it.w / 2;
/* What a move carries when nothing else is asked: by (letter, word, line or text), step, last, order. */
const move = (f, usual) => Object.assign(f, usual);
/* An edge that hides what lies below a body (side 1) or above it (side -1), for things that come out of it or go into it, and how far a body goes to be hidden by it. up and down: how far its lines reach from the baseline, in ems.
   d: how far the body still is from its place. Over the last twentieth of an em, when the edge has nothing left to hide, it moves away, so it cuts no movement of letters at rest. */
const slit = (it, z, side, d) => {
    if (d <= 0) return;
    const open = 0.6 * z * clamp(1 - d / (0.05 * z)),
      edge = side > 0 ? it.y + (it.down + 0.05) * z + open : it.y - it.deep - (it.up + 0.05) * z - open;
    return [mid(it), edge - side * 5e3, it.w + 8 * z, 1e4];
  },
  hidden = (it, z) => (it.up + it.down + 0.06) * z + it.deep;
/* A place on a drum that turns away above and below, a in radians. */
const drumAt = (a, z) => ({
  dy: 1.17 * z * Math.sin(a),
  z: 1.17 * z * (Math.cos(a) - 1),
  rx: -a,
  a: Math.max(0, Math.cos(a)) ** 1.9,
});
/* Seconds at the middle of this frame, the same for all its instants: for things that change by steps, so that no frame shows two of them. */
const still = (g, u) => u - g.time + Math.round(g.time * g.fps) / g.fps;
const DOTS = "ABCDEFGHKLMNOPRSTUVXYZ",
  dots = "abcdefghijklmnopqrstuvxyz",
  NUMS = "0123456789";
/* Letters of the same kind and nearly the same width, so a line does not shake while they change. */
const like = (c, f) =>
  once(`k${key(f)}|${c}`, () => {
    const w = metric(c, f).w,
      off = q => Math.abs(metric(q, f).w - w),
      set =
        /[0-9]/.test(c) ? NUMS
        : /\p{Lu}/u.test(c) ? DOTS
        : /\p{L}/u.test(c) ? dots
        : "";
    return set ?
        [...set]
          .filter(q => q !== c)
          .sort((a, b) => off(a) - off(b))
          .slice(0, 6)
      : [c];
  });
/* Strips across a body that is cut along a slant, dx(k) ems each, k counted from the one in the middle. */
const SLANT = -0.2,
  cuts = (it, z, dx, high = 0.34) => {
    const n = Math.ceil((0.75 + (0.1 * it.w) / z) / high);
    return {
      tilt: SLANT,
      list: Array.from({ length: 2 * n + 1 }, (_, i) => [(i - n - 0.5) * high, (i - n + 0.5) * high, dx(i - n)]),
    };
  };
/* A piece s times as large and that much farther from the middle of the text, so pieces keep clear of each other. more: how much farther still. */
const apart = (it, s, more = 1) => ({
  s,
  dx: more * (s - 1) * (mid(it) - it.ox),
  dy: more * (s - 1) * (it.y - it.mid - it.oy),
});
const strikes = v => v < 0.045 || (v > 0.13 && v < 0.17) || v > 0.29;

/* Ways in. u is seconds since this body appeared: it is one frame old when it is first seen, so no frame is spent on something that cannot be seen yet. z is its size, it the body: a letter, a word, a line or the whole text.
   Things come in solid and move, unless being soft is the point. Each comes to rest by itself. */
export const IN = {
  /* there on one frame */
  cut: () => ({}),
  /* quiet: appears while it drifts up a little */
  fade: (u, z) => ({ a: 1 - (1 - clamp(u / 0.75)) ** 2, dy: 0.12 * z * (1 - outC(u / 1.2)) }),
  /* solid, from one line below, fast and then a long rest */
  rise: (u, z) => ({ dy: 1.36 * z * (1 - settle(u)) }),
  /* up out of a slit under the line */
  mask: (u, z, it) => {
    const e = 1 - settle(u / 0.9),
      d = hidden(it, z) * e;
    return { dy: d, lit: (1 - e) ** 6, clip: slit(it, z, 1, d) };
  },
  /* falls out of a slit above and gives as it lands, 0.2 s after it appears */
  drop: (u, z, it) => {
    const f = clamp(u / 0.2),
      v = Math.max(0, u - 0.2),
      e = Math.exp(-9 * v) * Math.sin(24 * v),
      d = ((it.up - 0.1) * z + it.deep) * (1 - 0.35 * f - 0.65 * f * f);
    return {
      dy: -d,
      sy: 1 - 0.24 * e,
      sx: 1 + 0.09 * e,
      py: it.mid / z,
      lit: (0.35 * f + 0.65 * f * f) ** 6,
      clip: slit(it, z, -1, d),
    };
  },
  /* grows past its size and springs back, less the wider it is, so it never reaches its neighbour */
  pop: (u, z, it) => ({
    s: 0.4 + 0.6 * spring(u, (20 / Math.PI) * Math.log(1 / Math.min(0.13, (0.17 * z) / it.w)), 20),
  }),
  /* hits from a third too large, nearly home after 3 frames */
  punch: (u, z, it) => ({
    s: 1 + (it.k === undefined ? 0.35 : 0.2) * Math.exp(-u / 0.04),
    px: it.body ? 0 : -it.w / 2 / z,
  }),
  /* comes into focus as it rises */
  blur: (u, z) => ({ a: u / 0.09, dy: 0.5 * z * (1 - outQ(u / 0.42)), soften: 0.28 * z * (1 - outC(u / 0.45)) }),
  /* stands up from the baseline */
  flip: (u, z, it) => ({ rx: -1.4 * (1 - spring(u, 8, 11)), py: it.mid / z }),
  /* opens like a door on its left edge */
  door: (u, z, it) => ({ ry: 1.3 * (1 - spring(u, 7, 9)), px: -it.w / 2 / z }),
  /* shoots up from the baseline like rubber */
  stretch: (u, z, it) => {
    const e = 0.05 + 0.95 * spring(u, 10, 17);
    return { sy: e, sx: 1 + 0.14 * (1 - e), py: it.mid / z };
  },
  /* from the right, one after another */
  slide: (u, z) => ({ dx: 2 * z * (1 - settle(u / 0.8)) }),
  /* the letters start wide apart and draw together */
  spread: move((u, z, it) => ({ dx: (mid(it) - it.ox) * 0.9 * (1 - settle(u / 1.2)) }), { by: "letter", step: 0 }),
  /* past the viewer from behind, each from its own side, the middle first */
  fly: move(
    (u, z, it) => {
      const e = 1 - settle(u / 1.1),
        r = k => (rnd(it.i + 1, k) * 2 - 1) * e;
      return { ...apart(it, 1 + 2.8 * e, 1.3), rz: 0.4 * r(4), rx: 0.8 * r(5), ry: 0.8 * r(6) };
    },
    { order: "middle" },
  ),
  /* a soft edge uncovers the line while it slides a little */
  wipe: move(
    (u, z, it) => {
      const s = Math.min(0.5, ((it.body ? 0.7 : 0.12) * z) / it.w),
        e = 1 - (1 - clamp(u / 0.85)) ** 2;
      return { wipe: e < 1 ? [lerp(-0.3 * s, 1 + s, e), s] : undefined, dx: 0.3 * z * (1 - outC(u / 0.95)) };
    },
    { by: "line" },
  ),
  /* a tube that fails twice and then catches; for light letters on a dark ground */
  neon: (u, z, it, o) => {
    const v = u * lerp(0.85, 1.2, rnd(it.i, 7)),
      k = o.hdr ?? 1.4;
    return { look: { hdr: strikes(v) ? k * (1 + 0.7 * Math.exp(-7 * Math.max(0, v - 0.29))) : 0.1 } };
  },
  /* wrong letters until its own turns up. hold: how long, wrong: their colour */
  scramble: move(
    (u, z, it, o, g) => {
      const v = still(g, u),
        n = Math.floor(v / 0.066 + 0.01);
      return v < (o.hold ?? 0.35) ?
          {
            swap: split(it.s)
              .map((c, k) => (q => q[Math.floor(rnd(it.i * 97 + n + k * 13, 3) * q.length)])(like(c, it.font)))
              .join(""),
            look: o.wrong ? { fill: o.wrong } : undefined,
          }
        : {};
    },
    { by: "letter" },
  ),
  /* torn into strips that jump every 3 frames, with red and blue left beside it */
  glitch: (u, z, it, o, g) => {
    const v = still(g, u),
      n = Math.floor(v / 0.05 + 0.01),
      e = 1 - v / 0.4,
      j = k => rnd(n * 17 + k + it.i * 5, 4) * 2 - 1;
    return e <= 0 ?
        {}
      : {
          bands: {
            list: Array.from({ length: 7 }, (_, k) => [
              -1.1 + k * 0.32,
              -0.78 + k * 0.32,
              rnd(n * 7 + k + it.i * 3, 2) < 0.45 ? j(k) * 0.6 * e : 0,
            ]),
          },
          ghosts: [
            [j(31) * 0.1 * z * e, 0, "#ff2d55"],
            [-j(31) * 0.1 * z * e, 0, "#18c8ff"],
          ],
        };
  },
  /* cut along a slant into slices that slide back into one line */
  slice: move(
    (u, z, it) =>
      u > 1.1 ?
        {}
      : {
          bands: cuts(
            it,
            z,
            k => (k % 2 ? 1 : -1) * (it.body ? 0.75 : 0.3) * (1 - settle((u - Math.abs(k) * 0.017) / 0.95)),
          ),
        },
    { by: "line" },
  ),
  /* starts as a hairline and puts on weight; needs a font with a weight axis */
  weight: (u, z, it) => {
    const w = clamp(lerp(100, it.font.weight, spring(u, 6, 8)), 100, 900);
    return { weight: w, room: wideAt(it.s, it.font, w) / metric(it.s, it.font).w };
  },
  /* a pen draws the outline, then ink rises in it */
  trace: (u, z) =>
    u > 1 ?
      {}
    : {
        trace: [1 - (1 - clamp(u / 0.75)) ** 2, (1.3 / z + 0.0033) * (1 - smooth(0.6, 1, u))],
        flood: inOutS((u - 0.3) / 0.7),
      },
  /* the whole text falls on the page like a stamp and lands after 0.19 s */
  stamp: move(
    (u, z, it) => {
      const e = 1 - clamp(u / 0.19) ** 2;
      return it.body ?
          { s: 1 + 1.65 * e, rz: 0.3 * e }
        : { s: 1 + (it.k === undefined ? 0.4 : 0.22) * e, px: -it.w / 2 / z };
    },
    { by: "text" },
  ),
  /* turns up on a drum */
  roll: move((u, z) => drumAt(1.3 * (1 - outC(u / 0.45)), z), { by: "line" }),
};
/* Ways out. p runs 0 to 1 over `last` seconds. Most gather speed and are gone at their fastest. */
export const OUT = {
  /* gone on one frame */
  cut: move(() => ({}), { last: 0 }),
  /* sinks back into the ground */
  fade: (p, z) => ({ a: 1 - p, dy: -0.1 * z * p * p }),
  /* up and away */
  lift: (p, z) => {
    const e = leave(p);
    return { dy: -1.1 * z * e, a: 1 - smooth(0.45, 1, e) };
  },
  /* down and away, the last line first, so none falls through another */
  sink: move(
    (p, z) => {
      const e = leave(p);
      return { dy: 1.1 * z * e, a: 1 - smooth(0.45, 1, e) };
    },
    { order: "last" },
  ),
  /* up into a slit above the line */
  mask: (p, z, it) => {
    const e = inC(p),
      d = hidden(it, z) * e;
    return { dy: -d, lit: (1 - e) ** 6, clip: slit(it, z, -1, d) };
  },
  /* loses focus as it lifts */
  blur: (p, z) => ({ a: 1 - smooth(0.2, 1, p), soften: 0.28 * z * p, dy: -0.37 * z * p * p }),
  /* swells a little, then closes to nothing */
  shrink: (p, z, it) => {
    const k = Math.min(0.22, (0.25 * z) / it.w);
    return { s: Math.max(0.001, 1 + k * p - (1 + k) * p ** 4) };
  },
  /* the whole text goes past the viewer */
  grow: move((p, z, it) => ({ ...apart(it, 1 / (1 - 0.95 * inC(p))), a: 1 - smooth(0.82, 1, p) }), {
    by: "text",
    last: 0.5,
    order: "edges",
  }),
  /* a soft edge clears the line from its beginning */
  wipe: move(
    (p, z, it) => {
      const s = Math.min(0.5, ((it.body ? 0.7 : 0.12) * z) / it.w);
      return { wipe: [lerp(-0.5 * s, 1 + s, p ** 1.6), -s], dx: 0.3 * z * inC(p) };
    },
    { by: "line", last: 0.5 },
  ),
  /* off to the left, one after another */
  slide: (p, z) => {
    const e = leave(p);
    return { dx: -2 * z * e, a: 1 - smooth(0.5, 1, e) };
  },
  /* lets go and drops out of the frame, turning as it falls; the last line first */
  fall: move(
    (p, z, it, o, g) => ({
      dy: (g.H / 2 - g.project(mid(it), it.top)[1] + 0.8 * z) * p * p,
      rz: (rnd(it.i + 1, 1) * 2 - 1) * Math.min(0.9, (1.6 * z) / it.w) * p * p,
    }),
    { last: 0.75, order: "last" },
  ),
  /* bursts past the viewer, the ends first */
  scatter: move(
    (p, z, it) => {
      const e = inC(p),
        r = k => (rnd(it.i + 1, k) * 2 - 1) * e;
      return {
        ...apart(it, 1 / (1 - 0.8 * e), 2),
        rz: 0.6 * r(4),
        rx: 1.4 * r(5),
        ry: 1.4 * r(6),
        a: 1 - smooth(0.85, 1, p),
      };
    },
    { by: "letter", last: 0.6, order: "edges" },
  ),
  /* turns away on a drum */
  roll: move((p, z) => drumAt(-1.4 * inC(p), z), { by: "line" }),
  /* cut along a slant into slices that slide apart */
  slice: move(
    (p, z, it) => {
      const e = leave(p);
      return { bands: cuts(it, z, k => (k % 2 ? 1 : -1) * (it.body ? 1.5 : 0.4) * e), a: 1 - smooth(0.6, 1, e) };
    },
    { by: "line", last: 0.45 },
  ),
  /* loses weight until a hairline is left */
  thin: move(
    (p, z, it) => {
      const w = lerp(it.font.weight, 100, inOutS(p / 0.9));
      return { weight: w, room: wideAt(it.s, it.font, w) / metric(it.s, it.font).w, a: 1 - smooth(0.8, 1, p) };
    },
    { last: 0.45 },
  ),
};
/* Who goes first: turns piece i of n into its place in the queue; k of m is its place on its own line. */
export const ORDER = {
  /* from the beginning */
  first: i => i,
  /* from the end */
  last: (i, n) => n - 1 - i,
  /* from the middle of each line outward */
  middle: (i, n, k, m) => Math.floor(Math.abs(k - (m - 1) / 2)) * 2,
  /* from both ends of each line inward */
  edges: (i, n, k, m) => m - 1 - Math.abs(k - (m - 1) / 2) * 2,
  /* one at a time, in no order */
  chance: (i, n) =>
    once(`o${n}`, () => {
      const q = Array.from({ length: n }, (_, k) => k).sort((a, b) => rnd(a, 9) - rnd(b, 9));
      return q.map((_, k) => q.indexOf(k));
    })[i] ?? i,
  /* all at once */
  together: () => 0,
};

const ADD = ["dx", "dy", "z", "rx", "ry", "rz"],
  TIMES = ["s", "sx", "sy", "a", "room", "lit"];
/* Two poses at once. own: the weight of the font, from which two changes of weight add up. */
const join = (p, q, own = 0) => {
  const r = { ...p, ...q };
  for (const k of ADD) r[k] = (p[k] ?? 0) + (q[k] ?? 0);
  for (const k of TIMES) r[k] = (p[k] ?? 1) * (q[k] ?? 1);
  if ((p.lit ?? q.lit) === undefined) delete r.lit;
  if (p.weight && q.weight) r.weight = clamp(p.weight + q.weight - own, 1, 1000);
  r.soften = Math.max(p.soften ?? 0, q.soften ?? 0);
  r.look = p.look || q.look ? { ...p.look, ...q.look } : undefined;
  return r;
};
/* What a piece does when the body it belongs to moves: a word on a line, a letter in a word. The turn about the body's pivot becomes a turn about the piece's own middle and a shift, so two moves with different pivots can be joined. */
const ride = (p, b, it) => {
  const { px = 0, py = 0, ...q } = p,
    r = b.size / it.size,
    x = mid(b) - mid(it) + px * b.size,
    y = b.y - b.mid - it.y + it.mid + py * b.size;
  if (x || y) {
    const { s = 1, sx = 1, sy = 1, rx = 0, ry = 0, rz = 0 } = p,
      X = s * sx * x,
      Y = s * sy * y,
      u = X * Math.cos(rz) - Y * Math.sin(rz),
      v = X * Math.sin(rz) + Y * Math.cos(rz),
      d = v * Math.sin(rx);
    q.dx = (p.dx ?? 0) + x - u * Math.cos(ry) - d * Math.sin(ry);
    q.dy = (p.dy ?? 0) + y - v * Math.cos(rx);
    q.z = (p.z ?? 0) + u * Math.sin(ry) - d * Math.cos(ry);
    if (p.bands)
      q.bands = { ...p.bands, about: [x / it.size, y / it.size], list: p.bands.list.map(e => e.map(n => n * r)) };
  }
  if (b !== it)
    for (const k of ["wipe", "split"])
      if (p[k]) q[k] = [(b.x + p[k][0] * b.w - it.x) / it.w, (p[k][1] * b.w) / it.w, ...p[k].slice(2)];
  return q;
};
const queue = (name, B, by) => {
  const f = pick(ORDER, name, "order");
  return b => {
    const R = by === "letter" || by === "word" ? B.filter(q => q.line === b.line) : B;
    return f(b.i, B.length, R.indexOf(b), R.length);
  };
};
const pick = (set, name, what) =>
  typeof name === "function" ? name : (
    (set[name]
    ?? (() => {
      throw new Error(`no ${what} is called "${name}"; there are: ${Object.keys(set).join(", ")}`);
    })())
  );
/* The first instant of a frame, on the clock t, so nothing is half there for one frame. near 0.5 takes the frame nearest to moment s, near 0 the one on screen when s comes. */
const onset = (g, t, s, near = 0.5) => (Math.floor((s + g.time - t) * g.fps + near + 1e-3) - 0.5) / g.fps - g.time + t;
/* A moment: a number, or what a transcript gives: ['word', start, end], [start, end] or { at, end }. */
const moment = q =>
  typeof q === "number" ? [q, q]
  : Array.isArray(q) ? q.filter(v => typeof v === "number")
  : [q.at ?? q.start, q.end];
/* Light is mixed by amount, so a thin veil of white shows as much as a thick one of black. This makes a fade look even for ink of colour c. */
const luma = c => toLinear(c).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0),
  even = (a, c) => lerp(1 - (1 - a) ** 2.2, a ** 2.2, luma(c) ** 0.45);
/* How far a line stands from its final place while pieces of it are still to come. Each piece moves it by its own width; that slide is at its fastest when the piece appears. */
const slack = (row, t, align) => {
  const first = row.reduce((a, b) => (b.at < a.at ? b : a)),
    k0 = row.indexOf(first),
    end = q => q.it.x + q.it.w;
  return row.reduce(
    (s, q, k) =>
      s
      + (k === k0 ? 0
      : k > k0 ? (end(q) - end(row[k - 1])) * align
      : (q.it.x - row[k + 1].it.x) * (1 - align))
        * (1 - surge((t - q.at + 0.54) / 0.9)),
    0,
  );
};
/* Gives each piece the width it asks for and keeps the line on its alignment. Returns how far each one moves. */
const respace = (row, align) => {
  const wide = row.map(q => q.it.w * (q.pose.room ?? 1));
  let X = row[0].it.x - row.reduce((s, q, k) => s + wide[k] - q.it.w, 0) * align;
  return row.map((q, k) => {
    if (k) X += q.it.x - row[k - 1].it.x - row[k - 1].it.w;
    const at = X + wide[k] / 2;
    X += wide[k];
    return at - mid(q.it);
  });
};
const STEP = { letter: 0.03, word: 0.1, line: 0.12, text: 0 },
  AWAY = { letter: 0.012, word: 0.04, line: 0.05, text: 0 };

/* Puts letter `it` of layout L, moved by dx, where `on` wants it; draw then draws it at its place in the layout. */
const stand = (g, L, on, it, dx, draw) => {
  const X = mid(it) + dx,
    p = on(X - L.x, it.w);
  if (p) g.group(p, () => g.group({ x: -X, y: -L.y }, draw));
};

/* Speaks a layout: its pieces come in one after another, stay, and leave. Returns the box of every word as it stands now, { x (left), y (middle), w, size, at, on }, for mark().
   by: what moves as one: 'letter', 'word', 'line' or 'text'. at: the time of the first, or a list with the time of every word (letters follow inside their word). step: seconds between them.
   in / out: a name from IN / OUT or a function. until: when the first starts to leave, or gone: when the last has left, which is the frame the next line may start. last: how long one takes to leave; away: seconds between them.
   order / outOrder: a name from ORDER. flow: the line makes room for each piece before it comes and stays centred. heat: a colour each arrives in and cools from, or [colour, seconds]. live(t, it): a pose added all the time. hot: { index: look } for chosen words.
   on: circle(...) or curve(...), when the letters do not stand on a straight line; the boxes returned are then of no use. */
export function say(g, t, L, o = {}) {
  const { at = 0, until, gone, flow, live, heat, hot = {}, on, ...rest } = o,
    enter = pick(IN, o.in ?? "rise", "way in"),
    exit = pick(OUT, o.out ?? "lift", "way out"),
    byIn = o.by ?? enter.by ?? "word",
    byOut = o.by ?? exit.by ?? "word";
  const S = on || byIn === "letter" || byOut === "letter" ? spell(L).words : L.words,
    w0 = L.words[0];
  if (!w0) return [];
  const rows = Array.from({ length: L.lines }, (_, r) => L.words.filter(w => w.line === r).sort((a, b) => a.x - b.x)),
    ink = R => {
      const m = R.map(w => metric(w.s, w.font));
      return {
        ox: L.x,
        oy: L.y,
        top: L.top,
        deep: 0,
        up: Math.max(...m.map(q => q.a)),
        down: Math.max(0.02, ...m.map(q => q.d)),
      };
    },
    place = rows.map(ink);
  const line = (R, i) => ({
      ...R[0],
      ...place[i],
      i,
      body: true,
      first: Math.min(...R.map(w => w.i)),
      w: R.at(-1).x + R.at(-1).w - R[0].x,
      size: Math.max(...R.map(w => w.size)),
    }),
    bodies = {
      letter: () => S.map(q => ({ ...q, ...place[q.line], first: q.word })),
      word: () => L.words.map(q => ({ ...q, ...place[q.line], first: q.i })),
      line: () => rows.map((R, i) => (R.length ? line(R, i) : null)),
      text: () => {
        const deep = L.h * (1 - 1 / L.lines);
        return [
          {
            ...w0,
            ...ink(L.words),
            i: 0,
            body: true,
            first: 0,
            x: L.left,
            w: L.w,
            y: w0.y + deep,
            mid: w0.y + deep - L.y,
            size: L.size,
            deep,
          },
        ];
      },
    },
    owner = (it, by) =>
      by === "letter" ? it.i
      : by === "word" ? (it.word ?? it.i)
      : by === "line" ? it.line
      : 0;
  const step = o.step ?? enter.step ?? STEP[byIn],
    away = o.away ?? exit.away ?? AWAY[byOut],
    last = o.last ?? exit.last ?? 0.35,
    B = bodies[byIn](),
    Q = byOut === byIn ? B : bodies[byOut](),
    first = queue(o.order ?? enter.order ?? "first", B, byIn),
    next = queue(o.outOrder ?? exit.order ?? "first", Q, byOut);
  const leaves = until ?? (gone === undefined ? Infinity : gone - last - (Q.length - 1) * away),
    [warm, cool = 0.5] = Array.isArray(heat) ? heat : [heat];
  const ins = B.map(b => {
    if (!b) return null;
    const s = Array.isArray(at) ? moment(at[b.first] ?? at.at(-1))[0] + (b.k ?? 0) * step : at + first(b) * step;
    return { b, s, on: t >= onset(g, t, s), pose: enter(Math.max(0, t - s) + 1 / g.fps, b.size, b, o, g) };
  });
  const outs = Q.map(b => {
    if (!b || leaves === Infinity) return null;
    const s = leaves + next(b) * away;
    return {
      b,
      off: t >= onset(g, t, s + last),
      pose: last && t > s ? exit(clamp((t - s) / last), b.size, b, o, g) : null,
    };
  });
  const inkOf = it => {
    const h = hot[it.word ?? it.i];
    return h?.fill ?? it.fill ?? (rest.stops ?? it.stops)?.[0] ?? rest.fill ?? "#ffffff";
  };
  const K = S.map(it => {
    const e = ins[owner(it, byIn)],
      x = outs[owner(it, byOut)];
    let pose = ride(e.pose, e.b, it);
    if (x?.pose) pose = join(pose, ride(x.pose, x.b, it), it.font.weight);
    if (live)
      pose = join(
        pose,
        ride(
          live(
            t,
            { ...it, ...place[it.line], from: rows[it.line][0].x, to: rows[it.line].at(-1).x + rows[it.line].at(-1).w },
            o,
            g,
          ) ?? {},
          it,
          it,
        ),
        it.font.weight,
      );
    if (pose.a < 1) pose.a = even(clamp(pose.a), inkOf(it));
    if (warm && !pose.tint) pose.tint = [warm, 1 - smooth(0.02, cool, t - e.s)];
    return { it, at: e.s, pose, on: e.on && !x?.off, off: 0 };
  });
  for (let r = 0; r < L.lines; r++) {
    const row = K.filter(q => q.it.line === r).sort((a, b) => a.it.x - b.it.x);
    if (!row.length) continue;
    const wide = row.some(q => q.pose.room > 0 && q.pose.room !== 1) ? respace(row, L.align) : null,
      d = flow && (byIn === "word" || byIn === "letter") ? slack(row, t, L.align) : 0;
    row.forEach((q, k) => {
      q.off = d + (wide?.[k] ?? 0);
      q.pose = {
        ...q.pose,
        dx: (q.pose.dx ?? 0) + q.off,
        clip: q.pose.clip && [q.pose.clip[0] + q.off, ...q.pose.clip.slice(1)],
      };
    });
  }
  if (rest.stops && !rest.span) rest.span = [L.left, L.right];
  const seen = K.filter(q => q.on),
    look = q => (hot[q.it.word ?? q.it.i] ? { ...rest, ...hot[q.it.word ?? q.it.i] } : rest),
    deep = seen.some(q => {
      const l = look(q);
      return l.shade || l.glow || l.rim || q.pose.ghosts;
    });
  const draw = (q, part) => {
    const f = () => put(g, q.it, q.pose, look(q), part);
    on ? stand(g, L, on, q.it, q.pose.dx, f) : f();
  };
  if (deep) for (const q of seen) draw(q, "under");
  for (const q of seen) draw(q, deep ? "over" : undefined);
  return L.words.map(w => {
    const own = K.filter(q => (q.it.word ?? q.it.i) === w.i),
      a = own[0],
      b = own.at(-1),
      side = (q, k) => mid(q.it) + (q.pose.dx ?? 0) + k * q.it.w * (q.pose.room ?? 1) * 0.5,
      x = side(a, -1);
    return {
      s: w.s,
      i: w.i,
      x,
      w: side(b, 1) - x,
      y: w.y - w.mid + (a.pose.dy ?? 0),
      size: w.size,
      at: a.at,
      on: a.on,
    };
  });
}
/* One line, no movement. Returns its layout. */
export const label = (g, s, x, y, size, o = {}) => {
  const { font, align = 0.5, lh, max, ...look } = o,
    L = layout(s, { size, font, x, y, align, lh, max });
  if (look.stops) look.span ??= [L.left, L.right];
  for (const part of look.shade || look.glow || look.rim ? ["under", "over"] : [undefined])
    for (const w of L.words) put(g, w, {}, look, part);
  return L;
};

/* What letters do while they stay: each returns a function for `live`. */
export const LIVE = {
  /* a swell that runs along the line: height in ems, speed, length in ems */
  wave:
    (h = 0.08, speed = 3, long = 5) =>
    (t, it) => ({ dy: h * it.size * Math.sin(t * speed - ((mid(it) / it.size) * 2 * Math.PI) / long) }),
  /* redrawn by hand many times a second: amount in ems, times a second */
  jitter:
    (h = 0.02, rate = 12) =>
    (t, it, o, g) => {
      const n = Math.floor(still(g, t) * rate + 0.01),
        r = k => rnd(n * 31 + it.i, k) * 2 - 1;
      return { dx: h * it.size * r(1), dy: h * it.size * r(2), rz: h * r(3) };
    },
  /* floats, each piece on its own: amount in ems, speed */
  drift:
    (h = 0.05, rate = 0.5) =>
    (t, it) => ({
      dx: 0.3 * h * it.size * wob(t * rate, it.i * 3),
      dy: h * it.size * wob(t * rate, it.i * 3 + 1),
      rz: h * 0.6 * wob(t * rate, it.i * 3 + 2),
    }),
  /* a magnifier passes once along the line, and the letters make room: when, how long, how much larger, how wide in ems */
  lens:
    (at = 0, last = 1.8, grow = 0.55, wide = 1.3) =>
    (t, it) => {
      const s = 1 + grow * pass(t, it, at, last, wide);
      return { s, room: s, py: it.mid / it.size };
    },
  /* weight passes once along the line: when, how long, up to which weight, how wide in ems */
  swell:
    (at = 0, last = 1.8, to = 900, wide = 1.8) =>
    (t, it) => {
      const w = lerp(it.font.weight, to, pass(t, it, at, last, wide));
      return { weight: w, room: wideAt(it.s, it.font, w) / metric(it.s, it.font).w };
    },
};
/* A soft hill that travels along a line, 0 to 1 at one letter. It is about to touch the first letter when it starts and has just left the last one when it ends. */
const pass = (t, it, at, last, wide) => {
  const R = 1.55 * wide * it.size,
    u = clamp((t - at) / last),
    x = (mid(it) - lerp(it.from - R, it.to + R, lerp(u, inOutS(u), 0.5))) / R;
  return Math.abs(x) < 1 ? (1 - x * x) ** 2 : 0;
};
/* What a sung word does. u: seconds since its onset, one frame old on the frame of the onset itself; d: how long it is held; z: its size; c: { rest, fill, bright (1 when it gets lighter than it was, else 0) }. */
export const SING = {
  /* its colour runs through the word for as long as it is held, a gleam behind the front */
  fill: (u, d, z, it, c) => {
    const soft = (0.06 * z) / it.w,
      head = Math.min(0.4, (0.3 * z) / it.w),
      p = clamp(u / d),
      X = lerp(head, 1 + soft, p);
    return p < 1 ?
        {
          split: [X, soft, c.fill],
          look: {
            fill: c.rest,
            sheen: [it.x + X * it.w - 0.16 * z, 0.14 * z, 0.5 * c.bright * (1 - smooth(0.85, 1, p))],
          },
        }
      : {};
  },
  /* jumps on its onset and falls back */
  bounce: (u, d, z, it) => {
    const e = (u / 0.036) * Math.exp(1 - u / 0.036),
      v = Math.max(0, u - 0.19),
      land = Math.exp(-14 * v) * Math.sin(24 * v);
    return { dy: -0.24 * z * e, sy: 1 + 0.09 * e - 0.1 * land, sx: 1 - 0.04 * e + 0.04 * land, py: it.mid / z };
  },
  /* grows for as long as it is held while the others make room */
  grow: (u, d, z, it) => {
    const size = v => 0.08 * (1 - Math.exp(-v / 0.02)) + 0.32 * (1 - Math.exp(-v / 1.1)),
      s = 1 + (u < d ? size(u) : size(d) * Math.exp(-(((u - d) / 0.16) ** 1.5)));
    return { s, room: s, py: it.mid / z };
  },
  /* flares up on its onset and cools into its colour, which stays */
  stay: (u, d, z, it, c) => {
    const e = c.bright * (1 - clamp(u / 0.5)) ** 2.8;
    return {
      look: { fill: blend(c.fill, "#ffffff", 0.85 * e), hdr: 1 + 1.4 * e },
      dy: -0.05 * z * Math.exp(-u / 0.09),
    };
  },
};
/* Sung or spoken words over a layout. times: when each word starts and ends, in the order of the layout: [start, end], ['word', start, end] or { at, end }. Each word changes on the frame that is on screen when its sound starts.
   way: a name from SING or a function. rest: the colour before, fill: while it is sung, after: once it is over (fill unless given). in, at, out, until and the rest as in say; without `at` the line is there from the beginning.
   Returns what say returns, with p for each word: 0 before it, 0 to 1 while it is held, 1 after. */
export function sing(
  g,
  t,
  L,
  times,
  { way = "fill", rest = "#6f6f7a", fill = "#ffffff", after = fill, live, ...o } = {},
) {
  if (times.length !== L.words.length)
    throw new Error(
      `sing needs one time for each word: the text has ${L.words.length} words and there are ${times.length} times`,
    );
  const f = pick(SING, way, "way to sing"),
    start = q => onset(g, t, moment(q)[0], 0) + 0.5 / g.fps,
    T = times.map(q => {
      const s = start(q),
        [a, b = a + 0.3] = moment(q);
      return [s, Math.max(1.5 / g.fps, b - s)];
    }),
    bright = luma(fill) > luma(rest) ? 1 : 0;
  const sung = (t, it) => {
    const [s, d] = T[it.word ?? it.i],
      u = t - s;
    if (u < -0.5 / g.fps) return { look: { fill: rest } };
    const now = after === fill ? fill : blend(fill, after, smooth(0, 0.35, u - d));
    return join({ look: { fill: now } }, f(Math.max(0, u) + 1 / g.fps, d, it.size, it, { rest, fill: now, bright }));
  };
  const list = say(g, t, L, {
    in: "cut",
    at: -1e6,
    ...o,
    ...(Array.isArray(o.at) && { at: o.at.map(start) }),
    live: live ? (t, it, a, b) => join(sung(t, it), live(t, it, a, b)) : sung,
  });
  return list.map((w, i) => ({ ...w, p: clamp((t - T[i][0]) / T[i][1]) }));
}

/* Two places for letters that do not stand on a straight line, for `on` in say and sing. Each turns a distance along the text, in pixels from its middle (from its beginning with align 0), into where a letter w wide stands. With in: 'cut' the letters are simply there.
   Around a circle. turn: where the text begins or has its middle, in turns from the top. inside: the feet point outward, so it reads the right way round at the bottom (turn 0.5). spread: how far apart, 1 is the font's own. */
export const circle =
  (r, { turn = 0, x = 0, y = 0, inside = false, spread = 1 } = {}) =>
  d => {
    const th = turn * Math.PI * 2 + ((inside ? -1 : 1) * d * spread) / r;
    return { x: x + Math.sin(th) * r, y: y - Math.cos(th) * r, rz: th + (inside ? Math.PI : 0) };
  };
/* Along a line of points [[x, y], ...]. from: pixels before the text's place. A letter turns to the line between its own two sides, so it does not jerk where two points meet. */
export const curve = (pts, from = 0) => {
  const S = [0];
  for (let i = 1; i < pts.length; i++)
    S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const at = d => {
    let i = 1;
    while (i < pts.length - 1 && S[i] < d) i++;
    const u = (d - S[i - 1]) / (S[i] - S[i - 1]);
    return [lerp(pts[i - 1][0], pts[i][0], u), lerp(pts[i - 1][1], pts[i][1], u)];
  };
  return (d, w) => {
    const h = w / 2,
      m = from + d;
    if (m - h < 0 || m + h > S.at(-1)) return null;
    const [x, y] = at(m),
      [a, b] = at(m - h),
      [c, e] = at(m + h);
    return { x, y, rz: Math.atan2(e - b, c - a) };
  };
};
/* A number whose wheels roll. value may be a fraction: the last wheel then stands between two digits. All cells are equally wide while it runs; near `to`, the number it stops on, each takes the width of its own digit.
   A new digit rolls in while its place opens; below zero a minus stands in front. group: a comma after every three. places: the least number of digits. before and after stand beside it. Returns { left, right, w }. */
export function digits(
  g,
  value,
  x,
  y,
  size,
  { font, align = 0.5, to, places = 1, group = false, before = "", after = "", ...look } = {},
) {
  const f = full(font),
    v = Math.abs(value),
    up = metric("0", f).a * size,
    wide = s => (metric(s, f).w + f.track) * size,
    own = d => wide(String(d % 10)),
    cell = Math.max(...[...NUMS].map(own));
  /* How far wheel i has turned to its next digit: it turns with the last step of the ones below it. */
  const turned = i => smooth(0.1, 0.9, i ? (v % 10 ** i) - 10 ** i + 1 : v % 1),
    open = i => (i < places || v >= 10 ** i ? 1 : turned(i));
  let n = 1;
  while (n < 15 && open(n) > 0) n++;
  const wheels = Array.from({ length: n }, (_, k) => {
    const i = n - 1 - k,
      p = 10 ** i,
      d = Math.floor(v / p) % 10,
      blank = v < p && i >= places,
      e = turned(i),
      near = to === undefined ? 0 : 1 - smooth(0, 1, Math.abs(to - value) / p);
    return {
      i,
      d,
      e,
      blank,
      w: lerp(cell, lerp(own(blank ? 1 : d), own(d + 1), e), near) * open(i),
      comma: group && i && i % 3 === 0 ? open(i) : 0,
    };
  });
  const minus = smooth(0, 1, -value),
    wm = wide("\u2212") * minus,
    wb = before ? wide(before) : 0,
    wa = after ? wide(after) : 0,
    all = wheels.reduce((s, q) => s + q.w + q.comma * wide(","), wm + wb + wa),
    L = x - all * align;
  let X = L;
  const set = (s, cx, pose) => {
    const w = metric(s, f).w * size;
    put(g, { s, x: cx - w / 2, y: y + up / 2, w, mid: up / 2, size, font: f, i: 0 }, pose, look);
  };
  if (minus) set("\u2212", X + wm / 2, { a: minus });
  X += wm;
  if (before) set(before, X + wb / 2);
  X += wb;
  for (const q of wheels) {
    const cx = X + (q.w - f.track * size) / 2,
      h = up * 1.55,
      roll = (s, x, e) =>
        set(
          s,
          x,
          e ? { dy: e * h, lit: (1 - Math.abs(e)) ** 6, clip: [x, y, cell * 1.6, up * 1.56, 0, up * 0.14] } : {},
        );
    if (!q.blank) roll(String(q.d), cx, -q.e);
    if (q.e > 0) roll(String((q.d + 1) % 10), cx, 1 - q.e);
    X += q.w;
    if (q.comma) {
      if (!q.blank || q.e > 0) roll(",", X + (q.comma * wide(",") - f.track * size) / 2, q.blank ? 1 - q.e : 0);
      X += q.comma * wide(",");
    }
  }
  if (after) set(after, X + wa / 2);
  return { left: L, right: L + all, w: all };
}
/* A drum of words that turns. place: which item faces us, may be between two. pitch and radius in ems; around: how many show on each side; dim: how strong the ones beside it are; loop: after the last comes the first. */
export function drum(
  g,
  items,
  place,
  x,
  y,
  size,
  { font, align = 0, pitch = 1.25, radius = 2.6, around = 3, dim = 0.25, loop = false, ...look } = {},
) {
  const R = size * radius,
    step = pitch / radius;
  for (let k = Math.ceil(place - around); k <= place + around; k++) {
    const th = (k - place) * step,
      c = Math.cos(th);
    if ((!loop && (k < 0 || k >= items.length)) || Math.abs(th) > 1.34) continue;
    g.group(
      {
        x,
        y: y + Math.sin(th) * R,
        z: (c - 1) * R,
        rx: -th,
        a: lerp(dim, 1, clamp(1 - Math.abs(k - place) * 1.1)) * clamp(c * 2.2 - 0.5),
      },
      () =>
        layout(items[((k % items.length) + items.length) % items.length], { size, font, align }).words.forEach(w =>
          put(g, w, {}, look),
        ),
    );
  }
}
/* The same thing drawn at n earlier moments, dt seconds apart, each fade times as strong as the one after it. f(t, i) draws it. */
export const echo = (g, t, { n = 6, dt = 0.035, fade = 0.5 }, f) => {
  for (let i = n; i > 0; i--) g.group({ a: fade ** i }, () => f(t - i * dt, i));
  f(t, 0);
};
/* A line with copies of itself behind it. They slide out one after another from `at`, breathe while they stay, and are drawn back in from `until`, the farthest first. gap: ems between them; way: [x, y]; stops: their colours, from the nearest to the farthest. */
export function peel(
  g,
  t,
  L,
  {
    at = 0,
    until = Infinity,
    n = 8,
    gap = 0.17,
    way = [0, 1],
    stops = ["#a8a8a8", "#333333"],
    step = 0.035,
    ...look
  } = {},
) {
  for (let k = n; k > 0; k--) {
    const z = L.size,
      open = settle((t - at - (k - 1) * step) / 0.9) * (1 - inOutS((t - until - (n - k) * step) / 0.42)),
      d = gap * z * k * open * (1 + 0.05 * Math.sin((t - at) * 2.4 - k * 0.55));
    if (open < 0.003) continue;
    for (const w of L.words)
      put(
        g,
        w,
        { dx: way[0] * d, dy: way[1] * d },
        { ...look, fill: n > 1 ? ramp(stops, (k - 1) / (n - 1)) : stops[0] },
      );
  }
  for (const w of L.words) put(g, w, {}, look);
}
/* A board of flaps: every letter has its own tile and turns through a few others before its own comes. from: what the board shows first. step: seconds from tile to tile; turns: how many flaps fall at least; last: how long one falls.
   Returns { w, h, until }, until being when the last one lies still. */
export function flaps(
  g,
  t,
  text,
  {
    size = 100,
    font,
    x = 0,
    y = 0,
    at = 0,
    from = "",
    step = 0.05,
    turns = 4,
    last = 0.1,
    tile = "#1b1c21",
    fill = "#f6f1e4",
    ...look
  } = {},
) {
  const f = full(font),
    rows = text.toUpperCase().split("\n").map(split),
    old = from.toUpperCase().split("\n").map(split),
    cols = Math.max(...rows.map(r => r.length), ...old.map(r => r.length)),
    w = 0.9 * size,
    h = 1.3 * size,
    up = metric("H", f).a * size,
    W = cols * (w + 0.07 * size),
    H = rows.length * (h + 0.12 * size);
  let until = at;
  /* One half of a tile, the upper or the lower, in the plane of the group it is in. */
  const half = (s, side, shade = 0) =>
    g.clip([0, (side * h) / 4 + side * 0.5, w + 4, h / 2 - 1], () => {
      g.box({
        w,
        h,
        r: 0.09 * size,
        fill: blend(tile, "#ffffff", 0.05),
        fill2: blend(tile, "#000000", 0.12),
        ang: Math.PI / 2,
      });
      if (s && s !== " ") {
        const q = metric(s, f).w * size;
        put(
          g,
          { s, x: -q / 2, y: up / 2, w: q, mid: up / 2, size, font: f, i: 0 },
          { sx: Math.min(1, (w - 0.1 * size) / q) },
          { ...look, fill },
        );
      }
      if (shade > 0.003) g.box({ w, h, r: 0.09 * size, fill: "#000000", a: shade });
    });
  rows.forEach((row, r) =>
    Array.from({ length: cols }, (_, c) => {
      const i = r * cols + c,
        want = row[c] ?? " ",
        was = old[r]?.[c] ?? " ",
        n = want === was ? 0 : turns + Math.floor(rnd(i, 21) * 3),
        s0 = at + (c + r * 2) * step,
        show = k =>
          k <= 0 ? was
          : k >= n ? want
          : (want === " " ? DOTS
            : /[0-9]/.test(want) ? NUMS
            : DOTS)[Math.floor(rnd(i * 53 + k, 22) * (/[0-9]/.test(want) ? 10 : DOTS.length))];
      until = Math.max(until, s0 + n * last);
      const u = clamp((t - s0) / last, 0, n),
        k = Math.min(n - 1, Math.floor(u)),
        p = n && u < n ? u - k : 1,
        turn = Math.PI * p ** 1.7,
        now = show(k),
        next = show(k + 1);
      g.group({ x: x - W / 2 + (c + 0.5) * (w + 0.07 * size), y: y - H / 2 + (r + 0.5) * (h + 0.12 * size) }, () => {
        half(next, -1, 0.35 * Math.max(0, Math.cos(turn)));
        half(p < 1 ? now : next, 1, p < 1 ? 0.45 * Math.max(0, -Math.cos(turn)) : 0);
        if (p < 1)
          turn < Math.PI / 2 ?
            g.group({ rx: turn }, () => half(now, -1, 0.5 * Math.sin(turn)))
          : g.group({ rx: turn - Math.PI }, () => half(next, 1, 0.5 * Math.sin(turn)));
        for (const s of [-1, 1])
          g.box({
            x: (s * w) / 2 - s * 0.035 * size,
            w: 0.045 * size,
            h: 0.12 * size,
            r: 0.012 * size,
            fill: blend(tile, "#ffffff", 0.16),
          });
      });
    }),
  );
  return { w: W, h: H, until };
}

/* Marks a pen makes on a word. Each turns u, 0 to 1 along the stroke, into a place in ems from the left end of the word and the middle of its small letters; w is the word's width in ems. */
export const MARK = {
  /* a line below the word */
  under: (w, r) => u => [-0.05 + u * (w + 0.1), 0.42 - 0.05 * Math.sin(u * 2.6) + 0.02 * r(u * 3)],
  /* a wave below the word */
  wave: (w, r) => u => [
    -0.04 + u * (w + 0.08),
    0.45 + 0.055 * Math.sin(u * Math.max(2, Math.round(w * 2.2)) * 2 * Math.PI) + 0.01 * r(u * 3),
  ],
  /* a line through it */
  strike: (w, r) => u => [-0.08 + u * (w + 0.16), 0.05 - 0.09 * u + 0.025 * r(u * 3)],
  /* a loop around it that stays clear of the words beside it */
  loop: (w, r) => u => {
    const th = -2.3 + u * 2.13 * Math.PI,
      c = Math.cos(th),
      s = Math.sin(th),
      k = (0.985 + 0.05 * u + 0.012 * r(u * 5)) / (Math.abs(c) ** 4.5 + Math.abs(s) ** 4.5) ** (1 / 4.5),
      x = (w / 2 + 0.13) * c * k,
      y = 0.63 * s * k;
    return [w / 2 + x, -0.01 + y - (0.05 * x) / w];
  },
};
/* A pen stroke as a shape, drawn to share p of its length. It starts firm, ends light, and both ends are round. */
const stroke = (g, name, w, thick, seed, p) =>
  once(`s${name}|${w}|${thick}|${seed}|${p}`, () => {
    const at = MARK[name](w, x => wob(x + seed * 7.3, seed)),
      half = u =>
        (thick / 2)
        * Math.min(1, p / 0.02)
        * lerp(0.75, 1, smooth(0, 0.2, u))
        * lerp(1, 0.5, smooth(0.55, 1, u))
        * (1 + 0.09 * wob(u * 7 + seed, 5)),
      n = Math.ceil(140 * p) + 3,
      pos = [],
      ix = [];
    const turn = u => {
        const [a, b] = at(u - 2e-3),
          [c, d] = at(u + 2e-3);
        return Math.atan2(d - b, c - a);
      },
      fan = (u, a0) => {
        const [x, y] = at(u),
          o = pos.length / 3,
          r = half(u);
        pos.push(x, y, 0);
        for (let i = 0; i <= 12; i++)
          pos.push(x + r * Math.cos(a0 + (i / 12) * Math.PI), y + r * Math.sin(a0 + (i / 12) * Math.PI), 0);
        for (let i = 0; i < 12; i++) ix.push(o, o + i + 1, o + i + 2);
      };
    for (let i = 0; i <= n; i++) {
      const u = (p * i) / n,
        [x, y] = at(u),
        a = turn(u),
        r = half(u),
        o = pos.length / 3;
      pos.push(x - r * Math.sin(a), y + r * Math.cos(a), 0, x + r * Math.sin(a), y - r * Math.cos(a), 0);
      if (i < n) ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    }
    fan(0, turn(0) + Math.PI / 2);
    fan(p, turn(p) - Math.PI / 2);
    const q = new g.three.BufferGeometry();
    q.setAttribute("position", new g.three.BufferAttribute(new Float32Array(pos), 3));
    q.setIndex(ix);
    return q;
  });
/* Marks a word: b is a box { x (left), y (middle), w, size } from say, sing or spot. kind: a name from MARK, or 'block' for a marker laid behind the word, which has to be drawn before it. p runs 0 to 1. w: thickness.
   block returns the x its edge has reached: give the word split: [x, 1, colour] and its letters change colour exactly there. */
export function mark(g, b, p, kind, { size = b.size ?? 80, fill = "#ffffff", w = size * 0.075, seed = 1, ...o } = {}) {
  if (kind === "block") {
    const from = b.x - 0.09 * size,
      to = b.x + b.w + 0.09 * size,
      X = lerp(from, to, clamp(p));
    if (p > 0)
      g.box({ x: (from + X) / 2, y: b.y - 0.08 * size, w: X - from, h: 1.12 * size, r: 0.07 * size, fill, ...o });
    return X;
  }
  if (!MARK[kind]) throw new Error(`no mark is called "${kind}"; there are: ${Object.keys(MARK).join(", ")}, block`);
  if (p > 0)
    g.group({ x: b.x, y: b.y, s: size }, () =>
      g.shape({
        geo: stroke(
          g,
          kind,
          Math.round((b.w / size) * 100) / 100,
          Math.round((w / size) * 500) / 500,
          seed,
          Math.ceil(clamp(p) * 240) / 240,
        ),
        fill,
        ...o,
      }),
    );
}
/* The box around words i to j of a layout, for a mark that is drawn before the words. */
export const spot = (L, i, j = i) => {
  const a = L.words[i],
    b = L.words[j];
  return { x: a.x, y: a.y - a.mid, w: b.x + b.w - a.x, size: a.size };
};
/* n points inside the letters of a text, for a cloud that forms words: [[x, y], ...]. */
export function points(s, size, n, { font, seed = 1, ...o } = {}) {
  const L = layout(s, { size, font, ...o }),
    k = Math.min(1, 1600 / Math.max(1, L.w)),
    c = document.createElement("canvas"),
    x = c.getContext("2d", { willReadFrequently: true });
  c.width = Math.ceil((L.w + size) * k);
  c.height = Math.ceil((L.h + size) * k);
  x.fillStyle = "#fff";
  for (const w of L.words) {
    set(x, w.font, w.size * k, w.s);
    x.fillText(w.s, (w.x - L.left + size / 2) * k, (w.y - L.top + size / 2) * k);
  }
  const d = x.getImageData(0, 0, c.width, c.height).data,
    on = [];
  for (let i = 3, j = 0; i < d.length; i += 4, j++) if (d[i] > 127) on.push(j);
  return Array.from({ length: n }, (_, i) => {
    const j = on[Math.floor(((i + rnd(i, seed)) / n) * on.length)] ?? 0;
    return [
      ((j % c.width) + rnd(i, seed + 1)) / k - size / 2 + L.left,
      (Math.floor(j / c.width) + rnd(i, seed + 2)) / k - size / 2 + L.top,
    ];
  });
}
