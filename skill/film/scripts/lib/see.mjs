/* What is wrong with the picture of a video, told from its pixels. Every frame is read small, 270 on its short side, as yuv420p, and cut into blocks of 15 by 15. */
export const SMALL = 270,
  B = 15;

/* Every limit with its reason. Differences are in steps of 8-bit video. A block is new when no place within reach in the frame before looks like it, and lost when the next frame has it nowhere. */
export const SEE = {
  new: 10 /* left over after the best match. Things that move leave less than 6 even when blurred, grain and compression less than 3 */,
  reach: 90 /* small pixels in one frame, a third of the short side: the eye follows nothing faster */,
  quiet: 2 /* times what changes nearby in the frames before and after, or it is movement and not a jump */,
  around: 2 /* frames before and after that must be quiet. A thing that flickers or ripples all the time rests for one */,
  edge: 8 /* blocks. A change that reaches to the edge of the picture from nearer than this may be a thing that comes in or leaves, and then as much changes this near in the next frame or the one before. A wipe crosses a quarter of the width in one frame */,
  calm: 3 /* times what is new nearby in the frames before and after, or it is an effect that goes on */,
  part: 0.01 /* of the picture, about one word of a headline. Less is not noticed at speed */,
  scene: 0.6 /* of all that is on screen new at once is another scene, not a thing that appears */,
  alike: 0.9 /* agreement of the coarse light of two frames. Above it the scene is the same, seen through an effect that bends its fine lines */,
  odd: 3 /* frames. What stays longer is seen as a thing that comes and goes */,
  flicker: 0.6 /* seconds. Odd frames closer than this are a flicker somebody made, one alone is a mistake */,
  rush: 0.25 /* of the change at a cut also in the frame before or after: the cut is hidden in a fast move, as in a whip or a roll */,
  repeat: 0.1 /* of the change of both neighbours, in the blocks that move. A frame shown twice differs from itself only by compression */,
  moving: 3 /* change of a block that really moves, more than grain and compression change it */,
  alive: 4 /* blocks that must move before and after a frame to say that it stands still */,
  still: 1.5 /* the most any block changes in a hold without life: twice what compression does to a frozen picture */,
  hold: 1.2 /* seconds. A stop that long without anything alive in it reads as a video that hangs */,
  end: 4 /* seconds the last picture may stand still */,
  empty: 0.8 /* seconds with nothing on screen. Up to half a second is a breath before a big moment */,
  flash: 3 /* flashes in one second over a quarter of the picture can cause seizures: WCAG 2.3.1 and ITU-R BT.1702 */,
  swing: 0.1 /* of full light, down and up again, is one flash if its dark side is under 0.8: the same rules */,
};

const blocks = (W, H) => ({ W, H, bx: Math.floor(W / B), by: Math.floor(H / B) });
/* Mean change of each block: brightness and both colour planes. */
export function change(a, b, S) {
  const { W, H, bx, by } = S,
    N = W * H,
    w = W >> 1,
    q = new Float32Array(bx * by);
  for (let k = 0; k < q.length; k++) {
    const X = (k % bx) * B,
      Y = Math.floor(k / bx) * B;
    let s = 0,
      c = 0;
    for (let y = Y; y < Y + B; y++)
      for (let x = X, o = y * W + X; x < X + B; x++, o++) {
        const d = a[o] - b[o];
        s += d < 0 ? -d : d;
      }
    for (let y = Y >> 1; y < (Y + B) >> 1; y++)
      for (let x = X >> 1, o = N + y * w + x, p = o + N / 4; x < (X + B) >> 1; x++, o++, p++)
        c += Math.abs(a[o] - b[o]) + Math.abs(a[p] - b[p]);
    q[k] = (s + 4 * c) / (B * B);
  }
  return q;
}
/* Looks for block k of frame b in frame a and returns what is left of the difference at the best place. */
export function missing(a, b, k, S, reach = SEE.reach) {
  const { W, H, bx } = S,
    N = W * H,
    w = W >> 1,
    X = (k % bx) * B,
    Y = Math.floor(k / bx) * B,
    V = N + N / 4;
  let best = Infinity,
    ux = 0,
    uy = 0;
  const at = (dx, dy) => {
    if (X + dx < 0 || Y + dy < 0 || X + dx + B > W || Y + dy + B > H) return;
    let s = 0;
    const lim = best * 64;
    for (let y = 0; y < B; y += 2) {
      const o = (Y + y) * W + X,
        p = (Y + y + dy) * W + X + dx,
        c = ((Y + y) >> 1) * w + (X >> 1),
        d = ((Y + y + dy) >> 1) * w + ((X + dx) >> 1);
      for (let x = 0, i = 0; x < B; x += 2, i++)
        s +=
          Math.abs(b[o + x] - a[p + x]) + Math.abs(b[N + c + i] - a[N + d + i]) + Math.abs(b[V + c + i] - a[V + d + i]);
      if (s >= lim) return;
    }
    best = s / 64;
    ux = dx;
    uy = dy;
  };
  const ring = (from, to, step) => {
    for (let dy = -to; dy <= to; dy += step)
      for (let dx = -to; dx <= to; dx += step) if (Math.abs(dx) > from || Math.abs(dy) > from) at(dx, dy);
  };
  at(0, 0);
  if (best <= 3) return best;
  ring(0, Math.min(24, reach), 3);
  if (best > SEE.new && reach > 24) ring(24, reach, 6);
  const cx = ux,
    cy = uy;
  for (let dy = cy - 3; dy <= cy + 3; dy++) for (let dx = cx - 3; dx <= cx + 3; dx++) at(dx, dy);
  return best;
}
const place = (list, S) => {
  const x = list.reduce((s, k) => s + (k % S.bx) + 0.5, 0) / list.length / S.bx,
    y = list.reduce((s, k) => s + Math.floor(k / S.bx) + 0.5, 0) / list.length / S.by;
  return (
    [
      y < 0.36 ? "top"
      : y > 0.64 ? "bottom"
      : "",
      x < 0.36 ? "left"
      : x > 0.64 ? "right"
      : "",
    ]
      .filter(Boolean)
      .join(" ") || "middle"
  );
};
const detail = (a, k, S) => {
  const X = (k % S.bx) * B,
    Y = Math.floor(k / S.bx) * B;
  let lo = 255,
    hi = 0;
  for (let y = Y; y < Y + B; y += 2)
    for (let x = X; x < X + B; x += 2) {
      const v = a[y * S.W + x];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  return hi - lo;
};
const light = (a, S) =>
  Float32Array.from({ length: S.bx * S.by }, (_, k) => {
    const X = (k % S.bx) * B,
      Y = Math.floor(k / S.bx) * B;
    let s = 0;
    for (let y = Y; y < Y + B; y++) for (let x = X, o = y * S.W + X; x < X + B; x++, o++) s += a[o];
    return s / (B * B);
  });
/* 1 when the light lies in the same places in both, 0 when they have nothing in common. */
const alike = (a, b) => {
  const mean = v => v.reduce((s, x) => s + x, 0) / v.length,
    A = mean(a),
    B = mean(b);
  let ab = 0,
    aa = 0,
    bb = 0;
  for (let k = 0; k < a.length; k++) {
    ab += (a[k] - A) * (b[k] - B);
    aa += (a[k] - A) ** 2;
    bb += (b[k] - B) ** 2;
  }
  return (2 * ab) / Math.max(aa + bb, 1e-9);
};
/* The liveliest block, less what most blocks do: grain and compression are everywhere, movement is somewhere. */
const life = (a, b, S) => {
  const s = change(a, b, S).sort();
  return s.at(-1) - s[s.length >> 2];
};
const empty = (a, lit, S) => {
  const mid = Float32Array.from(lit).sort()[lit.length >> 1];
  let n = 0;
  for (let k = 0; k < lit.length; k++) if (Math.abs(lit[k] - mid) > 6 || detail(a, k, S) > 24) n++;
  return n < 2;
};

/* Reads the frames once and keeps what the rules below need. sudden: { kind, i, share, where } with kind odd (away again after a few frames), part (a part changes at once) or scene. */
export async function watch(frames, { W, H, fps }) {
  const S = blocks(W, H),
    K = S.bx * S.by,
    LAG = 5,
    long = Math.round(SEE.hold * fps),
    KEEP = long + 2,
    F = [],
    Q = [],
    M = new Map(),
    out = { S, fps, light: [], diff: [], soon: [], late: [], blank: [], sudden: [], twice: [] };
  let n = 0;
  const f = i => F[i % KEEP],
    raw = (i, k) => (i < 1 || i >= n ? 0 : Q[i % KEEP][k]);
  const fresh = (i, k) => {
    if (raw(i, k) <= SEE.new) return 0;
    let m = M.get(i);
    if (!m) {
      M.set(i, (m = new Float32Array(K).fill(-1)));
      M.delete(i - 12);
    }
    if (m[k] < 0) m[k] = Math.max(missing(f(i - 1), f(i), k, S), missing(f(i), f(i - 1), k, S));
    return m[k];
  };
  const under = (i, k, r, v, lim) => {
    const x = k % S.bx,
      y = Math.floor(k / S.bx);
    for (let b = Math.max(0, y - r); b <= Math.min(S.by - 1, y + r); b++)
      for (let a = Math.max(0, x - r); a <= Math.min(S.bx - 1, x + r); a++) if (v(i, b * S.bx + a) >= lim) return false;
    return true;
  };
  /* True when everything from block k to an edge of the picture changes with it. */
  const open = (c, k) => {
    const x = k % S.bx,
      y = Math.floor(k / S.bx),
      to = (n, step) => {
        if (n >= SEE.edge) return false;
        for (let j = 1; j <= n; j++) if (c[k + j * step] <= SEE.new) return false;
        return true;
      };
    return to(x, -1) || to(S.bx - 1 - x, 1) || to(y, -S.bx) || to(S.by - 1 - y, S.bx);
  };
  const quiet = (i, k, v) => under(i, k, 3, raw, v / SEE.quiet),
    calm = (i, k, v) => under(i, k, 2, fresh, v / SEE.calm);
  /* What block k shows in frame i that neither frame a nor frame z shows. */
  const apart = (a, i, z, k) => {
    const X = (k % S.bx) * B,
      Y = Math.floor(k / S.bx) * B,
      A = f(a),
      I = f(i),
      Z = f(z);
    let s = 0;
    for (let y = Y; y < Y + B; y++)
      for (let x = X, o = y * W + X; x < X + B; x++, o++) {
        const d = I[o] - A[o],
          e = I[o] - Z[o];
        if (d * e > 0) s += Math.min(Math.abs(d), Math.abs(e));
      }
    return s / (B * B);
  };
  /* True when the blocks that move before and after frame i, which are mostly the same ones, stand still in it. Grain changes every block at once, so the lower quartile of all blocks is taken off first. */
  const stuck = i => {
    const [a, c, z] = [i - 1, i, i + 1].map(j => {
      const q = Q[j % KEEP],
        floor = Float32Array.from(q).sort()[K >> 2];
      return k => q[k] - floor;
    });
    let both = 0,
      one = 0,
      near = 0,
      now = 0,
      A = 0,
      Z = 0;
    for (let k = 0; k < K; k++) {
      const p = a(k),
        n = z(k);
      if (p > SEE.moving || n > SEE.moving) one++;
      if (p > SEE.moving && n > SEE.moving) {
        both++;
        near += Math.min(p, n);
        now += Math.max(0, c(k));
        A += p;
        Z += n;
      }
    }
    return both >= SEE.alive && both > one / 2 && now < SEE.repeat * near && Math.max(A, Z) < 3 * Math.min(A, Z);
  };
  /* True when frame i shows block k as a mix of frames i - 1 and i + 1, as an open shutter does with a thing that comes at once. In a move most pixels show the one or the other. */
  const mixed = (i, k) => {
    const X = (k % S.bx) * B,
      Y = Math.floor(k / S.bx) * B,
      A = f(i - 1),
      I = f(i),
      Z = f(i + 1);
    let all = 0,
      mix = 0;
    for (let y = Y; y < Y + B; y++)
      for (let x = X, o = y * W + X; x < X + B; x++, o++) {
        const d = Z[o] - A[o];
        if (Math.abs(d) < SEE.new) continue;
        const w = (I[o] - A[o]) / d;
        all++;
        if (w > 0.15 && w < 0.85) mix++;
      }
    return mix > 0.8 * all && all > 0;
  };
  /* Blocks that change from frame i - 1 to frame z and hardly before or after, to something that was not there. */
  const jumps = (i, z, c, hot, lull = SEE.quiet * (z - i + 1)) =>
    hot.filter(k => {
      for (let j = 1; j <= SEE.around; j++)
        for (const q of [i - j, z + j]) if (!under(q, k, 3, raw, c[k] / lull)) return false;
      if (open(c, k) && !(under(i - 1, k, SEE.edge, raw, 0.7 * c[k]) && under(z + 1, k, SEE.edge, raw, 0.7 * c[k])))
        return false;
      const m = z > i ? Math.max(missing(f(i - 1), f(z), k, S), missing(f(z), f(i - 1), k, S)) : fresh(i, k);
      return m > SEE.new && calm(i - 1, k, m) && calm(z + 1, k, m);
    });
  const look = i => {
    if (i > 1 && i < n - 1 && stuck(i)) out.twice.push(i);
    const c = Q[i % KEEP],
      hot = [];
    for (let k = 0; k < K; k++) if (c[k] > SEE.new) hot.push(k);
    if (hot.length < (K * SEE.part) / 2) return;
    for (let d = 1; d <= SEE.odd && i + d < n; d++) {
      const list = hot.filter(
        k =>
          raw(i + d, k) > SEE.new
          && apart(i - 1, i, i + d, k) > 0.7 * Math.min(c[k], raw(i + d, k))
          && quiet(i - 1, k, c[k])
          && quiet(i + d + 1, k, c[k])
          && fresh(i, k) > SEE.new
          && fresh(i + d, k) > SEE.new
          && missing(f(i - 1), f(i + d), k, S, 6) < SEE.new / 2,
      );
      if (list.length >= (K * SEE.part) / 2)
        return void out.sudden.push({ kind: "odd", i, last: i + d - 1, share: list.length / K, where: place(list, S) });
    }
    if (
      hot.length > K * 0.05
      && hot.filter(k => c[k] > 2 * Math.max(raw(i - 1, k), raw(i + 1, k))).length > SEE.scene * hot.length
    ) {
      const all = hot.filter(k => fresh(i, k) > SEE.new).length;
      let seen = 0;
      for (let k = 0; k < K; k++) if (c[k] > SEE.new || detail(f(i), k, S) > 16 || detail(f(i - 1), k, S) > 16) seen++;
      if (all > SEE.scene * seen && alike(out.light[i - 1], out.light[i]) < SEE.alike)
        return void out.sudden.push({
          kind: "scene",
          i,
          share: all / K,
          where: "",
          fast: Math.max(out.diff[i - 1], out.diff[i + 1] ?? 0) > SEE.rush * out.diff[i],
        });
    }
    /* An open shutter shows half of a thing in one frame and all of it in the next, so a jump may take two steps. */
    const part = (z, c, hot) => {
      const list = jumps(i, z, c, hot);
      if (list.length >= K * SEE.part)
        return out.sudden.push({ kind: "part", i, last: z, share: list.length / K, where: place(list, S) });
    };
    if (part(i, c, hot) || i + 1 >= n) return;
    const two = change(f(i - 1), f(i + 1), S);
    part(
      i + 1,
      two,
      hot.filter(k => two[k] > SEE.new && mixed(i, k)),
    );
  };
  for await (const b of frames) {
    const back = Math.round(fps / 4);
    F[n % KEEP] = b;
    Q[n % KEEP] = n ? change(f(n - 1), b, S) : new Float32Array(K);
    n++;
    const lit = light(b, S);
    out.light.push(lit);
    out.blank.push(empty(b, lit, S));
    out.diff.push(Q[(n - 1) % KEEP].reduce((s, v) => s + v, 0) / K);
    out.soon.push(n > back ? life(f(n - 1 - back), b, S) : Infinity);
    out.late.push(n > long ? life(f(n - 1 - long), b, S) : Infinity);
    if (n > LAG) look(n - LAG);
  }
  for (let i = Math.max(1, n - LAG + 1); i < n; i++) look(i);
  return { ...out, n };
}

/* Runs of frames for which ok(i) holds, as [first, last]. */
const runs = (n, ok) => {
  const r = [];
  let a = -1;
  for (let i = 0; i <= n; i++) {
    const on = i < n && ok(i);
    if (on && a < 0) a = i;
    if (!on && a >= 0) {
      r.push([a, i - 1]);
      a = -1;
    }
  }
  return r;
};
/* Stretches with more than SEE.flash flashes in one second. A turn counts when a quarter of the picture more gets brighter than darker within 70 ms, or the other way round; bright things that only pass by do both at once. */
export function strobes({ light: L, fps, n }) {
  const K = L[0]?.length ?? 0,
    lum = y => Math.max(0, (y - 16) / 219) ** 2.4,
    net = new Float32Array(n),
    turns = [];
  for (let k = 0; k < K; k++) {
    let lo = lum(L[0][k]),
      hi = lo,
      dir = 0;
    for (let i = 1; i < n; i++) {
      const v = lum(L[i][k]);
      if (dir <= 0 && v - lo >= SEE.swing && lo < 0.8) {
        dir = 1;
        net[i]++;
        hi = v;
      } else if (dir >= 0 && hi - v >= SEE.swing && v < 0.8) {
        dir = -1;
        net[i]--;
        lo = v;
      }
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  }
  for (let i = 1, dir = 0; i < n; i++) {
    let s = 0;
    for (let j = Math.max(0, i - Math.round(0.07 * fps) + 1); j <= i; j++) s += net[j];
    if (dir <= 0 && s >= K / 4) {
      dir = 1;
      turns.push(i);
    } else if (dir >= 0 && s <= -K / 4) {
      dir = -1;
      turns.push(i);
    }
  }
  const need = 2 * (SEE.flash + 1),
    out = [];
  for (let j = need - 1; j < turns.length; j++)
    if (turns[j] - turns[j - need + 1] <= fps) {
      const a = turns[j - need + 1];
      if (out.length && a <= out.at(-1)[1]) out.at(-1)[1] = turns[j];
      else out.push([a, turns[j]]);
    }
  return out;
}
/* Stretches in which nothing at all moves for longer than SEE.hold: every frame is like the one a quarter of a second and the one a whole hold before it. */
export function stills({ soon, late, blank, fps, n }) {
  const long = Math.round(SEE.hold * fps),
    out = [];
  let calm = 0;
  for (let i = 0; i < n; i++) {
    calm = soon[i] < SEE.still && !blank[i] ? calm + 1 : 0;
    if (calm > long - Math.round(fps / 4) && late[i] < SEE.still) {
      const a = i - long;
      if (out.length && a <= out.at(-1)[1] + 1) out.at(-1)[1] = i;
      else out.push([a, i]);
    }
  }
  return out;
}
/* The facts as findings: { at, to, stop, what, over }. over says how far past its limit it is. cuts are the seconds the film declares, turning the frames in which one of its transitions runs: what jumps, blinks or steps there is the way it changes scenes. */
export function faults(w, cuts = [], turning = new Set()) {
  const { n, fps, blank } = w,
    moves = i => turning.has(i) || turning.has(i - 1),
    sudden = w.sudden.filter(s => !moves(s.i)),
    twice = w.twice.filter(i => !moves(i)),
    t = i => i / fps,
    pc = x => `${(x * 100).toFixed(x < 0.1 ? 1 : 0)} %`,
    declared = i => cuts.some(c => Math.abs(c * fps - i) <= 1.01),
    out = [],
    add = (i, what, over, stop, last = i) => out.push({ at: t(i), to: t(last), what, over, stop });
  const holes = runs(n, i => blank[i]).filter(([a, z]) => a > 0 && z < n - 1),
    inHole = i => holes.some(([a, z]) => i >= a && i <= z + 1);
  for (const [a, z] of holes) {
    const long = t(z - a + 1),
      hard = sudden.some(s => s.i === a || s.i === z + 1);
    if (long < 0.25 && hard && !declared(a) && !declared(z + 1))
      add(a, `${z - a + 1} empty frame${z > a ? "s" : ""} between two pictures`, 9, true, z);
    else if (long > SEE.empty)
      add(a, `nothing on screen for ${long.toFixed(2)} s`, long / SEE.empty, long > 2.5 * SEE.empty, z);
  }
  const odd = sudden.filter(s => s.kind === "odd" && !declared(s.i) && !inHole(s.i)),
    alone = odd.filter(s => !odd.some(o => o !== s && Math.abs(o.i - s.i) < SEE.flicker * fps));
  for (const s of alone)
    add(
      s.i,
      `${s.last > s.i ? `${s.last - s.i + 1} frames show` : "one frame shows"} something the frames around do not (${pc(s.share)} of the picture, ${s.where})`,
      s.share / SEE.part,
      true,
      s.last,
    );
  for (const s of odd.filter(q => !alone.includes(q)))
    add(s.i, `flickers (${pc(s.share)} of the picture, ${s.where})`, s.share / SEE.part, false);
  for (const s of sudden)
    if (!declared(s.i) && !inHole(s.i)) {
      if (s.kind === "scene")
        add(
          s.i,
          s.fast ?
            "the scene changes in one frame in the middle of a fast move"
          : "a hard cut that the film does not declare in cuts",
          s.share / 0.05,
          !s.fast,
        );
      if (s.kind === "part" && !sudden.some(o => o.kind === "scene" && Math.abs(o.i - s.i) < 2))
        add(
          s.i,
          `${pc(s.share)} of the picture (${s.where}) comes or goes ${s.last > s.i ? "within two frames" : "in a single frame"}`,
          s.share / SEE.part,
          false,
        );
    }
  const gaps = new Map();
  for (let j = 1; j < twice.length; j++) {
    const g = twice[j] - twice[j - 1];
    gaps.set(g, (gaps.get(g) ?? 0) + 1);
  }
  const [gap, often] = [...gaps].sort((x, y) => y[1] - x[1])[0] ?? [0, 0];
  if (often > 4 && gap < 10 && often > twice.length / 2)
    add(
      twice[0],
      `one frame in ${gap} repeats the one before, ${twice.length} times: it moves at ${Math.round(fps * (1 - 1 / gap))} pictures a second, not ${Math.round(fps)}`,
      9,
      (twice.length * gap) / n > 0.25,
      twice.at(-1),
    );
  else for (const i of twice) add(i, "a frame is shown twice in the middle of a move", 1, false);
  for (const [a, z] of stills(w)) {
    const long = t(z - a + 1),
      last = z >= n - 2;
    if (long > (last ? SEE.end : SEE.hold + 0.05))
      add(
        a,
        `nothing moves for ${long.toFixed(2)} s${last ? " at the end" : ""}`,
        long / SEE.hold,
        long > 2.5 * SEE.hold && !last,
        z,
      );
  }
  for (const [a, z] of strobes(w))
    add(a, `brightness flashes more than ${SEE.flash} times a second, which can cause seizures`, 20, true, z);
  return out;
}
