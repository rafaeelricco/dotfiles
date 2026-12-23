/* Choreography of whole lines. type.js moves a word; this file carries a thought from one sentence into the next.
   Every phrase draws its words for the moment t and returns them as they are now: a list of { s, i, x (left), y (middle), w, size, a },
   with .box { x, y, w, h } around what can be seen, so a mark, an arrow or the next thing can hold on to a word.
   Times are seconds and distances pixels. What is left out is worked out from the size of the letters.
   One rule runs through all of it: the old thing leaves along one axis at its fastest, and on the next frame another thing is already moving the same way and braking. */
import { bezier, blend, clamp, ex, inv, leave, lerp, ramp, rng, rnd, settle, smooth, snap, surge } from "./math.js";
import { texture } from "./stage.js";
import { layout, put, spell } from "./type.js";

const total = list => list.reduce((s, v) => s + v, 0);
const WAYS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
/* The moment just before the frame at `t`. A change placed here never falls inside an open shutter, so no frame shows both sides of it. */
export const edge = (g, t) => (Math.round(t * g.fps) - 0.5) / g.fps;

/* A text laid out for this frame: it wraps before the edge, and a word too wide for the frame makes the whole text smaller. */
export function line(g, text, { size = 100, font, align, max = g.W * 0.86, lh, gap } = {}) {
  if (text.words) return text;
  const at = z => layout(text, { size: z, font, align, max, lh, gap }),
    L = at(size),
    wide = Math.max(...L.words.map(w => w.w));
  return wide > max ? at((size * max) / wide) : L;
}

/* Adds up what the moves ask of one word or letter: dx, dy, a, s (size about its middle) and sy (height from its baseline). */
const pose = (moves, it) =>
  moves.reduce(
    (p, m) => {
      const q = m(it) ?? {};
      return {
        dx: p.dx + (q.dx ?? 0),
        dy: p.dy + (q.dy ?? 0),
        a: p.a * (q.a ?? 1),
        s: p.s * (q.s ?? 1),
        sy: p.sy * (q.sy ?? 1),
      };
    },
    { dx: 0, dy: 0, a: 1, s: 1, sy: 1 },
  );
const around = list => {
  const on = list.filter(p => p.a > 0),
    side = (f, k) => (on.length ? Math[f](...on.map(k)) : 0),
    l = side("min", p => p.x),
    r = side("max", p => p.x + p.w),
    top = side("min", p => p.y - p.size / 2),
    end = side("max", p => p.y + p.size / 2);
  return Object.assign(list, { box: { x: (l + r) / 2, y: (top + end) / 2, w: r - l, h: end - top } });
};
const shift = (list, dx, dy, s = 1) => {
  const b = list.box;
  return Object.assign(
    list.map(p => ({ ...p, x: dx + p.x * s, y: dy + p.y * s, w: p.w * s, size: p.size * s })),
    { box: { x: dx + b.x * s, y: dy + b.y * s, w: b.w * s, h: b.h * s } },
  );
};

/* The colour a line has at x, for a stroke or a bar that takes the place of a letter. A gradient runs over the whole line, and back again past its end. */
const hue = (L, it, o, x) => {
  const S = it.fill ? null : (it.stops ?? o.stops),
    [a, b] = o.span ?? [L.left, L.right],
    u = Math.abs((x - a) / (b - a) + (o.shift ?? 0)) % 2;
  return S ? ramp(S, u > 1 ? 2 - u : u) : (it.fill ?? o.fill ?? "#ffffff");
};

/* A line and what happens to it: moves is a list made with the functions below. What they ask for adds up, so a line can still be rising while it already leaves.
   A word { s: '', w: 200 } draws nothing and keeps a place that wide for an object; read the place from the list this returns. */
export function speak(g, t, text, moves = [], o = {}) {
  const { size, font, x = 0, y = 0, align, max, lh, gap, ...look } = o,
    L = line(g, text, o),
    M = moves.map(m => m(t, L, g)),
    items = M.some(m => m.letters) ? spell(L).words : L.words;
  const P = items.map(it => {
      const p = pose(M, it);
      return { ...p, it, dx: p.dx + x, dy: p.dy + y };
    }),
    seen = P.filter(p => p.a > 0 && p.it.s !== "");
  if (look.stops && !look.span) look.span = [L.left, L.right];
  const v = M.map(m => m.veil)
    .filter(Boolean)
    .at(-1)?.(Math.min(...seen.map(p => p.it.x + p.dx)), Math.max(...seen.map(p => p.it.x + p.it.w + p.dx)));
  for (const { it, a, dx, dy, s, sy } of seen)
    put(
      g,
      it,
      { a, dx, dy, s, sy, py: sy === 1 ? 0 : it.mid / it.size, wipe: v && [(v.x - it.x - dx) / it.w, v.w / 2 / it.w] },
      look,
    );
  return around(
    L.words.map(w => {
      const own = P.filter(p => (p.it.word ?? p.it.i) === w.i),
        on = own.filter(p => p.a > 0),
        p = on[0] ?? own[0],
        q = on.at(-1) ?? p;
      return {
        s: w.s,
        i: w.i,
        x: p.it.x + p.dx,
        y: w.y - w.mid + p.dy,
        w: on.length ? q.it.x + q.dx + q.it.w - p.it.x - p.dx : w.w,
        size: w.size,
        a: p.a,
      };
    }),
  );
}

/* Moves anything the way a line moves: draw(t) runs inside the moved group, and the places it returns come back moved. size is what the moves measure by. */
export function carry(g, t, moves, draw, { size = 100, x = 0, y = 0 } = {}) {
  const L = { words: [], size, w: 0, left: 0, right: 0, lines: 1, align: 0.5 },
    p = pose(
      moves.map(m => m(t, L, g)),
      { i: 0, line: 0, size },
    );
  let list;
  if (p.a > 0)
    g.group({ x: x + p.dx, y: y + p.dy, s: p.s, a: p.a }, () => {
      list = draw(t);
    });
  return shift(list?.box ? list : around(list ?? []), x + p.dx, y + p.dy, p.s);
}

/* When each of n words comes: from one time and a step, or from a list. The last `late` words wait `pause` seconds first. */
const times = (n, { at = 0, step = 0.1, late = 0, pause = 0.47 }) =>
  Array.from({ length: n }, (_, i) =>
    Array.isArray(at) ?
      (at[i] ?? at.at(-1) + (i - at.length + 1) * step)
    : at + i * step + (i >= n - late ? pause + (i - n + late) * 0.3 : 0),
  );
/* How far each item of a row stands from its place while others are still to come. The slide is at its fastest when the item appears; items that follow each other within 0.2 s share one slide.
   An item that comes between two others needs its whole gap by then, so that slide starts earlier. */
const room = (t, at, len, align) => {
  const head = [],
    order = at.map((_, i) => i).sort((a, b) => at[a] - at[b]);
  order.forEach((i, k) => {
    head[i] = k && at[i] - at[order[k - 1]] < 0.199 ? head[order[k - 1]] : at[i];
  });
  const due = at.map((a, j) =>
      head[j] > head[order[0]] ?
        len[j] * (1 - surge((t - head[j] + (at.some((b, i) => i > j && b < a) ? 0.8 : 0.54)) / 0.9))
      : 0,
    ),
    all = total(due) * align;
  return at.map((_, i) => all - total(due.filter((_, j) => j < i && head[j] > head[i])));
};
const SOFT = bezier(0.04, 0.46, 0.13, 0.89);
/* Words rise one after another, solid from their first frame.
   at: the first word's time, or a list with every word's in any order. step: between words. late: how many of the last words wait `pause` more and rise softer. */
export const rise =
  ({ late = 0, by, last = 1, ...when } = {}) =>
  (t, L, g) => {
    const at = times(L.words.length, { late, ...when });
    return it => {
      const i = it.word ?? it.i,
        u = t - at[i],
        soft = i >= L.words.length - late;
      return {
        a: t >= edge(g, at[i]) ? 1 : 0,
        dy: (by ?? it.size * (soft ? 1 : 1.36)) * (1 - (soft ? SOFT(u / 1.05) : settle(u / last))),
      };
    };
  };
/* rise, in a line that stays in the middle: it makes room for each word before the word comes. */
export const build =
  (o = {}) =>
  (t, L, g) => {
    const at = times(L.words.length, o),
      up = rise(o)(t, L, g),
      rows = Array.from({ length: L.lines }, (_, r) => L.words.filter(w => w.line === r));
    const dx = rows.map(R =>
        room(
          t,
          R.map(w => at[w.i]),
          R.map(w => w.w + L.space),
          L.align,
        ),
      ),
      dy = room(
        t,
        rows.map(R => Math.min(...R.map(w => at[w.i]))),
        rows.map(() => L.h / L.lines),
        0.5,
      );
    return it => {
      const p = up(it),
        r = it.line;
      return { a: p.a, dx: dx[r][rows[r].findIndex(w => w.i === (it.word ?? it.i))], dy: p.dy + dy[r] };
    };
  };

const PACE = bezier(1, 0.1, 0, 0.9),
  KEEP = bezier(0.99, 0.07, 0.1, 0.9);
/* Letters appear, whole, at a pace that starts slowly, rushes and hesitates before the last ones, while the line slides to stay in the middle.
   first: how many words are there already. burst: starts with that many letters and adds one each 1/60 s, with no slide of its own; put come() beside it to let the line coast on what has just left. */
export const type =
  ({ at = 0, last = 1.5, first = 0, burst } = {}) =>
  (t, L, g) => {
    const skip = first ? L.words[first].n0 + first - 1 : 0,
      n = L.count + L.words.length - 1 - skip,
      now = edge(g, t) + 0.5 / g.fps - at,
      shown = burst ? burst + Math.floor(now * 60 + 0.01) : Math.floor(n * PACE(now / last) + 0.5);
    const done = n * KEEP((t - at + last * 0.122) / (last * 1.076)),
      rows = Array.from({ length: L.lines }, (_, r) => {
        const R = L.words.filter(w => w.line === r),
          open = R.filter(w => w.i >= first);
        if (burst || !open.length) return 0;
        const a = open[0].n0 + open[0].i - skip,
          b = open.at(-1).n0 + [...open.at(-1).s].length + open.at(-1).i - skip,
          q = clamp((done - (a === 1 ? 0 : a)) / (b - (a === 1 ? 0 : a))),
          e = L.lines > 1 ? q * q * (3 - 2 * q) : q,
          end = R.at(-1).x + R.at(-1).w;
        return L.align * (end - (first && R[0].i < first ? open[0].x - L.space : R[0].x)) * (1 - e);
      });
    return Object.assign(
      it => {
        const k = it.i + it.word - skip,
          stop = burst && /[.,;:!?…]/.test(it.s) ? 1 : 0;
        return { a: it.word < first || (now >= -1e-6 && k + stop < shown) ? 1 : 0, dx: rows[it.line] };
      },
      { letters: true },
    );
  };

const DIP = bezier(0.05, 1.13, 0.22, 1.05),
  BACK = bezier(0.95, 0, 0.06, 1);
/* Each word shoots past its place, hangs, and snaps back. A second row waits until the first is home, so rows never meet. */
export const whip =
  ({ at = 0, step = 0.1, way = "down" } = {}) =>
  (t, L, g) => {
    const s = way === "up" ? -1 : 1,
      rows = Array.from({ length: L.lines }, (_, r) => L.words.filter(w => w.line === r)),
      order = s > 0 ? rows : [...rows].reverse(),
      T = [];
    let from = at;
    for (const R of order) {
      R.forEach((w, k) => {
        T[w.i] = from + k * step;
      });
      from += (R.length - 1) * step + 0.45;
    }
    return it => {
      const b = T[it.word ?? it.i],
        u = t - b;
      return {
        a: t >= edge(g, b) ? 1 : 0,
        dy: s * it.size * (0.364 + 1.272 * DIP(u / 0.944) - 1.636 * BACK((u + 0.162) / 1.066)),
      };
    };
  };

const LIFT = bezier(0.79, 0.1, 0.09, 1.2);
/* The words of a resting line lift one after another and stay up: the breath before go({ way: 'down' }) drops them all together. */
export const wave =
  ({ at = 0, step = 0.1, by } = {}) =>
  t =>
  it => ({ dy: -(by ?? it.size * 0.61) * LIFT((t - at - (it.word ?? it.i) * step) / 0.92) });

/* Leaves: from rest to full speed, gone on the frame at `cut`. */
export const go =
  ({ cut, way = "up", by, last = 0.6 }) =>
  (t, L, g) => {
    const [a, b] = WAYS[way],
      d = (by ?? L.size * 0.9) * leave((t - edge(g, cut) + 0.2 / g.fps + last) / last);
    return () => ({ dx: a * d, dy: b * d, a: t < edge(g, cut) ? 1 : 0 });
  };
/* Arrives: there on the frame at `cut`, at full speed, and braking. */
export const come =
  ({ cut, way = "up", by, last = 1 }) =>
  (t, L, g) => {
    const [a, b] = WAYS[way],
      d = (by ?? L.size * 1.36) * (settle((t - edge(g, cut)) / last) - 1);
    return () => ({ dx: a * d, dy: b * d, a: t >= edge(g, cut) ? 1 : 0 });
  };
const GLIDE = bezier(0.84, 0.08, 0.09, 1);
/* Carries a line from rest to rest; it is fastest in the middle. to: [x, y] from where it stands. */
export const glide =
  ({ at = 0, to, last = 1.6, ease = GLIDE }) =>
  t => {
    const e = ease((t - at) / last);
    return () => ({ dx: to[0] * e, dy: to[1] * e });
  };

const RAMP = bezier(0.35, 0.35, 0.92, 0.62),
  SWEEP = bezier(0.115, 0.619, 1, 0.057);
/* Runs off along its own axis while a very wide soft edge comes against it. Gone at `cut` with its far end still half there: leave one empty frame, then let the next thing come() the same way. */
export const run =
  ({ cut, way = "right", by, last = 1, soft }) =>
  (t, L, g) => {
    const s = way === "left" ? -1 : 1,
      move = go({ cut, way, by: by ?? L.size * 3.25, last })(t, L, g),
      w = soft ?? g.W * 0.57,
      u = (t - edge(g, cut) + 0.5 / g.fps + 0.32) / 0.32;
    return Object.assign(
      move,
      u > 0 && {
        veil: (l, r) => {
          const from = s > 0 ? r + w / 2 : l - w / 2,
            to = s > 0 ? l + w * 0.115 : r - w * 0.115;
          return { x: from + (to - from) * RAMP(u), w: s * w };
        },
      },
    );
  };
/* A narrower soft edge clears the line from its beginning: slow at first, fastest at the end, where the next move should peak. show: uncovers instead. */
export const sweep =
  ({ at = 0, way = "right", last = 0.94, soft, show = false }) =>
  (t, L) => {
    const s = way === "left" ? -1 : 1,
      w = soft ?? L.size * 4.66,
      u = (t - at) / last,
      e = SWEEP(u);
    return Object.assign(
      () => ({
        a:
          (
            show ? u <= 0 : u >= 1
          ) ?
            0
          : 1,
      }),
      u > 0
        && u < 1 && {
          veil: (l, r) => ({
            x: s > 0 ? l - w / 2 + (r - l + w) * e : r + w / 2 - (r - l + w) * e,
            w: (show ? s : -s) * w,
          }),
        },
    );
  };

/* One thing for another on the frame at `cut`: a leaves and b is already arriving the same way. a and b are texts, or functions of t that draw anything. */
export function swap(g, t, cut, a, b, { way = "up", before = [], after = [], ...o } = {}) {
  const old = t < edge(g, cut),
    what = old ? a : b,
    moves = old ? [...before, go({ cut, way })] : [...after, come({ cut, way })];
  return typeof what === "function" ? carry(g, t, moves, what, o) : speak(g, t, what, moves, o);
}

/* A box that opens towards `way` (left, right, up, down, or wide and tall for both sides) and cuts what draw(t) puts in it. x and y are its middle once it is open, and 0, 0 inside. from: how open it is on its first frame. */
export function panel(
  g,
  t,
  {
    w,
    h,
    x = 0,
    y = 0,
    at = 0,
    way = "left",
    from = 0.45,
    last = 1.2,
    size = 100,
    moves = [],
    r = Math.min(w, h) / 2,
    ...look
  },
  draw,
) {
  if (t < edge(g, at)) return around([]);
  const u = from + (1 - from) * settle((t - at) / last),
    [a, b] = WAYS[way] ?? [0, 0],
    tall = b !== 0 || way === "tall",
    W = tall ? w : w * u,
    H = tall ? h * u : h,
    X = (a * (W - w)) / 2,
    Y = (b * (H - h)) / 2;
  return carry(
    g,
    t,
    moves,
    () => {
      let list;
      g.box({ fill: "#ffffff", sh: 0.5, sb: 40, sc: "#000000", ...look, x: X, y: Y, w: W, h: H, r });
      g.clip([X, Y, W, H, r], () => {
        list = draw(t);
      });
      return Object.assign(list ?? [], { box: { x: X, y: Y, w: W, h: H } });
    },
    { size, x, y },
  );
}
/* How much of a box that opens towards `way` must be open before it holds a word whole. */
const holds = (w, W, H, way) => {
  const tall = way === "up" || way === "down" || way === "tall",
    S = tall ? H : W,
    mid = w.y - w.mid,
    [lo, hi] = tall ? [mid - 0.6 * w.size, mid + 0.6 * w.size] : [w.x - 0.15 * w.size, w.x + w.w + 0.15 * w.size],
    [a, b] = WAYS[way] ?? [0, 0];
  return Math.min(
    1,
    a + b > 0 ? 0.5 + hi / S
    : a + b < 0 ? 0.5 - lo / S
    : (2 * Math.max(-lo, hi)) / S,
  );
};
/* Words in a box of their own: it opens beside what is there while they rise inside, each as soon as there is room for it. Its width is line(g, text, o).w + 0.9 em. box: the look of the box and how it opens. */
export function capsule(g, t, text, { at = 0, step = 0.1, x = 0, y = 0, moves = [], box, ...o } = {}) {
  const L = line(g, text, { ...o, max: o.max ?? Math.min(0.86 * g.W, 0.94 * g.W - 0.9 * (o.size ?? 100)) }),
    z = L.size,
    up = t => () => ({ dy: 1.36 * z * (1 - settle(t - at + 1 / 15)) }),
    B = { w: L.w + 0.9 * z, h: L.h + 0.29 * z, r: 0.705 * z, way: "right", from: 0.45, ...box };
  const free = L.words.map(w => {
    const need = (holds(w, B.w, B.h, B.way) - B.from) / (1 - B.from);
    let k = 0;
    while (k < 200 && settle(k / 200) < need - 0.002) k++;
    return k / 200;
  });
  /* a long line comes close to the end of its box, so that box opens faster and the words wait for what is left */
  B.last ??= clamp(Math.min(...free.map((f, i) => (f ? (i * step + 0.1) / f : 1.2))), 0.4, 1.2);
  const when = [];
  free.forEach((f, i) => when.push(Math.max(i ? when[i - 1] + step : at, at + f * B.last)));
  return panel(g, t, { at, size: z, x, y, moves: [up, ...moves], ...B }, () => speak(g, t, L, [rise({ at: when })], o));
}

const HOP = bezier(0, 0.95, 0.05, 1),
  SHRINK = bezier(0.01, 0.74, 0, 1.06),
  plans = new Map();
/* How large the group is u seconds after the first hop, when the first word snaps home at `home`. */
const zoomed = (z, home, u) => 1 + (z - 1) * (SHRINK(u / 0.633) - snap((u - home + 1 / 60) / 0.933 + 0.5));
const middle = w => [w.x + w.w / 2, w.y - w.mid];
/* Which word becomes which: the same word stays itself, the others go in order, and what is left over leaves or enters. */
const pairs = (A, B) => {
  const rest = [...B.words],
    P = A.words.map(a => {
      const k = rest.findIndex(b => b.s === a.s);
      return { a, b: k < 0 ? null : rest.splice(k, 1)[0] };
    });
  for (const p of P) p.b ??= rest.shift() ?? null;
  return [...P, ...rest.map(b => ({ a: null, b }))];
};
/* The search below counts quarters of a frame, so a hop is a list of how far it is after each quarter. */
const table = (ease, len) => Float64Array.from({ length: len + 1 }, (_, i) => ease(i / len));
const wide = p => Math.max(p.a?.w ?? 0, p.b?.w ?? 0),
  outer = (w, L) => Math.abs(w.line - (L.lines - 1) / 2);
/* Who flies, in which order, and when each is home, in frames. A word snaps home between two frames, where its curve is steepest. The first and the last word of a row come home along it, the others straight down or up. */
function cast(A, B, last, seed, fps) {
  const P = pairs(A, B),
    f = fps / 60,
    frames = s => Math.round(s * fps);
  for (const p of P) {
    const R = B.words.filter(q => q.line === p.b?.line);
    p.along =
      !p.b || !p.a || B.words.length < 2 || middle(p.a)[1] * middle(p.b)[1] < 0 || outer(p.b, B) >= 1 ? 0
      : p.b === R[0] ? -1
      : p.b === R.at(-1) && R.length > 2 ? 1
      : 0;
  }
  const landing = P.filter(p => p.b).sort(
    (p, q) => outer(p.b, B) - outer(q.b, B) || (q.along !== 0) - (p.along !== 0) || p.b.i - q.b.i,
  );
  landing.forEach((p, k) => {
    p.home = frames(last) + Math.round(([0, 2, 5, 7, 11, 13, 16][k % 7] + 18 * Math.floor(k / 7)) * f) + 0.5;
  });
  P.forEach((p, i) => {
    p.snap = table(snap, Math.round((p.along ? 26 : 34 + 18 * rnd(i, seed)) * f) * 4);
  });
  const leaving = P.filter(p => p.a)
    .sort((p, q) => outer(q.a, A) - outer(p.a, A) || p.a.i - q.a.i)
    .concat(P.filter(p => !p.a));
  return {
    A,
    B,
    P,
    leaving,
    fps,
    span: frames(last),
    hop: table(HOP, frames(1 / 3) * 4),
    home: landing[0].home,
    Q: (landing.at(-1).home + frames(0.5)) * 4,
  };
}
/* The ground of one try: how far the picture shrinks, the lanes above and below the lines, far enough apart for any two words, and when each word hops. After every ten tries that fail there is room for one more lane on each side. */
function ground(g, C, zoom, seed, k) {
  const { A, B, P, leaving, span } = C,
    all = [...A.words, ...B.words],
    em = Math.max(...all.map(w => w.size)),
    side = Math.max(...all.map(w => Math.abs(middle(w)[1]))),
    pitch = 1.24 * em;
  const need = Math.ceil((P.length + 1) / 2) + Math.floor((k % 80) / 10),
    z = Math.min(zoom, (0.43 * g.H) / (side + need * pitch)),
    U = g.W / z,
    V = g.H / z,
    K = Math.max(need, Math.floor((0.26 * V - side) / pitch)),
    step = Math.max(pitch, (0.26 * V - side) / K);
  const R = rng(seed * 7919 + k * 104729 + 3),
    pick = (a, b) => a + (b - a) * R(),
    lanes = Array.from({ length: K * 2 }, (_, i) => ({
      y: (i % 2 ? 1 : -1) * (side + (Math.floor(i / 2) + 1) * step),
      i: Math.floor(i / 2),
    }));
  const order = [0, 1, 2, 3].flatMap(r => {
      const q = leaving.filter(p => p.a || r);
      if (r) for (let i = 0; i + 1 < q.length; i++) if (R() < 0.3) [q[i], q[i + 1]] = [q[i + 1], q[i]];
      return q;
    }),
    hops = new Map(P.map(p => [p, p.a ? [] : [0]]));
  order.forEach((p, i) =>
    hops
      .get(p)
      .push(Math.max(i < leaving.length ? i : 0, Math.round((i * 0.87 * span) / Math.max(1, order.length - 1)))),
  );
  return {
    z,
    U,
    V,
    R,
    pick,
    hops,
    near: Math.min(0.14 * em, 0.6 * Math.min(A.space, B.space)),
    /* the frame closes in again while the last words wait; very large words may pass its edge then */
    tight: k < 160,
    seen: Float64Array.from({ length: C.Q + 1 }, (_, q) => 0.49 / zoomed(z, C.home / C.fps, q / 4 / C.fps)),
    /* a word must jump this far on the frame where it turns into another; less is asked the longer the search takes */
    jump: 250 * (Math.min(g.W, g.H) / 1080) * (1 - k / 960),
    spread: p => Math.max(0, Math.min(0.27 * U, 0.47 * U - wide(p) / 2)),
    out: p => (R() < 0.5 ? -1 : 1) * (U / 2 + wide(p) / 2 + em),
    /* a lane away from `from`, on the side of `to`; of a text with rows each row w has lanes of its own */
    lane(from, to = 0, w, T) {
      const S = lanes.filter(
          ({ y, i }) => y * to >= 0 && (!w || Math.floor((i * Math.ceil(T.lines / 2)) / K) === Math.floor(outer(w, T))),
        ),
        L = S.filter(({ y }) => Math.abs(y - from) > 1.8 * pitch),
        M = L.length ? L : S;
      return M[Math.floor(R() * M.length)].y + pick(-0.45, 0.45) * (step - pitch);
    },
  };
}
/* The room a word sweeps from quarter q to the next: [left, right, top, bottom]. Until its second hop it is the old word, once home the new one, and between them there is room for both, so it may turn wherever it jumps farthest. */
const swept = ({ near, hops }, p, [X, Y], q) => {
  const who =
      !p.b || (p.a && q < hops.get(p)[1] * 4) ? [p.a]
      : !p.a || q > p.home * 4 ? [p.b]
      : [p.a, p.b],
    w = Math.max(...who.map(v => v.w)) / 2,
    h = 0.55 * Math.max(...who.map(v => v.size));
  return [
    Math.min(X[q], X[q + 1]) - w,
    Math.max(X[q], X[q + 1]) + w + near,
    Math.min(Y[q], Y[q + 1]) - h,
    Math.max(Y[q], Y[q + 1]) + h,
  ];
};
/* The frame on which a word jumps farthest between its second hop and its landing, and how far that is as it is seen. */
const farthest = ({ seen, hops }, p, [X, Y]) => {
  let turn = 0,
    jump = 0;
  for (let f = hops.get(p)[1]; f < p.home; f++) {
    const q = f * 4,
      d = (Math.hypot(X[q + 4] - X[q], Y[q + 4] - Y[q]) * 0.49) / seen[q + 2];
    if (d > jump) {
      turn = f;
      jump = d;
    }
  }
  return { turn, jump };
};
/* A way for one word that keeps clear of those in `done`, or nothing. It makes four hops, one axis at a time, and each is tried at a few places. */
function route(g, C, G, p, done) {
  const { Q, hop } = C,
    { U, V, pick, seen, spread, lane, out } = G,
    [t0, t1, t2, t3] = G.hops.get(p),
    at = p.a ? middle(p.a) : [out(p), lane(0)],
    to = p.b ? middle(p.b) : [0, 0],
    now = [...at],
    steps = [];
  let path = at.map(v => new Float64Array(Q + 2).fill(v));
  const h = (t, axis, v, tab = hop) => ({ t, axis, from: now[axis], to: v, tab }),
    far = (x, v) => Math.min(Math.abs(x - now[0]), Math.abs(x - v));
  const spot = v => [0, 1, 2].map(() => pick(-spread(p), spread(p))).reduce((a, b) => (far(b, v) > far(a, v) ? b : a)),
    beside = () =>
      p.along
      * Math.min(
        (G.tight ? 0.96 * seen[p.home * 4] * g.W : 0.47 * U) - wide(p) / 2,
        Math.max(pick(0.8, 1) * spread(p), Math.abs(to[0]) + 0.08 * U),
      );
  const legs = [
    [0, t1, () => (p.a ? [h(t0, 1, lane(now[1], p.along ? to[1] : 0, p.a, C.A))] : [])],
    [t1, t2, () => [h(t1, 0, p.along ? beside() : spot(to[0]))]],
    [t2, t3, () => [p.along ? h(t2, 0, beside()) : h(t2, 1, lane(now[1], to[1], p.b, C.B))]],
    [
      t3,
      Q / 4,
      () =>
        p.along ? [h(t3, 1, to[1]), h(p.home, 0, to[0], p.snap)]
        : p.b ? [h(t3, 0, to[0]), h(p.home, 1, to[1], p.snap)]
        : [h(t3, 0, out(p))],
    ],
  ];
  const moved = add => {
    const N = path.map(c => c.slice());
    for (const s of add) {
      const n = s.tab.length - 1,
        q0 = s.tab === hop ? s.t * 4 : s.t * 4 - n / 2;
      for (let q = Math.max(0, q0); q < Q + 2; q++) N[s.axis][q] += (s.to - s.from) * s.tab[Math.min(n, q - q0)];
    }
    return N;
  };
  const free = (N, from, until, stays) => {
    for (let q = from; q <= until; q++) {
      const [l, r, u, d] = swept(G, p, N, q);
      if (stays && G.tight && (Math.max(-l, r) > seen[q] * g.W || Math.max(-u, d) > seen[q] * g.H)) return false;
      if (done.some(({ T }) => l < T[q][1] && T[q][0] < r && u < T[q][3] && T[q][2] < d)) return false;
    }
    return true;
  };
  const found = legs.every(([from, until, make], leg) => {
    for (let i = 0; i < 14; i++) {
      const add = make(),
        N = moved(add);
      if (free(N, from * 4, until * 4, (p.a || leg > 1) && (p.b || leg < 3))) {
        path = N;
        for (const s of add) now[s.axis] = s.to;
        steps.push(...add);
        return true;
      }
    }
    return false;
  });
  if (!found) return null;
  const { turn, jump } =
    p.a && p.b && p.a.s !== p.b.s ?
      farthest(G, p, path)
    : {
        turn:
          p.a && p.b ? Math.floor(p.home)
          : p.a ? Infinity
          : 0,
        jump: Infinity,
      };
  return jump < G.jump ?
      null
    : { p, at, turn, steps, T: Array.from({ length: Q + 1 }, (_, q) => swept(G, p, path, q)) };
}
/* How well a plan fills the frame on the way: the two closest words at each moment, less what hangs to one side. */
function fullness({ U, V }, span, done) {
  const apart = (a, b, i, side) => Math.max(0, Math.max(a[i], b[i]) - Math.min(a[i + 1], b[i + 1])) / side;
  let sum = 0;
  for (let q = 60; q < span * 4; q += 16) {
    const M = done.map(({ T }) => T[q]),
      [cx, cy] = [0, 2].map(i => total(M.map(m => m[i] + m[i + 1])) / 2 / M.length);
    let gap = 1;
    M.forEach((a, i) => {
      for (const b of M.slice(i + 1)) gap = Math.min(gap, Math.hypot(apart(a, b, 0, U), apart(a, b, 2, V)));
    });
    sum += gap - 0.4 * Math.hypot(cx / U, cy / V);
  }
  return sum;
}
/* Works out every hop, once for each pair of sentences. Wider words are placed first, and of ten tries the plan that fills the frame best is kept. */
function flights(g, A, B, last, seed, zoom) {
  const key = JSON.stringify([
    g.W,
    g.H,
    g.fps,
    last,
    seed,
    zoom,
    ...[A, B].map(L => [L.space, ...L.words.map(w => [w.s, w.x, w.y, w.w, w.size])]),
  ]);
  if (plans.has(key)) return plans.get(key);
  const C = cast(A, B, last, seed, g.fps),
    widest = [...C.P].sort((p, q) => wide(q) - wide(p));
  let best = null;
  for (let k = 0; k < 960 && !(best && k % 10 === 0); k++) {
    const G = ground(g, C, zoom, seed, k),
      done = [];
    for (const p of widest) {
      let w = null;
      for (let i = 0; i < 12 && !w; i++) w = route(g, C, G, p, done);
      if (!w) break;
      done.push(w);
    }
    if (done.length < widest.length) continue;
    const full = fullness(G, C.span, done);
    if (!(best?.full > full)) best = { full, zoom: G.z, done };
  }
  if (!best) throw new Error("scatter found no way that keeps these words apart; use fewer words or a smaller size");
  const list = best.done.map(({ p, at, turn, steps }) => ({
    a: p.a,
    b: p.b,
    at,
    turn,
    steps: steps.map(s => ({
      axis: s.axis,
      from: s.from,
      to: s.to,
      home: s.tab !== C.hop,
      t: s.t / g.fps,
      last: (s.tab.length - 1) / 4 / g.fps,
    })),
  }));
  const plan = { zoom: best.zoom, list, home: C.home / g.fps, end: C.Q / 4 / g.fps };
  plans.set(key, plan);
  return plan;
}
/* The words of a hop away on right angles while everything shrinks, turn into the words of b on the way, and snap together as b. Any words, any number: no two ever meet.
   They stand still within each frame, so a word that crosses half the picture between two frames stays sharp and its change is hidden in the jump.
   at: the first hop. last: seconds until the first word snaps home; all rest 0.7 s later. seed: another way through. before and after: moves of a and of b. */
export function scatter(g, t, a, b, { at = 0, last = 1, seed = 1, zoom = 0.705, before = [], after = [], ...o } = {}) {
  const { size, font, x = 0, y = 0, align, max, lh, gap, ...look } = o,
    A = line(g, a, o),
    B = line(g, b, o),
    F = flights(g, A, B, last, seed, zoom),
    n = Math.floor((t - edge(g, at)) * g.fps + 1e-3),
    u = (n + 1) / g.fps;
  if (n < 0) return speak(g, t, A, before, o);
  if (u > F.end) return speak(g, t, B, after, o);
  const s = zoomed(F.zoom, F.home, u),
    M = [before.map(m => m(t, A, g)), after.map(m => m(t, B, g))],
    places = [];
  if (look.stops && !look.span) look.span = [Math.min(A.left, B.left), Math.max(A.right, B.right)];
  g.group({ x, y, s }, () => {
    for (const p of F.list) {
      const old = p.a && n < p.turn,
        w = old ? p.a : p.b;
      if (!w) continue;
      const q = pose(M[old ? 0 : 1], { ...w, word: w.i }),
        c = [...p.at];
      for (const h of p.steps)
        c[h.axis] += (h.to - h.from) * (h.home ? snap((u - h.t) / h.last + 0.5) : HOP((u - h.t) / h.last));
      const [mx, my] = middle(w),
        dx = c[0] - mx + q.dx,
        dy = c[1] - my + q.dy;
      put(g, w, { dx, dy }, look);
      places.push({
        s: w.s,
        i: w.i,
        x: x + (w.x + dx) * s,
        y: y + (my + dy) * s,
        w: w.w * s,
        size: w.size * s,
        a: 1,
        old: !!old,
      });
    }
  });
  return Object.assign(around(places.sort((p, q) => p.i - q.i)), { zoom: s });
}

/* What a slice break shows, frame by frame at 60 a second: a window, how far off the picture in it comes from, and a spoilt patch. Shares of the picture; boxes are [left, top, right, bottom]. */
const BROKEN = [
  {
    to: 4,
    win: [0.31, 0.11, 0.67, 0.55],
    off: [-0.035, -0.13],
    patch: [0.6, 0.38, 1, 0.96],
    fx: "mosaic",
    k: [0.028, 0],
  },
  {
    to: 7,
    win: [0.47, 0.37, 0.84, 0.81],
    off: [0.045, 0.135],
    patch: [0.14, 0.3, 0.46, 0.7],
    fx: "smear",
    k: [0.05, 0],
  },
  { to: 11, win: [0.2, 0.24, 0.57, 0.68], off: [-0.14, 0] },
  { to: 15, win: [0.43, 0.45, 0.8, 0.89], off: [0.013, 0.17] },
];
/* A picture with a window in it that shows another one, moved. The parts meet on hard edges, so no seam is seen. */
const inlay = (g, { x = 0, y = 0, w, h }, tex, [l, u, r, d], other, [dx, dy] = [0, 0]) => {
  for (const [q, a, b, c, e, X = 0, Y = 0] of [
    [tex, 0, 0, 1, u],
    [tex, 0, d, 1, 1],
    [tex, 0, u, l, d],
    [tex, r, u, 1, d],
    [other, l, u, r, d, dx, dy],
  ])
    g.box({
      x: x + ((a + c) / 2 - 0.5) * w,
      y: y + ((b + e) / 2 - 0.5) * h,
      w: (c - a) * w,
      h: (e - b) * h,
      tex: q,
      crop: [a - X, b - Y, c - a, e - b],
    });
};
/* A hard change hidden in a quarter of a second of broken picture. b is there on the frame at `at`, six frames after the break begins. a and b draw as always; x, y, w, h is the part of the frame that breaks.
   Words that must stay readable are drawn after it. seed (0 to 3) turns the pattern over. */
export function slice(g, t, at, a, b, { x = 0, y = 0, w = g.W, h = g.H, seed = 0 } = {}) {
  const n = Math.floor((t - edge(g, at)) * g.fps + 1e-3),
    f = 6 + Math.floor((n * 60) / g.fps),
    S = f < 0 ? null : BROKEN.find(q => f < q.to),
    draw = n < 0 ? a : b;
  if (!S) return void draw(t);
  const [fx, fy] = [seed & 1, seed & 2],
    turn = ([l, u, r, d]) => [fx ? 1 - r : l, fy ? 1 - d : u, fx ? 1 - l : r, fy ? 1 - u : d],
    P = { w: Math.round(w), h: Math.round(h) };
  let tex = g.layer("slice", () => g.group({ x: -x, y: -y }, () => draw(t)), P);
  if (S.fx) {
    const whole = tex,
      spoilt = g.layer(
        "slice spoilt",
        () => {
          g.box({ ...P, tex: whole });
          g.fx(S.fx, { k: S.k.map(v => v * w) });
        },
        P,
      );
    tex = g.layer("slice patched", () => inlay(g, P, whole, turn(S.patch), spoilt), P);
  }
  inlay(g, { x, y, ...P }, tex, turn(S.win), tex, [fx ? -S.off[0] : S.off[0], fy ? -S.off[1] : S.off[1]]);
}

/* Solid from its first frame, a little small and a little low, then it grows to its place: how an object comes in. */
export const pop =
  ({ at = 0, last = 0.7, by } = {}) =>
  (t, L, g) => {
    const e = settle((t - edge(g, at)) / last);
    return () => ({ a: t >= edge(g, at) ? 1 : 0, s: 0.832 + 0.168 * e, dy: (by ?? 0.9 * L.size) * (1 - e) });
  };

/* Words that stay on both sides of a place where things change; the place is always as wide as what stands in it.
   things, in order: { at, s } for words, { at, w, h, draw(t) } for an object drawn around 0, 0, { at, s: '' } to close the place. by: 'swap' (the old one leaves along `way`, this one settles in; usual for words),
   'pop' (it grows and shoves the words aside; usual for objects) or 'slice'. at: when the words at the sides rise, one after another; left out, they are there.
   In a frame too narrow for the widest thing the words stand above and below it. The list also has gap { x, y, w, h }. */
export function between(g, t, [left, right], things, { at, way, clear, down, x = 0, y = 0, moves = [], ...o } = {}) {
  const side = { ...o, align: 0.5 },
    A = line(g, left ?? "", side),
    B = line(g, right ?? "", side),
    z = A.size,
    T = things.map(q => (q.draw ? q : line(g, q.s ?? "", side))),
    how = q => q?.by ?? (q?.draw ? "pop" : "swap");
  const apart = q => (q.draw ? (clear ?? 0.9 * z) : A.space),
    tall = down ?? A.w + B.w + Math.max(...things.map((q, k) => T[k].w + 2 * apart(q))) > 0.94 * g.W,
    sides = (A.w ? 1 : 0) + (B.w ? 1 : 0);
  const need = things.map((q, k) =>
    tall ? T[k].h + (q.draw ? 1.2 * apart(q) : 0)
    : T[k].w ? T[k].w + sides * apart(q)
    : A.space,
  );
  let len = tall ? 0 : A.space,
    was = len;
  things.forEach((q, k) => {
    /* An object comes in small, so the last part of its room may open later. A word is still under the line for two frames, and the room snaps open above it. */
    const d = need[k] - was,
      u = t - edge(g, q.at),
      late =
        q.draw ?
          Math.min(0.4, (1.2 * apart(q) + 0.168 * (tall ? T[k].h : T[k].w)) / d)
        : Math.min(0.29, (0.6 * A.space) / d);
    was = need[k];
    len +=
      d
      * (d <= 0 ? settle(u / 0.85)
      : u < 0 ? 0.1 * leave((u + 0.5) / 0.5)
      : 1 - late * (1 - settle(u / 0.85)) - (q.draw ? 0 : 0.85 * Math.exp(-80 * u)));
  });
  const mid =
      things.some(q => q.draw) ? 0
      : tall ? (A.h - B.h) / 2
      : (A.w - B.w) / 2,
    X = tall ? x : x + mid,
    Y = tall ? y + mid : y,
    off = p => (tall ? { x, y: Y + p } : { x: X + p, y }),
    n = things.findLastIndex(q => t >= edge(g, q.at));
  let list = [];
  /* above and below there are words, so in that layout things change sideways */
  const to = way ?? (tall ? "left" : "up"),
    thing = k => {
      const q = things[k],
        next = things[k + 1];
      list =
        q ?
          carry(
            g,
            t,
            [
              how(q) === "pop" && pop({ at: q.at, by: tall ? 0 : undefined }),
              how(q) === "swap" && come({ cut: q.at, way: to }),
              next && how(next) === "swap" && go({ cut: next.at, way: to }),
            ].filter(Boolean),
            q.draw ?? (t => speak(g, t, T[k], q.moves ?? [], side)),
            { size: z, x: X, y: Y },
          )
        : [];
    };
  const cut = things.findIndex(q => how(q) === "slice" && t >= edge(g, q.at) - 0.101 && t < edge(g, q.at) + 0.151),
    big = k => 1.5 * Math.max(...[cut - 1, cut].map(i => T[i]?.[k] ?? 0));
  if (cut < 0) thing(n);
  else
    slice(
      g,
      t,
      things[cut].at,
      () => thing(cut - 1),
      () => thing(cut),
      { x: X, y: Y, w: big("w"), h: big("h"), seed: cut & 3 },
    );
  const enter = k => [...moves, ...(at === undefined ? [] : [rise({ at: at + k * 0.1 })])],
    half = len / 2,
    a = speak(g, t, A, enter(0), { ...side, ...off(-half - (tall ? A.h : A.w) / 2) }),
    b = speak(g, t, B, enter(A.words.length), { ...side, ...off(half + (tall ? B.h : B.w) / 2) });
  return Object.assign(around([...a, ...list, ...b].map((p, i) => ({ ...p, i }))), {
    gap: { x: X, y: Y, w: tall ? (T[n]?.w ?? 0) : len, h: tall ? len : (T[n]?.h ?? 0) },
  });
}

/* Lines on a drum behind a window that stands still. Each turns into the window at its own time and is the bright one there; the first brings the drum with it from below.
   at: the first line's time and a step, or a list with every line's. pitch: from line to line, radius: of the drum, both in ems. hot: the colour in the window. The list holds the words in the window; its box is as wide as they are, also between two lines. */
export function stack(
  g,
  t,
  lines,
  {
    at = 0,
    step = 1,
    last = 0.5,
    pitch = 1.3,
    radius = 3.4,
    dim = 0.2,
    hot,
    x = 0,
    y = 0,
    max = g.W * 0.86,
    ...o
  } = {},
) {
  const free = lines.map(s => layout(s, { ...o, size: o.size ?? 100 })),
    L = lines.map(s => layout(s, { ...o, size: (o.size ?? 100) * Math.min(1, max / Math.max(...free.map(q => q.w))) })),
    z = L[0].size,
    R = radius * z,
    when = times(lines.length, { at, step });
  const { size, font, align = 0.5, lh, gap, ...look } = o,
    far = (1.45 * radius) / pitch + 0.7,
    place = total(when.map((b, k) => (k ? 1 : far) * surge((t - b) / (k ? last : last * 1.6) + 0.6))) - far,
    n = clamp(Math.round(place), 0, lines.length - 1),
    k0 = clamp(Math.floor(place), 0, lines.length - 1),
    k1 = Math.min(lines.length - 1, k0 + 1);
  let list = [];
  L.forEach((q, k) => {
    const th = ((k - place) * pitch) / radius,
      c = Math.cos(th),
      lit = 1 - smooth(0.1, 0.75, Math.abs(k - place));
    if (Math.abs(th) > 1.45) return;
    const own = {
        ...look,
        ...(look.stops && { span: [q.left, q.right] }),
        ...(hot && lit > 0 && { fill: blend(look.fill ?? "#ffffff", hot, clamp(lit * 2.5)), fill2: undefined }),
      },
      Y = R * Math.sin(th);
    g.group({ x, y: y + Y, z: R * (c - 1), rx: -th, a: lerp(dim, 1, lit) * clamp((c - 0.12) * 3) }, () =>
      q.words.forEach(w => put(g, w, {}, own)),
    );
    if (k === n)
      list = q.words.map(w => ({ s: w.s, i: w.i, x: x + w.x, y: y + w.y - w.mid + Y, w: w.w, size: w.size, a: 1 }));
  });
  const wide = lerp(L[k0].w, L[k1].w, clamp(place - k0));
  return Object.assign(list, { now: n, place, box: { x: x + (0.5 - align) * wide, y, w: wide, h: z } });
}

/* Rows of the same words that fill the frame and run in opposite directions. text: one for all rows, or a list. speed: ems a second. at: the rows shoot in from the sides. turn: tilts the whole field.
   stop: they brake from then on, the text of the middle row comes to rest in the middle and the others fall back to `dim`. The list holds that text. */
export function rows(
  g,
  t,
  text,
  { at, stop, speed = 2.4, pitch = 1.04, apart = 0.45, turn = 0, dim = 0.1, x = 0, y = 0, ...o } = {},
) {
  const z = o.size ?? 150,
    { size, font, align, max, lh, gap, ...look } = o,
    texts = [text].flat(),
    W = g.W * Math.abs(Math.cos(turn)) + g.H * Math.abs(Math.sin(turn)),
    H = g.H * Math.abs(Math.cos(turn)) + g.W * Math.abs(Math.sin(turn)),
    n = Math.ceil((H / (pitch * z) - 1) / 2),
    slow = 0.3;
  const went =
      stop === undefined ? t
      : t < stop ? t - stop - slow
      : -slow * Math.exp((stop - t) / slow),
    rest = stop === undefined ? 0 : smooth(stop + 0.1, stop + 0.7, t);
  let list = [];
  g.group({ x, y, rz: turn }, () => {
    for (let r = -n; r <= n; r++) {
      const L = layout(texts[((r % texts.length) + texts.length) % texts.length], { size: z, font, gap }),
        len = L.w + apart * z + L.space,
        s = r & 1 ? 1 : -1,
        first = Math.ceil((W + 2 * len) / len) * len;
      const u = at === undefined ? 1 : settle((t - at - Math.abs(r) * 0.04) / 0.9),
        base =
          s * speed * z * went
          + (stop === undefined ? r * 0.37 * len : r * 0.37 * len * (r ? 1 : 0))
          - s * first * (1 - u);
      if (at !== undefined && t < at + Math.abs(r) * 0.04) continue;
      /* the row has a head only while it comes in */
      const head =
        at === undefined ? Infinity : (
          Math.floor(
            (-W / 2
              - L.w / 2
              - s * (s * speed * z * (stop === undefined ? at : at - stop - slow) + r * 0.37 * len)
              + first)
              / len,
          )
        );
      for (let j = Math.ceil((-W / 2 - len / 2 - base) / len); j <= Math.floor((W / 2 + len / 2 - base) / len); j++) {
        if (s * j > head) continue;
        const own = r === 0 && j === 0,
          a = own ? 1 : lerp(1, dim, rest),
          X = base + j * len,
          Y = r * pitch * z;
        for (const w of L.words)
          put(g, w, { dx: X, dy: Y, a }, look.stops ? { span: [L.left, L.right], ...look } : look);
        if (own) list = L.words.map(w => ({ s: w.s, i: w.i, x: w.x + X, y: w.y - w.mid + Y, w: w.w, size: z, a: 1 }));
      }
    }
  });
  return shift(around(list), x, y);
}

/* One line that unfolds into copies above and below it, like bellows, breathes, and shuts into one line again. until: when it is shut. n: copies on each side; they fill the frame if left out.
   lean: how far the folds stay closed, in radians, swing: how much a breath moves them; both 0 lie flat. fade: the strength of each copy by the one before it. */
export function accordion(
  g,
  t,
  text,
  {
    at = 0,
    until = Infinity,
    n,
    last = 0.9,
    step = 0.045,
    lean = 0.72,
    swing = 0.4,
    fade = 0.86,
    x = 0,
    y = 0,
    ...o
  } = {},
) {
  const L = line(g, text, o),
    { size, font, align, max, lh, gap, ...look } = o,
    h = L.h,
    many = n ?? Math.ceil(g.H / 2 / h / Math.max(0.3, Math.cos(lean))),
    P = [];
  if (look.stops && !look.span) look.span = [L.left, L.right];
  for (const s of [-1, 1])
    for (let k = 1, Y = h / 2, Z = 0; k <= many; k++) {
      const open =
          settle((t - at - (k - 1) * step) / last) * (1 - leave((t - until + (k - 1) * step * 0.5 + 0.6) / 0.6)),
        f = lerp(Math.PI / 2, lean + swing * Math.sin((t - at) * 2.6 - k * 0.85), open),
        back = k & 1 ? -1 : 1,
        y1 = Y + h * Math.cos(f),
        z1 = Z + back * h * Math.sin(f);
      if (Y > g.H / 2 + Math.abs(y) + h) break;
      /* every second fold is turned from the light */
      P.push({
        k,
        y: (s * (Y + y1)) / 2,
        z: (Z + z1) / 2,
        rx: s * back * f,
        a: fade ** k * (k & 1 ? 1 - 0.75 * Math.sin(f) : 1) * clamp(open * 20),
      });
      Y = y1;
      Z = z1;
    }
  for (const p of P.sort((a, b) => b.k - a.k))
    g.group({ x, y: y + p.y, z: p.z, rx: p.rx, a: p.a }, () => L.words.forEach(w => put(g, w, {}, look)));
  const list = speak(g, t, L, [], { ...o, x, y }),
    top = Math.max(...P.map(p => Math.abs(p.y) + (h / 2) * Math.cos(p.rx)), h / 2);
  return Object.assign(list, { box: { ...list.box, h: 2 * top } });
}

/* From one box to another: sizes change by ratio, and the edges move together with them. */
const morph = (a, b, e) => {
  const w = ex(a.w, b.w, e),
    h = ex(a.h, b.h, e),
    at = (v, p, q) => (Math.abs(q - p) < 1 ? e : (v - p) / (q - p));
  return { x: lerp(a.x, b.x, at(w, a.w, b.w)), y: lerp(a.y, b.y, at(h, a.h, b.h)), w, h, r: lerp(a.r, b.r ?? 0, e) };
};
/* A bar with an edge of thickness h from p to q. */
const stick = (g, p, q, h, look) =>
  g.box({
    x: (p[0] + q[0]) / 2,
    y: (p[1] + q[1]) / 2,
    w: Math.hypot(q[0] - p[0], q[1] - p[1]) + h,
    h,
    r: h / 2,
    rz: Math.atan2(q[1] - p[1], q[0] - p[0]),
    ...look,
  });
/* The bar b flies to the point `to`: its front leads, its end follows by `late`, and it grows a head on the way. */
function arrowed(g, b, to, e, late, z, len, look) {
  const s = to[0] < b.x ? -1 : 1,
    d = Math.hypot(to[0] - b.x, to[1] - b.y),
    h = ex(b.h, 0.13 * z, e),
    from = [b.x, b.y],
    place = (side, back, e) =>
      from.map((v, i) => lerp(v + (i ? 0 : (side * s * b.w) / 2), to[i] - (back * (to[i] - v)) / d, e));
  const tip = place(1, 0, e),
    end = place(-1, len, late),
    rz = Math.atan2(tip[1] - end[1], tip[0] - end[0]),
    inward = (p, k) => [p[0] + (k * Math.cos(rz) * h) / 2, p[1] + (k * Math.sin(rz) * h) / 2],
    near = inward(tip, -1),
    head = 0.75 * z * smooth(0.35, 0.9, e);
  stick(g, inward(end, 1), near, h, { ...look, r: lerp(b.r, h / 2, clamp(e * 6)) });
  if (head > 1)
    for (const k of [-1, 1])
      stick(g, near, [near[0] - Math.cos(rz + k * 0.72) * head, near[1] - Math.sin(rz + k * 0.72) * head], h, {
        ...look,
        fill: look.fill2,
      });
  return Object.assign(around([]), {
    tip,
    box: {
      x: (tip[0] + end[0]) / 2,
      y: (tip[1] + end[1]) / 2,
      w: Math.abs(tip[0] - end[0]),
      h: Math.max(h, Math.abs(tip[1] - end[1])),
    },
  });
}
/* The bar has grown to B, the outside of a frame that is `thick` in the end; the opening in it shows draw(t). */
function framed(g, t, B, thick, e, look, draw) {
  const ring = ex(Math.min(B.w, B.h) / 2, thick, inv(0.04, 1, e)),
    w = B.w - 2 * ring,
    h = B.h - 2 * ring;
  if (draw && Math.min(w, h) > 1)
    g.clip([B.x, B.y, w + 2, h + 2, Math.max(0, B.r - ring)], () => g.group({ x: B.x, y: B.y }, () => draw(t)));
  g.box({ ...B, ring, ...look });
  return Object.assign(around([]), { box: { x: B.x, y: B.y, w, h } });
}
/* The bar has grown to B and holds draw(t). */
function filled(g, t, B, to, look, draw) {
  g.box({ ...B, ...look });
  if (draw) g.clip([B.x, B.y, B.w, B.h, B.r], () => g.group({ x: to.x ?? 0, y: to.y ?? 0 }, () => draw(t)));
  return Object.assign(around([]), { box: { x: B.x, y: B.y, w: B.w, h: B.h } });
}
/* A word becomes a solid bar, and the bar becomes what the next thing needs. The bar grows over the word just before, and moves fastest at `at`. Give one of
   bar: { x, y, w, h, r, fill } the place it takes (the whole frame makes it the next ground), frame: { x, y, w, h, r, b } the opening it goes around, b thick, arrow: [x, y] the point it flies to, len long.
   word: which one, the last if left out; the others are pushed aside and leave as it sets off. draw(t) is what the bar or the frame holds, drawn around the middle of its place; in a frame it moves with the frame. The list has the bar's box, or the arrow's tip [x, y]. */
export function become(
  g,
  t,
  text,
  { at = 0, last = 0.6, word, bar, frame, arrow, len, before = [], x = 0, y = 0, ...o },
  draw,
) {
  const L = line(g, text, o),
    z = L.size,
    n = word ?? L.words.length - 1,
    own = L.words[n],
    now = pose(
      before.map(m => m(t, L, g)),
      { ...own, word: n },
    ),
    tone = k => hue(L, own, o, own.x + own.w * k),
    all = { ...o, x, y };
  /* the first fifth of the curve hardly moves, so it is left out and the bar sets off while it still covers its word */
  const off = at - 0.4 * last,
    u = (t - at) / last + 0.6,
    along = v => clamp((surge(v) - surge(0.2)) / (1 - surge(0.2))),
    e = along(u),
    cover = 1 - (1 - clamp((t - off + 0.15) / 0.15)) ** 2,
    thick = frame?.b ?? 0.1 * z;
  const b0 = {
      x: own.x + own.w / 2 + x + now.dx,
      y: own.y - own.mid + y + now.dy,
      w: own.w + 0.16 * z,
      h: 1.04 * z,
      r: 0.08 * z,
    },
    left = b0.x - b0.w / 2,
    front = left + b0.w * cover;
  /* a bar that is to cover the frame aims past its edges, so it does not slow down before the last strip is gone */
  const over = bar?.w >= g.W && bar?.h >= g.H ? 1.3 : 1,
    to =
      frame ?
        { ...frame, w: frame.w + 2 * thick, h: frame.h + 2 * thick, r: (frame.r ?? 0) + thick }
      : bar && { ...bar, w: bar.w * over, h: bar.h * over },
    B = to ? morph(b0, { ...to, x: to.x ?? 0, y: to.y ?? 0 }, e) : b0;
  const only = yes => () => it => ({ a: ((it.word ?? it.i) === n) === yes ? 1 : 0 }),
    push = () => it => {
      const row = Math.sign(it.line - own.line),
        s = Math.sign((it.word ?? it.i) - n);
      return row ? { dy: B.y - b0.y + (row * (B.h - b0.h)) / 2 } : { dx: B.x - b0.x + (s * (B.w - b0.w)) / 2 };
    };
  const part = (...on) => {
    const [up, down] = ["up", "down"].map(way => go({ cut: at - 0.05 * last, way })(...on));
    return it => (it.line > own.line ? down : up)(it);
  };
  const list = L.words.length > 1 ? speak(g, t, L, [...before, only(false), push, part], all) : [];
  if (t < off) {
    g.clip([front + g.W, b0.y, 2 * g.W, 4 * z, 0], () => speak(g, t, L, [...before, only(true)], all));
    if (now.a && cover > 0)
      g.box({ x: (left + front) / 2, y: b0.y, w: front - left, h: b0.h, r: b0.r, fill: tone(0), fill2: tone(cover) });
    return Object.assign(
      around([
        ...list.filter(p => p.i !== n),
        { s: own.s, i: n, x: own.x + x + now.dx, y: b0.y, w: own.w, size: z, a: now.a },
      ]),
      { bar: b0 },
    );
  }
  const look = { fill: tone(0), fill2: tone(1) };
  if (arrow) return arrowed(g, b0, arrow, e, along(u - 0.22), z, len ?? 3 * z, look);
  return frame ?
      framed(g, t, B, thick, e, look, draw)
    : filled(
        g,
        t,
        B,
        bar,
        bar.fill ? { fill: blend(look.fill, bar.fill, e), fill2: blend(look.fill2, bar.fill2 ?? bar.fill, e) } : look,
        draw,
      );
}

/* A whole line, and a bar that goes from word to word as they are sung: its front sets off first and its end follows, so it stretches on the way and still rests on each word for half of its time. at: every word's time, or the first and a step. until: when it closes.
   bar: its look, ink: the letters' colour on it. The list also has bar { x, y, w, h }. */
export function follow(
  g,
  t,
  text,
  { at = 0, step = 0.4, until = Infinity, bar = {}, ink = "#ffffff", moves = [], ...o } = {},
) {
  const L = line(g, text, o),
    T = [...times(L.words.length, { at, step }), until],
    z = L.size,
    bare = { ...L, spelled: undefined, words: L.words.map(({ fill, fill2, fill3, stops, ...w }) => w) },
    list = speak(g, t, L, moves, o),
    trip = T.map((v, k) => Math.min(0.32, ...[v - T[k - 1], T[k + 1] - v].filter(d => d > 0).map(d => 0.4 * d))),
    slide = (k, late) => surge((t - T[k]) / trip[k] - late + 0.6),
    pad = 0.17 * z,
    round = bar.r ?? 0.2 * z;
  let now;
  for (let r = 0; r < L.lines; r++) {
    const R = list.filter(p => L.words[p.i].line === r),
      a = R[0],
      b = R.at(-1),
      l = p => p.x - pad,
      e = p => p.x + p.w + pad,
      sum = (f, late) => total(R.slice(1).map((p, k) => (f(p) - f(R[k])) * slide(p.i, late)));
    const front = l(a) + (e(a) - l(a)) * slide(a.i, 0) + sum(e, 0),
      end = l(a) + sum(l, 0.22) + (e(b) - l(b)) * slide(b.i + 1, 0),
      B = { x: (front + end) / 2, y: a.y, w: front - end, h: 1.12 * z * Math.sqrt(clamp((front - end) / (0.6 * z))) };
    if (B.w < Math.min(2 * round, 0.5 * z)) continue;
    now = B;
    g.box({ fill: "#15171c", ...bar, ...B, r: round });
    g.clip([B.x, B.y, B.w, B.h, Math.min(round, B.w / 2)], () =>
      speak(g, t, bare, moves, { ...o, fill: ink, fill2: undefined, fill3: undefined, stops: undefined }),
    );
  }
  return Object.assign(list, { bar: now });
}

/* Letters as bars: each grows from the baseline with level(t, i), 0 to 1, so a line can move with the loudness of its song. */
export const dance =
  ({ level, by = 1.2 }) =>
  t =>
    Object.assign(it => ({ sy: 1 + by * level(t, it.i) }), { letters: true });

const kept = new Map(),
  once = (key, f) => {
    if (!kept.has(key)) kept.set(key, f());
    return kept.get(key);
  },
  face = it => it.s + JSON.stringify(it.font);
/* The ink of one letter at k pixels to the em: how full each pixel is, 0 to 1, and where the letter's origin on the baseline lies. */
const inked = (it, k) =>
  once(`ink|${k}|${face(it)}`, () => {
    const w = Math.ceil((it.w / it.size + 0.4) * k),
      h = Math.ceil(1.6 * k),
      ox = 0.2 * k,
      oy = 1.15 * k,
      c = document.createElement("canvas"),
      x = c.getContext("2d");
    c.width = w;
    c.height = h;
    x.font = `${it.font.style} ${it.font.weight} ${k}px "${it.font.family}"`;
    x.fillText(it.s, ox, oy);
    const d = x.getImageData(0, 0, w, h).data;
    return { w, h, ox, oy, k, a: Float32Array.from({ length: w * h }, (_, i) => d[i * 4 + 3] / 255) };
  });
/* The widest place for a frame of this shape (width by height) inside a letter: its openings, or its ink. x, y: the middle, h: half the height, wide and high: how far the whole place reaches from there; ems from the letter's origin. */
const hollow = (it, shape, ink) =>
  once(`hollow|${shape}|${ink}|${face(it)}`, () => {
    const { a, w, h, ox, oy, k } = inked(it, 300),
      n = w * h,
      out = new Uint8Array(n),
      todo = [0];
    out[0] = 1;
    while (todo.length) {
      const i = todo.pop(),
        c = i % w;
      for (const j of [c ? i - 1 : i, c < w - 1 ? i + 1 : i, i >= w ? i - w : i, i < n - w ? i + w : i])
        if (!out[j] && a[j] < 0.5) {
          out[j] = 1;
          todo.push(j);
        }
    }
    const own = out.map((v, i) => +(ink ? a[i] >= 0.5 : !v && a[i] < 0.5)),
      S = new Float64Array((w + 1) * (h + 1)),
      at = (x, y) => S[y * (w + 1) + x];
    let m = 0,
      X = 0,
      Y = 0,
      l = w,
      r = 0,
      u = h,
      d = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        S[(y + 1) * (w + 1) + x + 1] = own[y * w + x] + at(x + 1, y) + at(x, y + 1) - at(x, y);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (own[y * w + x]) {
          l = Math.min(l, x);
          r = Math.max(r, x);
          u = Math.min(u, y);
          d = Math.max(d, y);
          for (;;) {
            const b = m + 1,
              c = Math.ceil(b * shape);
            if (
              x < c
              || y < b
              || x + c >= w
              || y + b >= h
              || at(x + c + 1, y + b + 1) - at(x - c, y + b + 1) - at(x + c + 1, y - b) + at(x - c, y - b)
                < (2 * b + 1) * (2 * c + 1)
            )
              break;
            m = b;
            X = x;
            Y = y;
          }
        }
    return m ?
        {
          own,
          w,
          h,
          k,
          ox,
          oy,
          x: (X + 0.5 - ox) / k,
          y: (Y + 0.5 - oy) / k,
          half: m / k,
          wide: Math.max(X - l, r - X) / k,
          high: Math.max(Y - u, d - Y) / k,
        }
      : null;
  });
/* A picture that is only a stencil: f says how much of each pixel is there. */
const stencil = (w, h, f) => {
  const c = document.createElement("canvas"),
    x = c.getContext("2d"),
    d = x.createImageData(w, h);
  c.width = w;
  c.height = h;
  for (let i = 0; i < w * h; i++) {
    d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 255;
    d.data[i * 4 + 3] = 255 * f(i);
  }
  x.putImageData(d, 0, 0);
  return texture(c);
};
const cutout = (it, shape, ink) =>
  once(`cutout|${shape}|${ink}|${face(it)}`, () => {
    const q = inked(it, 1500),
      h = hollow(it, shape, ink),
      box = ({ w, h, ox, oy, k }) => ({ x: (w / 2 - ox) / k, y: (h / 2 - oy) / k, w: w / k, h: h / k });
    if (ink) return { rest: { tex: stencil(q.w, q.h, i => 1 - q.a[i]), ...box(q) } };
    /* the hole reaches a little under the ink, so no line of ground is left between them */
    const near = i => {
      for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (h.own[i + y * h.w + x]) return true;
      return false;
    };
    return {
      ink: { tex: stencil(q.w, q.h, i => q.a[i]), ...box(q) },
      rest: { tex: stencil(h.w, h.h, i => (near(i) ? 0 : 1)), ...box(h) },
    };
  });
/* A line that grows until one opening in it is the whole frame, and the next scene stands behind that opening. into: a letter ('o'), or 'ink' (the solid part of a letter); left out, the opening that needs the least growing, or ink if no letter has one.
   ground: the plain colour the line stands on. next(t, since) draws the scene as it will stand. While the opening is small, words in it are cut to pieces: bring them in by since, the seconds from the moment it has room for a picture half the size of the frame.
   The list also has view { x, y, s }, which took the line from its place to where it is now, and near, the same for the next scene: for a camera or a mask of your own. */
export function swallow(
  g,
  t,
  text,
  { at = 0, last = 1.2, into, ground = "#ffffff", moves = [], x = 0, y = 0, ...o },
  next,
) {
  const L = line(g, text, o),
    z = L.size,
    shape = +(g.W / g.H).toFixed(4),
    S0 = spell(L).words,
    u = (t - at) / last,
    middle = c => Math.abs(c.x + c.w / 2) + Math.abs(c.y - c.mid),
    among = into?.length === 1 ? S0.filter(c => c.s === into) : S0;
  const best = ink =>
      among
        .map(c => ({ c, h: hollow(c, shape, ink) }))
        .filter(q => q.h)
        .sort((p, q) => q.h.half * q.c.size - p.h.half * p.c.size || middle(p.c) - middle(q.c))[0],
    hole = into === "ink" ? null : best(false),
    { c, h } = hole ?? best(true),
    k = c.size,
    P = [c.x + h.x * k, c.y + h.y * k];
  /* S: how much it has to grow before nothing but the opening is left in the frame. q: how much of the frame the opening fills at first. It fills one side of it at u1; by then it stands in the middle, and the scene, which has grown less and so feels farther away, is already at rest. */
  const S = (0.52 * g.H) / (h.half * k),
    s = S ** (clamp(u) ** 2.4),
    q = Math.min(0.99, Math.max((2 * h.wide * k) / g.W, (2 * h.high * k) / g.H)),
    when = v => clamp(Math.log(v) / Math.log(S)) ** (1 / 2.4),
    u1 = when(1 / q),
    stay = 1 - smooth(0, 0.92 * u1, u),
    M = [(x + P[0]) * stay, (y + P[1]) * stay],
    since = t - at - last * when(S / 2.08);
  if (u >= 1) {
    next?.(t, since);
    return Object.assign(around([]), { near: { x: 0, y: 0, s: 1 } });
  }
  const view = { x: M[0] - P[0] * s, y: M[1] - P[1] * s, s },
    near = { x: M[0], y: M[1], s: q ** (0.92 * (1 - clamp(u / u1)) ** 2) };
  if (u <= 0) return Object.assign(speak(g, t, L, moves, { ...o, x, y }), { view, near });
  const sheet = cutout(c, shape, !hole),
    tone = x => hue(L, c, o, x),
    lay = (q, look) =>
      g.box({ x: c.x + q.x * k, y: c.y + q.y * k, w: q.w * k, h: q.h * k, tex: q.tex, mask: true, ...look }),
    r = sheet.rest,
    l = c.x + (r.x - r.w / 2) * k,
    e = l + r.w * k,
    b = c.y + (r.y - r.h / 2) * k,
    d = b + r.h * k,
    far = 2 * (g.W + g.H);
  if (next) g.group(near, () => next(t, since));
  g.box({ w: 2 * g.W, h: 2 * g.H, fill: hole ? ground : tone(P[0]), a: 1 - smooth(0.08, 0.4, u) });
  g.group(view, () => {
    lay(r, { fill: ground });
    for (const [x0, y0, x1, y1] of [
      [-far, -far, far, b + 2],
      [-far, d - 2, far, far],
      [-far, b, l + 2, d],
      [e - 2, b, far, d],
    ])
      g.box({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, fill: ground });
    speak(g, t, L, [() => Object.assign(it => ({ a: it.i === c.i ? 0 : 1 }), { letters: true })], {
      ...o,
      res: Math.min(6, s),
    });
    if (hole) lay(sheet.ink, { fill: tone(c.x), fill2: tone(c.x + c.w) });
  });
  return Object.assign(
    shift(
      around(L.words.map(w => ({ s: w.s, i: w.i, x: w.x, y: w.y - w.mid, w: w.w, size: w.size, a: 1 }))),
      view.x,
      view.y,
      s,
    ),
    { view, near },
  );
}

/* Where a letter can be pulled apart: the column with the least ink in its middle part, and the strokes that cross it there, each [middle, thickness]; ems from its origin. */
const seam = it =>
  once(`seam|${face(it)}`, () => {
    const { a, w, h, ox, oy, k } = inked(it, 300),
      wide = (it.w / it.size) * k,
      sum = c => {
        let v = 0;
        for (let y = 0; y < h; y++) v += a[y * w + c];
        return v;
      };
    let m = 0,
      least = Infinity;
    for (let c = Math.round(ox + 0.3 * wide); c <= ox + 0.7 * wide; c++) {
      const v = sum(c);
      if (v > 0.03 * k && v < least) {
        least = v;
        m = c;
      }
    }
    const lines = [];
    let n = 0,
      f = 0;
    for (let y = 0; y < h; y++) {
      const v = a[y * w + m];
      if (v > 0.02) {
        n += v;
        f += v * (y + 0.5);
      } else if (n) {
        lines.push([(f / n - oy) / k, n / k]);
        n = f = 0;
      }
    }
    return { m: (m + 0.5 - ox) / k, lines };
  });
/* A held note: one letter is drawn out for as long as it is sung, a wave runs through it, and it lets go. word: which one, the last if left out. letter: its place in the word. Round letters keep their shape (a e o u, then b c d g p q s z), and the last of those is taken if it is left out; i, t, k, v, w, x and y come apart. by: how far and wave: how high, in ems. */
export function hold(
  g,
  t,
  text,
  { at = 0, until = at + 1.4, word, letter, by = 5, wave = 0.12, moves = [], x = 0, y = 0, ...o } = {},
) {
  const L = line(g, text, o),
    S = spell(L).words,
    n = word ?? L.words.length - 1,
    own = S.filter(c => c.word === n),
    z = own[0].size,
    last = set => own.findLast(c => set.test(c.s.normalize("NFD"))),
    q = own[letter] ?? last(/[aeou]/i) ?? last(/[bcdgpqsz]/i) ?? own.at(-1),
    R = L.words.filter(w => w.line === q.line),
    far = Math.max(0, Math.min(by * z, 0.92 * g.W - R.at(-1).x - R.at(-1).w + R[0].x));
  const d = far * (1 - (1 - clamp((t - at) / (until - at))) ** 2) * (1 - settle((t - until) / 0.45)),
    pull = () =>
      Object.assign(
        it => (it.line !== q.line ? {} : { dx: Math.sign(it.i - q.i) * (d / 2), a: it.i === q.i && d > 0.5 ? 0 : 1 }),
        { letters: true },
      ),
    list = speak(g, t, L, [...moves, pull], { ...o, x, y });
  if (d > 0.5) {
    const { m, lines } = seam(q),
      p = pose(
        moves.map(f => f(t, L, g)),
        q,
      ),
      { size, font, align, max, lh, gap, ...rest } = o,
      look = { span: [L.left, L.right], ...rest },
      fill = hue(L, q, o, q.x + m * z),
      e0 = q.x + m * z - d / 2 + p.dx + x,
      e1 = e0 + d,
      base = q.y + p.dy + y,
      up = wave * z * clamp(d / z) * smooth(at + 0.1, at + 0.6, t),
      N = Math.ceil(d / (0.05 * z)) + 4;
    put(g, q, { a: p.a, dx: p.dx + x - d / 2, dy: p.dy + y, clip: [e0 - 4 * z, base, 8 * z, 8 * z] }, look);
    put(g, q, { a: p.a, dx: p.dx + x + d / 2, dy: p.dy + y, clip: [e1 + 4 * z, base, 8 * z, 8 * z] }, look);
    for (const [c, h] of lines)
      g.path(
        Array.from({ length: N + 1 }, (_, i) => {
          const f = i / N;
          return [
            e0 - 1 + (d + 2) * f,
            base + c * z + up * Math.sin(Math.PI * f) * Math.sin((2 * Math.PI * d * f) / (1.3 * z) - 32 * (t - at)),
          ];
        }),
        { w: h * z, fill, a: p.a, hdr: look.hdr },
      );
    Object.assign(list[n], { x: own[0].x + x + p.dx - d / 2, w: L.words[n].w + d, a: p.a });
  }
  return around(list);
}
