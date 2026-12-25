/* What is wrong inside single pictures of a video: bands in gradients, and colours that do not belong. Pictures come at full size as yuv420p, two for each second. */
export const EVERY = 0.5;

export const STILL = {
  run: 16 /* pixels of one even tone on 1080 lines. Narrower steps look like a slope */,
  steps: 3 /* of them in a row, all going up or all going down, are a stair and not a shape */,
  seen: 0.03 /* of the light between two steps. People see 1 % in a test and about 3 % on a screen in a lit room */,
  banded: 0.08 /* of the picture, in three pictures one after another. Less is an edge of a shadow, shorter is gone before it is seen */,
  off: 0.04 /* from every mix of the palette in OKLab. 0.02 is what people just see side by side, compression moves colours by as much */,
  foreign: 0.01 /* of the picture, about one word of a headline */,
};

const contrast = (a, b) => {
  const l = y => Math.max(0, (y - 16) / 219) ** 2.4,
    x = l(a),
    y = l(b);
  return Math.abs(x - y) / (Math.max(x, y) + 0.005);
};
/* How many of n pixels in a line lie on a stair of even tones. */
export function stairs(a, start, step, n, run) {
  let hit = 0,
    from = 0,
    v = a[start],
    flat = 0,
    len = 0,
    dir = 0,
    clear = 0;
  const close = () => {
    if (flat >= STILL.steps && clear >= STILL.steps - 1) hit += len;
    flat = len = dir = clear = 0;
  };
  for (let i = 1; i <= n; i++) {
    const w = i < n ? a[start + i * step] : 999;
    if (w === v) continue;
    const size = i - from,
      d = w - v;
    if (size < run) close();
    else {
      flat++;
      len += size;
      if (Math.abs(d) > 3) close();
      else {
        if (dir && Math.sign(d) !== dir) {
          close();
          flat = 1;
          len = size;
        }
        dir = Math.sign(d);
        if (contrast(v, w) >= STILL.seen) clear++;
      }
    }
    from = i;
    v = w;
  }
  return hit;
}
const banding = (a, W, H) => {
  const run = (STILL.run * Math.min(W, H)) / 1080;
  let across = 0,
    down = 0,
    n = 0,
    m = 0;
  for (let y = 4; y < H; y += 8) {
    across += stairs(a, y * W, 1, W, run);
    n += W;
  }
  for (let x = 4; x < W; x += 8) {
    down += stairs(a, x, W, H, run);
    m += H;
  }
  return Math.max(across / n, down / m);
};

const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const ab = ([r, g, b]) => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
/* The outline, in the colour plane of OKLab, of everything the palette can mix to with light, black and white. */
export function outline(palette) {
  const P = Object.values(palette).map(c => [1, 3, 5].map(i => lin(parseInt(c.slice(i, i + 2), 16) / 255))),
    pts = [[0, 0]];
  for (const p of P)
    for (const q of P) for (let k = 0; k <= 8; k++) pts.push(ab(p.map((v, i) => v + ((q[i] - v) * k) / 8)));
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = list => {
    const h = [];
    for (const p of list) {
      while (
        h.length > 1
        && (h.at(-1)[0] - h.at(-2)[0]) * (p[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (p[0] - h.at(-2)[0]) <= 0
      )
        h.pop();
      h.push(p);
    }
    return h.slice(0, -1);
  };
  return [...half(pts), ...half(pts.reverse())];
}
/* 0 inside the outline, else the way to its nearest edge. */
export function outside(hull, [x, y]) {
  let inside = hull.length > 2,
    best = Infinity;
  for (let i = 0; i < hull.length; i++) {
    const [ax, ay] = hull[i],
      [bx, by] = hull[(i + 1) % hull.length],
      dx = bx - ax,
      dy = by - ay,
      u = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    if (dx * (y - ay) - dy * (x - ax) < 0) inside = false;
    best = Math.min(best, Math.hypot(x - ax - u * dx, y - ay - u * dy));
  }
  return inside ? 0 : best;
}
function foreign(a, W, H, hull, [kr, kb]) {
  const N = W * H,
    w = W >> 1,
    h = H >> 1,
    sum = [0, 0, 0];
  let n = 0,
    all = 0;
  for (let y = 2; y < h; y += 4)
    for (let x = 2; x < w; x += 4) {
      const Y = (a[y * 2 * W + x * 2] - 16) / 219,
        U = (a[N + y * w + x] - 128) / 224,
        V = (a[N + (N >> 2) + y * w + x] - 128) / 224,
        r = Y + 2 * (1 - kr) * V,
        b = Y + 2 * (1 - kb) * U,
        c = [r, (Y - kr * r - kb * b) / (1 - kr - kb), b].map(v => Math.min(1, Math.max(0, v)));
      all++;
      if (outside(hull, ab(c.map(lin))) > STILL.off) {
        n++;
        for (let i = 0; i < 3; i++) sum[i] += c[i];
      }
    }
  return {
    share: n / all,
    colour:
      "#"
      + sum
        .map(v =>
          Math.round((255 * v) / Math.max(1, n))
            .toString(16)
            .padStart(2, "0"),
        )
        .join(""),
  };
}

/* pictures: one every EVERY seconds. Neighbouring pictures with the same fault become one finding with the worst of them. */
export async function inspect(pictures, { W, H, palette, sd = false }) {
  const hull = palette && outline(palette),
    list = [];
  for await (const a of pictures)
    list.push({
      band: banding(a, W, H),
      odd: hull ? foreign(a, W, H, hull, sd ? [0.299, 0.114] : [0.2126, 0.0722]) : { share: 0 },
    });
  const out = [],
    stretch = (of, limit, least, say) => {
      for (let i = 0; i < list.length; i++) {
        let z = i;
        while (z < list.length && of(list[z]) >= limit) z++;
        if (z - i >= Math.min(least, list.length)) {
          const top = list.slice(i, z).reduce((m, q) => (of(q) > of(m) ? q : m));
          out.push({ at: i * EVERY, to: (z - 1) * EVERY, what: say(top), over: of(top) / limit, stop: false });
        }
        i = Math.max(i, z);
      }
    },
    pc = x => `${Math.round(x * 100)} %`;
  stretch(
    q => q.band,
    STILL.banded,
    3,
    q => `bands in a gradient, up to ${pc(q.band)} of the picture; a little more grain hides them`,
  );
  stretch(
    q => q.odd.share,
    STILL.foreign,
    1,
    q => `${q.odd.colour} is no mix of the palette (${pc(q.odd.share)} of the picture)`,
  );
  return out;
}
