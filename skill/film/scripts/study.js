/* Measures a video inside the web page that plays it. Run this text in the page (browser tool or console); it adds S. Nothing is downloaded and nothing sounds aloud.
   Frames have numbers: frame k is on screen at k / S.fps seconds. Boxes and places are fractions of the picture, 0 to 1, from the top left.

   await S.open()                          picks the video, stops it, finds its frame rate
   S.load(from, to)                        keeps every frame of a range (seconds), in the background; S.state() says how far it is
   await S.sheet([from, to, n], o)         a contact sheet over the page: then take a screenshot. o: cols, w, box [x, y, w, h]. A list of frame numbers works too: { frames }
   S.hide()                                takes the sheet away
   await S.hex(k, [[x, y], ...])           the colours at some points
   await S.diff(from, to)                  how much each frame differs from the one before: a cut is a spike, 0 is a repeated frame
   await S.things(k, o)                    the separate things in a frame: box, middle, size, colour. o: box, min, near (how different from the ground counts, 40), ground '#hex'
   await S.follow(k0, k1, [x, y], o)       one thing from frame to frame, starting nearest to a place
   S.fit([[k, value], ...])                the curve of a movement, best with values over 100: distance, frames, the kit's name for it, or a bezier with its error
   await S.listen(from, to)                loudness ten times a second and the sharp sounds, low, middle and high; plays the range once, silently
   await S.camera(k0, k1)                  how the whole picture moves from frame to frame: [frame, x, y, zoom, sure], added up from the first. x and y as shares of the width and height, zoom 1 at the start; sure is the share of the picture that agrees, under .4 is a guess
   S.sum(path)                             a path of follow or camera in a few numbers that can be compared between videos: how long, how far (shares of the frame), size, where it is fastest and half way, how far past its end
   await S.reveal(k0, k1, { box })         how a line of text comes in: by letter, word or line, in what order, how far apart, how long each takes, from where, how large, sharp and coloured. When the line itself travels it follows its words, and says how the line itself moves meanwhile. k0: before the first letter, k1: all of it at rest, box: around it with room for the way in. Backwards (k0 after k1) it reads how the line leaves
   await S.join(k0, k1)                    how one scene becomes the next: a cut, a fade, a sweep and its direction, or from which point; how much of the frame is neither scene on the way and in what colour; when each part of the frame changes. k0: the last frame of the old scene, k1: the first of the new one at rest
   await S.sound(from, to)                 one sound in a range that holds only it, over whatever was there just before: when it lands, how long it rises and falls, how bright, its pitch or that it has none. Plays the range once, silently
   S.style(from, to)                       the numbers of the whole look, in the background: pace, stillness, light, colour, how full the frame is. S.state().style has them when it is done
   A file on this computer is measured by the same functions with `film study`. */
window.S = (() => {
  const kept = new Map(),
    run = { wanted: 0, left: 0, error: "" };
  let v,
    fps = 60,
    W = 0,
    H = 0,
    turn = 0;
  const wait = ms => new Promise(ok => setTimeout(ok, ms));
  const clear = () => {
    if (document.querySelector(".ad-showing")) throw new Error("an advert is playing: wait for it to end, then go on");
  };
  const seek = t =>
    new Promise(ok => {
      let over = false;
      const done = () => {
        if (over) return;
        over = true;
        v.removeEventListener("seeked", done);
        setTimeout(ok, 25);
      };
      v.addEventListener("seeked", done);
      v.currentTime = t;
      setTimeout(done, 3000);
    });
  const open = async (i = 0) => {
    clear();
    v = document.querySelectorAll("video")[i];
    if (!v) throw new Error("no video on this page");
    v.muted = true;
    W = v.videoWidth;
    H = v.videoHeight;
    const at = [];
    await seek(0);
    await v.play();
    await new Promise(ok => {
      const next = (_, m) => {
        at.push(m.mediaTime);
        at.length < 40 ? v.requestVideoFrameCallback(next) : ok();
      };
      v.requestVideoFrameCallback(next);
      setTimeout(ok, 4000);
    });
    v.pause();
    const gaps = at
        .slice(1)
        .map((t, k) => t - at[k])
        .filter(d => d > 0.004)
        .sort((a, b) => a - b),
      gap = gaps[Math.floor(gaps.length * 0.3)] ?? 1 / 30;
    fps = [24, 25, 30, 50, 60].reduce((a, b) => (Math.abs(1 / b - gap) < Math.abs(1 / a - gap) ? b : a));
    /* 60 and 59.94 differ by less than the rounding of one gap. Half a frame apart, some seconds later, the time of one frame tells which it is; a video too short for that gets the whole number. */
    const slow = (fps * 1000) / 1001,
      later = Math.min(v.duration - 0.3, at[0] + 0.5 / (fps - slow));
    if (fps % 25 && at.length > 19 && (later - at[0]) * (fps - slow) > 0.15) {
      const t = await new Promise(ok => {
          v.requestVideoFrameCallback((_, m) => ok(m.mediaTime));
          v.currentTime = later;
          setTimeout(ok, 3000);
        }),
        off = rate => {
          const n = (t - at[0]) * rate;
          return Math.abs(n - Math.round(n));
        };
      if (t > at[0] && off(slow) + 0.1 < off(fps)) fps = +slow.toFixed(3);
    }
    /* A page in the background gets few of those calls. Then the new pictures in steps of 1/120 s are counted, at the liveliest of five places. */
    let from = "playing";
    if (at.length < 20) {
      from = "counting";
      const c = new OffscreenCanvas(160, 90),
        x = c.getContext("2d", { willReadFrequently: true });
      let most = 0;
      for (const p of [0.15, 0.35, 0.5, 0.65, 0.85]) {
        let last,
          n = 0;
        for (let i = 0; i <= 48; i++) {
          await seek(p * v.duration + i / 120 + 0.001);
          x.drawImage(v, 0, 0, 160, 90);
          const { data: d } = x.getImageData(0, 0, 160, 90);
          if (last && d.some((q, j) => Math.abs(q - last[j]) > 3)) n++;
          last = d;
        }
        most = Math.max(most, n);
      }
      const seen = most / 0.4;
      if (seen < 20) from = "a guess: too little moves; set S.fps";
      else
        fps =
          seen > 40 ? 60
          : seen > 27 ? 30
          : 24;
    }
    return { seconds: +v.duration.toFixed(3), size: [W, H], fps, "fps from": from };
  };
  const shot = async k => {
    if (kept.has(k)) return kept.get(k);
    clear();
    await seek((k + 0.5) / fps);
    const c = new OffscreenCanvas(W, H);
    c.getContext("2d").drawImage(v, 0, 0);
    return c.convertToBlob({ type: "image/webp", quality: 0.97 });
  };
  const load = (from, to) => {
    const mine = ++turn,
      list = [];
    for (let k = Math.round(from * fps); k <= Math.round(to * fps); k++) if (!kept.has(k)) list.push(k);
    Object.assign(run, { wanted: list.length, left: list.length, error: "" });
    (async () => {
      for (const k of list) {
        if (mine !== turn) return;
        try {
          kept.set(k, await shot(k));
        } catch (e) {
          run.error = String(e);
          return;
        }
        run.left--;
      }
    })();
    return `${list.length} frames`;
  };
  const read = async (k, box = [0, 0, 1, 1], w = W) => {
    const b = await createImageBitmap(await shot(k)),
      [x, y, bw, bh] = box,
      iw = Math.max(1, Math.round(w * bw)),
      ih = Math.max(1, Math.round((w * H * bh) / W)),
      c = new OffscreenCanvas(iw, ih),
      g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(b, x * W, y * H, bw * W, bh * H, 0, 0, iw, ih);
    b.close();
    return { d: g.getImageData(0, 0, iw, ih).data, w: iw, h: ih, box };
  };
  const hexOf = (r, g, b) => "#" + [r, g, b].map(q => Math.round(q).toString(16).padStart(2, "0")).join("");
  const sheet = async (what, { cols = 5, w = 252, box = [0, 0, 1, 1] } = {}) => {
    const ks =
        what.frames
        ?? (([a, b, n]) =>
          Array.from({ length: n }, (_, i) => Math.round((a + ((b - a) * i) / Math.max(1, n - 1)) * fps)))(what),
      h = Math.round((w * H * box[3]) / (W * box[2]));
    let c = document.getElementById("S-sheet");
    if (!c) {
      c = document.createElement("canvas");
      c.id = "S-sheet";
      document.documentElement.append(c);
    }
    c.width = cols * (w + 3);
    c.height = Math.ceil(ks.length / cols) * (h + 3);
    const s = Math.min(1, innerWidth / c.width, innerHeight / c.height);
    c.style.cssText = `position:fixed;left:0;top:0;z-index:2147483647;width:${c.width * s}px;height:${c.height * s}px`;
    const x = c.getContext("2d");
    x.fillStyle = "#c0f";
    x.fillRect(0, 0, c.width, c.height);
    for (const [i, k] of ks.entries()) {
      const b = await createImageBitmap(await shot(k)),
        X = (i % cols) * (w + 3),
        Y = Math.floor(i / cols) * (h + 3),
        text = `${k}  ${(k / fps).toFixed(3)}`;
      x.drawImage(b, box[0] * W, box[1] * H, box[2] * W, box[3] * H, X, Y, w, h);
      b.close();
      x.font = "bold 11px monospace";
      x.fillStyle = "#000b";
      x.fillRect(X, Y, text.length * 6.7 + 6, 14);
      x.fillStyle = "#ff0";
      x.fillText(text, X + 3, Y + 11);
    }
    return { sheet: [c.width, c.height], window: [innerWidth, innerHeight], scale: +s.toFixed(2) };
  };
  const hex = async (k, points) => {
    const g = await read(k);
    return points.map(([x, y]) => {
      const i = (Math.round(y * (g.h - 1)) * g.w + Math.round(x * (g.w - 1))) * 4;
      return hexOf(g.d[i], g.d[i + 1], g.d[i + 2]);
    });
  };
  const diff = async (from, to) => {
    let last;
    const out = [];
    for (let k = Math.round(from * fps); k <= Math.round(to * fps); k++) {
      const { d } = await read(k, undefined, 160);
      if (last) {
        let s = 0;
        for (let i = 0; i < d.length; i++) if (i % 4 < 3) s += Math.abs(d[i] - last[i]);
        out.push([k, +(s / d.length / 0.75).toFixed(2)]);
      }
      last = d;
    }
    return out;
  };
  /* The ground is the most common colour along the edge of the box, unless it is given. Edges are placed between pixels by how much of a pixel is covered. */
  const things = async (k, { box = [0, 0, 1, 1], min = 40, near = 40, ground, w = W } = {}) => {
    const g = await read(k, box, w),
      { d } = g,
      n = g.w * g.h,
      votes = new Map();
    let base = ground && [1, 3, 5].map(i => parseInt(ground.slice(i, i + 2), 16));
    if (!base) {
      for (let x = 0; x < g.w; x += 2)
        for (const y of [0, g.h - 1]) {
          const i = (y * g.w + x) * 4,
            key = `${d[i] >> 3},${d[i + 1] >> 3},${d[i + 2] >> 3}`,
            e = votes.get(key) ?? [0, 0, 0, 0];
          votes.set(key, [e[0] + 1, e[1] + d[i], e[2] + d[i + 1], e[3] + d[i + 2]]);
        }
      const e = [...votes.values()].sort((a, b) => b[0] - a[0])[0];
      base = [e[1] / e[0], e[2] / e[0], e[3] / e[0]];
    }
    const off = new Float32Array(n);
    for (let i = 0; i < n; i++)
      off[i] = Math.abs(d[i * 4] - base[0]) + Math.abs(d[i * 4 + 1] - base[1]) + Math.abs(d[i * 4 + 2] - base[2]);
    const seen = new Uint8Array(n),
      q = new Int32Array(n),
      out = [],
      reach = 3;
    for (let s = 0; s < n; s++) {
      if (seen[s] || off[s] < near) continue;
      let a = 0,
        b = 0,
        m = 0,
        sx = 0,
        sy = 0,
        sw = 0,
        r = 0,
        gg = 0,
        bl = 0,
        x0 = 1e9,
        y0 = 1e9,
        x1 = -1,
        y1 = -1;
      seen[s] = 1;
      q[b++] = s;
      while (a < b) {
        const p = q[a++],
          x = p % g.w,
          y = (p / g.w) | 0,
          z = off[p];
        m++;
        sw += z;
        sx += x * z;
        sy += y * z;
        r += d[p * 4];
        gg += d[p * 4 + 1];
        bl += d[p * 4 + 2];
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        for (let dy = -reach; dy <= reach; dy++)
          for (let dx = -reach; dx <= reach; dx++) {
            const X = x + dx,
              Y = y + dy;
            if (X < 0 || Y < 0 || X >= g.w || Y >= g.h) continue;
            const j = Y * g.w + X;
            if (!seen[j] && off[j] >= near) {
              seen[j] = 1;
              q[b++] = j;
            }
          }
      }
      const X = t => +(box[0] + (t / g.w) * box[2]).toFixed(5),
        Y = t => +(box[1] + (t / g.h) * box[3]).toFixed(5);
      if (m >= min)
        out.push({
          x: X(sx / sw + 0.5),
          y: Y(sy / sw + 0.5),
          box: [X(x0), Y(y0), X(x1 + 1), Y(y1 + 1)],
          size: m,
          colour: hexOf(r / m, gg / m, bl / m),
        });
    }
    return out.sort((a, b) => b.size - a.size);
  };
  /* What each pixel of a picture has more or less than the ground, which is the commonest colour along its upper and lower edge. */
  const inked = (g, base) => {
    const { d } = g;
    if (!base) {
      const votes = new Map();
      for (let x = 0; x < g.w; x++)
        for (const y of [0, g.h - 1]) {
          const i = (y * g.w + x) * 4,
            key = `${d[i] >> 3},${d[i + 1] >> 3},${d[i + 2] >> 3}`,
            e = votes.get(key) ?? [0, 0, 0, 0];
          votes.set(key, [e[0] + 1, e[1] + d[i], e[2] + d[i + 1], e[3] + d[i + 2]]);
        }
      const e = [...votes.values()].sort((a, b) => b[0] - a[0])[0];
      base = [e[1] / e[0], e[2] / e[0], e[3] / e[0]];
    }
    return {
      base,
      off: Float32Array.from({ length: g.w * g.h }, (_, i) => {
        const q = Math.abs(d[i * 4] - base[0]) + Math.abs(d[i * 4 + 1] - base[1]) + Math.abs(d[i * 4 + 2] - base[2]);
        return q < 14 ? 0 : q;
      }),
    };
  };
  const runs = (n, full) => {
    const out = [];
    for (let i = 0; i < n; i++)
      if (full(i)) {
        const a = i;
        while (i < n && full(i)) i++;
        out.push([a, i]);
      }
    return out;
  };
  const middle = l => {
    const s = [...l].sort((a, b) => a - b),
      n = s.length;
    return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : 0;
  };
  /* The way of one word, from rest back to its first frame. Its picture at rest is looked for near the place where it was last, first in thirds of a pixel count, then exactly; the score does not mind how bright it is, so a word that fades in is found too. */
  const track = (inks, X, Y, q) => {
    const small = (o, n) => {
      const w = Math.floor(X / n),
        h = Math.floor(Y / n),
        z = new Float32Array(w * h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          let t = 0;
          for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) t += o[(y * n + j) * X + x * n + i];
          z[y * w + x] = t / (n * n);
        }
      return { o: z, w, h, n };
    };
    const n = Math.max(1, Math.round(q.tall / 9)),
      last = inks.length - 1,
      coarse = inks.map(o => small(o, n)),
      full = inks.map(o => ({ o, w: X, h: Y, n: 1 })),
      W0 = q.z - q.l,
      H0 = q.low - q.top,
      cx0 = (q.l + q.z) / 2,
      cy0 = (q.top + q.low) / 2;
    const picks = count => {
      const pts = [],
        step = Math.max(1, Math.sqrt((W0 * H0) / count));
      for (let y = step / 2; y < H0; y += step)
        for (let x = step / 2; x < W0; x += step) pts.push([x - W0 / 2, y - H0 / 2]);
      return pts;
    };
    const value = (g, x, y) => {
      const u = x / g.n - 0.5,
        v = y / g.n - 0.5,
        i = Math.floor(u),
        j = Math.floor(v),
        a = u - i,
        b = v - j,
        at = (m, l) => (m < 0 || l < 0 || m >= g.w || l >= g.h ? 0 : g.o[l * g.w + m]);
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    };
    const model = (pts, g) => {
      const t = pts.map(([x, y]) => value(g, cx0 + x, cy0 + y)),
        m = t.reduce((s, e) => s + e, 0) / t.length;
      return { pts, t: t.map(e => e - m), m, power: Math.sqrt(t.reduce((s, e) => s + (e - m) ** 2, 0)) };
    };
    const score = (g, M, x, y, z) => {
      let m = 0,
        xy = 0,
        yy = 0;
      for (let i = 0; i < M.pts.length; i++) {
        const e = value(g, x + M.pts[i][0] * z, y + M.pts[i][1] * z);
        m += e;
        xy += e * M.t[i];
        yy += e * e;
      }
      m /= M.pts.length;
      const p = Math.sqrt(Math.max(0, yy - M.pts.length * m * m));
      return { s: p > 1e-6 ? xy / (p * M.power) : 0, gain: xy / M.power ** 2 };
    };
    const rough = model(picks(170), coarse[last]),
      fine = model(picks(700), full[last]),
      out = [{ x: cx0, y: cy0, z: 1, s: 1, gain: 1 }];
    let vx = 0,
      vy = 0;
    for (let k = last - 1; k >= 0; k--) {
      const p = out[0];
      let best = { s: -1 };
      const tryAt = (g, M, x, y, z) => {
          const e = score(g, M, x, y, z);
          if (e.s > best.s) best = { x, y, z, ...e };
        },
        far = 1.6 * q.tall,
        near = [p.x + vx, p.y + vy];
      for (const z of [0.86, 0.93, 1, 1.08, 1.17])
        for (let y = -far; y <= far; y += n)
          for (let x = -far; x <= far; x += n) tryAt(coarse[k], rough, near[0] + x, near[1] + y, p.z * z);
      best.s = -1;
      const c = { ...best };
      for (let step = n, dz = 0.04, i = 0; i < 7; i++, step /= 2, dz /= 1.8) {
        const b = i ? { ...best } : c;
        for (const z of [b.z * (1 - dz), b.z, b.z * (1 + dz)])
          for (const y of [-step, 0, step]) for (const x of [-step, 0, step]) tryAt(full[k], fine, b.x + x, b.y + y, z);
      }
      if (best.s < 0.8 || best.gain < 0.08 || Math.hypot(best.x - near[0], best.y - near[1]) > 0.9 * q.tall) break;
      vx = best.x - p.x;
      vy = best.y - p.y;
      out.unshift(best);
    }
    return { starts: last + 1 - out.length, path: out, tall: q.tall, wide: W0 };
  };
  /* When a word has arrived, and how it came. Seen from a word that stood there before, the way of the whole line falls out, and what is left has to stay under a tenth for three frames. The first word has no such neighbour: it has arrived when it is slower than a seventh of its fastest. */
  const arrive = (q, ways) => {
    const p = q.path,
      n = p.length - 1,
      own = i => ({
        i,
        side: (p[0].x - p[i].x) / (q.tall * p[i].z),
        rises: (p[0].y - p[i].y) / (q.tall * p[i].z),
        size: p[0].z / p[i].z,
      }),
      by = ways.filter(o => o.starts < q.starts).sort((a, b) => a.starts - b.starts)[0];
    if (n < 1 || q.starts === 0) return own(0);
    if (by) {
      const at = i => {
          const o = by.path[i + q.starts - by.starts],
            e = p[i];
          return [
            (e.x - o.x) / o.z,
            (e.y - o.y) / o.z,
            (e.z / o.z) * q.wide * 0.5,
            Math.min(1, e.gain / o.gain) * q.tall * 0.3,
          ];
        },
        rest = at(n),
        off = p.map((_, i) => Math.hypot(...at(i).map((v, j) => v - rest[j]))),
        most = Math.max(...off),
        calm = i => i > n || off[i] <= Math.max(0.1 * most, 0.04 * q.tall),
        z = off.findIndex((_, i) => calm(i) && calm(i + 1) && calm(i + 2)),
        a = at(0),
        b = at(z);
      return { i: z, side: (a[0] - b[0]) / q.tall, rises: (a[1] - b[1]) / q.tall, size: a[2] / b[2] };
    }
    const go = p.map((e, i) =>
        i ?
          Math.hypot(e.x - p[i - 1].x, e.y - p[i - 1].y, (e.z - p[i - 1].z) * q.wide * 0.5)
          + Math.abs(Math.min(1, e.gain) - Math.min(1, p[i - 1].gain)) * q.tall * 0.3
        : 0,
      ),
      early = go.slice(0, 1 + Math.round(0.8 * fps)),
      top = Math.max(...early),
      at = early.indexOf(top),
      z = top > 0.02 * q.tall ? go.findIndex((e, i) => i > at && e < top / 7) : 0;
    return own(z < 0 ? n : z);
  };
  /* The letters are found where the line is at rest. In every frame before, the strip above and below each of them is read: how much is there, how high it stands, how tall and how sharp it is. */
  const reveal = async (k0, k1, { box = [0, 0, 1, 1], w = 960 } = {}) => {
    const inks = [];
    const rest = await read(k1, box, w),
      { base, off } = inked(rest),
      { w: X, h: Y } = rest,
      rows = runs(Y, y => {
        let n = 0;
        for (let x = 0; x < X; x++) if (off[y * X + x] > 60) n++;
        return n > 0;
      }).filter(([a, b]) => b - a > 3);
    if (!rows.length) throw new Error("no text stands in this box at the resting frame");
    const letters = rows.flatMap(([a, b], r) => {
      const top = r ? (rows[r - 1][1] + a) >> 1 : 0,
        low = rows[r + 1] ? (b + rows[r + 1][0]) >> 1 : Y;
      let last,
        word = -1;
      return runs(X, x => {
        for (let y = a; y < b; y++) if (off[y * X + x] > 60) return true;
        return false;
      }).map(([l, z]) => {
        if (last === undefined || l - last > 0.22 * (b - a)) word++;
        last = z;
        return { l, right: z, top, low, up: a, tall: b - a, word: `${r}.${word}`, row: r };
      });
    });
    const look = (g, o, q) => {
      let ink = 0,
        cy = 0,
        edge = 0,
        best = 0,
        c = [0, 0, 0];
      const line = new Float32Array(q.low - q.top);
      for (let y = q.top; y < q.low; y++)
        for (let x = q.l; x < q.right; x++) {
          const i = y * X + x,
            v = o[i];
          ink += v;
          cy += v * y;
          line[y - q.top] += v;
          if (y + 1 < q.low) edge += Math.abs(v - o[i + X]);
          if (x + 1 < q.right) edge += Math.abs(v - o[i + 1]);
          if (v > best) {
            best = v;
            c = [g.d[i * 4], g.d[i * 4 + 1], g.d[i * 4 + 2]];
          }
        }
      const most = Math.max(...line, 1),
        in_ = [...line.keys()].filter(y => line[y] > 0.08 * most);
      return {
        ink,
        cy: ink ? cy / ink : 0,
        sharp: ink ? edge / ink : 0,
        high: in_.length ? in_.at(-1) - in_[0] + 1 : 0,
        c,
      };
    };
    const step = k0 < k1 ? 1 : -1,
      ks = Array.from({ length: Math.abs(k1 - k0) + 1 }, (_, i) => k0 + i * step),
      seen = letters.map(() => []);
    for (const k of ks) {
      const g = k === k1 ? rest : await read(k, box, w),
        o = inked(g, base).off;
      inks.push(o);
      letters.forEach((q, i) => seen[i].push(look(g, o, q)));
    }
    const each = letters.map((q, i) => {
      const f = seen[i],
        e = f.at(-1),
        there = s => s.ink > 0.08 * e.ink,
        calm = s =>
          Math.abs(s.ink / e.ink - 1) < 0.07 && Math.abs(s.cy - e.cy) < 0.03 * q.tall && s.sharp > 0.9 * e.sharp;
      let z = f.length - 1;
      while (z > 0 && calm(f[z - 1])) z--;
      let a = z;
      while (a > 0 && there(f[a - 1])) a--;
      const s = f[a],
        m = f[Math.round((a + z) / 2)];
      return {
        ...q,
        a,
        z,
        rises: (s.cy - e.cy) / q.tall,
        size: s.high / e.high,
        sharp: s.sharp / e.sharp,
        ink: s.ink / e.ink,
        way: m.c,
        end: e.c,
      };
    });
    const words = [...Map.groupBy(each, q => q.word).values()],
      spread = l => Math.max(...l.map(q => q.a)) - Math.min(...l.map(q => q.a)),
      unit =
        spread(each) <= 1 ? "line"
        : words.length > 1 && words.every(q => spread(q) <= 1) ? "word"
        : "letter",
      units =
        unit === "letter" ? each.map(q => [q])
        : unit === "word" ? words
        : [each];
    const at = units.map(q => ({ x: (q[0].l + q.at(-1).right) / 2 + q[0].row * X, a: Math.min(...q.map(e => e.a)) })),
      times = at.map(q => q.a).sort((a, b) => a - b),
      mid = (at[0].x + at.at(-1).x) / 2;
    /* A line that travels leaves the places where its letters end. Then its words are followed instead. A word of which only some letters are there is found in the wrong place, so only whole ones count, and none as narrow as an I, which looks like many others. */
    const found = words.map(q =>
        track(inks, X, Y, { l: q[0].l, z: q.at(-1).right, top: q[0].up, low: q[0].up + q[0].tall, tall: q[0].tall }),
      ),
      ways = found.map(q => {
        const was = q.starts === 0,
          { i, ...way } = arrive(q, found),
          s = q.path[0],
          e = q.path[i],
          w = q.path.at(-1);
        return {
          ...q,
          was,
          ...way,
          lands: q.starts + i,
          there: Math.min(1.2, s.gain / e.gain),
          room: (w.x - e.x) / q.tall,
          from: e.z / w.z,
        };
      });
    const goes = ways.some(
      q =>
        q.path.length > 2
        && q.wide > 1.2 * q.tall
        && (q.path.some(e => e.s > 0.85 && e.gain > 0.7 && Math.abs(e.x - q.path.at(-1).x) > 0.35 * q.tall)
          || (q.was && Math.abs(q.from - 1) > 0.05)),
    );
    const agree = f => {
        const xs = at.map(f),
          ys = at.map(q => q.a),
          n = xs.length,
          mx = xs.reduce((s, q) => s + q, 0) / n,
          my = ys.reduce((s, q) => s + q, 0) / n;
        let xy = 0,
          xx = 0,
          yy = 0;
        xs.forEach((x, i) => {
          xy += (x - mx) * (ys[i] - my);
          xx += (x - mx) ** 2;
          yy += (ys[i] - my) ** 2;
        });
        return xx && yy ? xy / Math.sqrt(xx * yy) : 0;
      },
      along = agree(q => q.x),
      out = agree(q => Math.abs(q.x - mid)),
      order =
        units.length < 2 ? "at once"
        : Math.max(Math.abs(along), Math.abs(out)) < 0.8 ? "scattered"
        : Math.abs(along) >= Math.abs(out) ?
          along > 0 ?
            "first to last"
          : "last to first"
        : out > 0 ? "from the middle"
        : "to the middle";
    if (goes) {
      const come = ways.filter(q => !q.was),
        T = (come.length ? come : ways).map(q => q.starts).sort((a, b) => a - b),
        n3 = q => +q.toFixed(3),
        m = f => n3(middle((come.length ? come : ways).map(f))),
        first = ways.map(q => q.starts),
        up = first.every((q, i) => !i || q >= first[i - 1]),
        down = first.every((q, i) => !i || q <= first[i - 1]);
      return {
        unit: "word",
        units: ways.length,
        order:
          T[0] === T.at(-1) && ways.length === come.length ? "at once"
          : up ? "first to last"
          : down ? "last to first"
          : "scattered",
        "apart s": T.length > 1 ? n3((T.at(-1) - T[0]) / (T.length - 1) / fps) : 0,
        "each takes s": m(q => (q.lands - q.starts) / fps),
        "from the side, in line heights": m(q => q.side),
        "rises, in line heights": m(q => q.rises),
        "size at start": m(q => q.size),
        "there at start": m(q => q.there),
        "the line goes sideways, in line heights": n3(
          ways.reduce((a, q) => (Math.abs(q.room) > Math.abs(a) ? q.room : a), 0),
        ),
        "the line starts at size": n3(ways.reduce((a, q) => (q.path.length > a.path.length ? q : a)).from),
        "there from the first frame": ways.filter(q => q.was).length,
        words: ways.map(q => ({
          starts: ks[q.starts],
          lands: ks[q.lands],
          side: n3(q.side),
          rises: n3(q.rises),
          size: n3(q.size),
        })),
      };
    }
    const two = q => +q.toFixed(3),
      sec = q => two(q / fps),
      pick = f => two(middle(each.map(f)));
    return {
      unit,
      units: units.length,
      order,
      "apart s": units.length > 1 ? sec((times.at(-1) - times[0]) / (times.length - 1)) : 0,
      "each takes s": sec(middle(each.map(q => q.z - q.a))),
      "whole s": sec(Math.max(...each.map(q => q.z)) - times[0]),
      ...(unit !== "letter" && { "from the side, in line heights": 0 }),
      "rises, in line heights": pick(q => q.rises),
      "size at start": pick(q => q.size),
      "sharp at start": pick(q => Math.min(1, q.sharp)),
      "there at start": pick(q => q.ink),
      colours: {
        "on the way": hexOf(...middleOf(each.map(q => q.way))),
        "at rest": hexOf(...middleOf(each.map(q => q.end))),
      },
      starts: at.map(q => ks[q.a]),
    };
  };
  const middleOf = l => [0, 1, 2].map(i => middle(l.map(q => q[i])));
  /* Each part of the frame is asked in every frame whether it is still the old scene, already the new one, a mix of the two, or neither. */
  const join = async (k0, k1) => {
    const w = 192,
      nx = 12,
      ny = 7,
      A = await read(k0, undefined, w),
      Z = await read(k1, undefined, w),
      cw = A.w / nx,
      ch = A.h / ny,
      cells = [];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        cells.push({ i, j, x: (i + 0.5) / nx, y: (j + 0.5) / ny, t: null, mix: [], left: [] });
    const ask = (g, c) => {
      let ab = 0,
        dot = 0,
        n = 0;
      const list = [];
      for (let y = Math.floor(c.j * ch); y < Math.floor((c.j + 1) * ch); y++)
        for (let x = Math.floor(c.i * cw); x < Math.floor((c.i + 1) * cw); x++) {
          n++;
          for (let q = 0; q < 3; q++) {
            const p = (y * g.w + x) * 4 + q,
              u = Z.d[p] - A.d[p],
              v = g.d[p] - A.d[p];
            ab += u * u;
            dot += u * v;
            list.push([u, v]);
          }
        }
      const a = ab ? dot / ab : 0,
        m = Math.min(1, Math.max(0, a));
      let r = 0;
      for (const [u, v] of list) r += (v - m * u) ** 2;
      return { differ: Math.sqrt(ab / (3 * n)), a, left: Math.sqrt(r / (3 * n)) };
    };
    const live = cells.filter(c => {
        c.differ = ask(Z, c).differ;
        return c.differ > 10;
      }),
      frames = [];
    if (live.length < 4) return { kind: "both sides look the same here; follow the thing that moves" };
    for (let k = k0; k <= k1; k++) {
      const g = k === k1 ? Z : await read(k, undefined, w);
      let away = 0;
      for (const c of live) {
        const s = ask(g, c),
          other = s.left > 0.45 * c.differ && s.left > 14;
        c.mix.push(s.a);
        c.left.push(other);
        if (c.t === null && !other && s.a > 0.5) c.t = k;
        if (other) away++;
      }
      frames.push({ k, away: away / live.length });
    }
    for (const c of live) {
      c.t ??= k1;
      c.soft = c.mix.filter((a, i) => !c.left[i] && a > 0.12 && a < 0.88).length;
    }
    /* What moves inside the new scene makes some parts settle late, so when no line fits, it is drawn again without the quarter that lies farthest from it. */
    const T = live.map(c => c.t),
      ranked = [...T].sort((a, b) => a - b),
      first = ranked[Math.floor(0.1 * T.length)],
      last = ranked[Math.ceil(0.9 * T.length) - 1],
      through = l => {
        const n = l.length,
          mx = l.reduce((s, q) => s + q[0], 0) / n,
          my = l.reduce((s, q) => s + q[1], 0) / n;
        let xy = 0,
          xx = 0,
          yy = 0;
        for (const [x, t] of l) {
          xy += (x - mx) * (t - my);
          xx += (x - mx) ** 2;
          yy += (t - my) ** 2;
        }
        const slope = xx ? xy / xx : 0;
        return { slope, base: my - slope * mx, fits: xx && yy ? xy ** 2 / (xx * yy) : 0 };
      };
    const line = (f, trims) => {
      let l = live.map(c => [f(c), c.t]);
      for (let i = 0; i < trims; i++) {
        const { slope, base } = through(l),
          off = q => Math.abs(q[1] - base - slope * q[0]);
        l = live
          .map(c => [f(c), c.t])
          .sort((a, b) => off(a) - off(b))
          .slice(0, Math.ceil(0.75 * live.length));
      }
      return through(l);
    };
    let flat = { fits: 0 },
      round = { fits: 0 };
    for (const trims of [0, 2]) {
      if (Math.max(flat.fits, round.fits) > 0.6) break;
      for (let d = 0; d < 180; d += 5) {
        const r = (d * Math.PI) / 180,
          q = line(c => c.x * A.w * Math.cos(r) + c.y * A.h * Math.sin(r), trims);
        if (q.fits > flat.fits)
          flat = {
            ...q,
            deg:
              q.slope > 0 ? d
              : d ? d - 180
              : 180,
          };
      }
      for (let i = 0; i <= 12; i++)
        for (let j = 0; j <= 8; j++) {
          const q = line(c => Math.hypot((c.x - i / 12) * A.w, (c.y - j / 8) * A.h), trims);
          if (q.fits > round.fits) round = { ...q, at: [+(i / 12).toFixed(2), +(j / 8).toFixed(2)] };
        }
    }
    const soft = middle(live.map(c => c.soft)),
      most = frames.reduce((a, b) => (b.away > a.away ? b : a)),
      sec = n => +(n / fps).toFixed(3),
      begins =
        frames.find((f, i) => f.away > 0.05 || live.filter(c => c.mix[i] > 0.12).length > 0.05 * live.length)?.k
        ?? first,
      ends =
        frames.findLast((f, i) => f.away > 0.05 || live.filter(c => c.mix[i] < 0.88).length > 0.05 * live.length)?.k
        ?? last;
    /* The colour that hides the change is the commonest one among the pixels that belong to neither side. */
    const hides = async k => {
      const g = await read(k, undefined, w),
        votes = new Map();
      for (let i = 0; i < g.d.length; i += 4) {
        let far = 0;
        for (let q = 0; q < 3; q++) {
          const v = g.d[i + q],
            a = A.d[i + q],
            z = Z.d[i + q];
          far += Math.max(0, Math.min(a, z) - v, v - Math.max(a, z));
        }
        if (far < 30) continue;
        const key = [0, 1, 2].map(q => g.d[i + q] >> 4).join(),
          e = votes.get(key) ?? [0, 0, 0, 0];
        votes.set(key, [e[0] + 1, e[1] + g.d[i], e[2] + g.d[i + 1], e[3] + g.d[i + 2]]);
      }
      const e = [...votes.values()].sort((a, b) => b[0] - a[0])[0];
      return e ? hexOf(e[1] / e[0], e[2] / e[0], e[3] / e[0]) : "many";
    };
    const kind =
      last - first <= 1 && soft < 2 && most.away < 0.2 ? "cut"
      : last - first <= 2 && most.away >= 0.3 ? "all at once, behind a picture that is neither scene"
      : soft >= 3 && last - first <= soft / 2 && most.away < 0.3 ? "fade"
      : Math.max(flat.fits, round.fits) < 0.6 ? "mixed: look at every frame"
      : flat.fits >= round.fits - 0.06 ? "sweep"
      : round.slope > 0 ? "opens from a point"
      : "closes on a point";
    return {
      kind,
      "takes s": kind === "cut" ? 0 : sec(ends - begins + 1),
      from: begins,
      to: ends,
      ...(kind === "sweep" && { "direction, degrees": flat.deg }),
      ...(/point/.test(kind) && { point: round.at }),
      "one part changes in s": sec(soft),
      "neither scene, at most": +most.away.toFixed(2),
      ...(most.away > 0.1 && { "its colour": await hides(most.k), "at its most": most.k }),
      "same on both sides": +(1 - live.length / cells.length).toFixed(2),
      changes: Array.from({ length: ny }, (_, j) =>
        Array.from({ length: nx }, (_, i) => {
          const c = cells[j * nx + i];
          return c.differ > 10 ? c.t : ".";
        }).join(" "),
      ),
    };
  };
  /* follow gives pixels and a width, camera shares and a zoom. The way along all of them together is the movement; where it goes past its end and comes back counts as past. */
  const sum = path => {
    const L = path.filter(q => q.length > 3),
      cam = L[0].length === 5,
      P = L.map(q => (cam ? [q[1], q[2], q[3]] : [q[1] / W, q[2] / H, q[3] / L.at(-1)[3]])),
      a = P[0],
      z = P.at(-1),
      go = [z[0] - a[0], ((z[1] - a[1]) * H) / W, Math.log(z[2] / a[2])],
      n = go.reduce((s, q) => s + q * q, 0);
    if (n < 1e-8) return { "moves s": 0 };
    const p = P.map(
        q => ((q[0] - a[0]) * go[0] + (((q[1] - a[1]) * H) / W) * go[1] + Math.log(q[2] / a[2]) * go[2]) / n,
      ),
      cross = v => {
        const i = p.findIndex(q => q >= v);
        return i < 1 ? 0 : i - 1 + (v - p[i - 1]) / (p[i] - p[i - 1]);
      },
      from = cross(0.02),
      to = cross(0.98),
      long = Math.max(1e-6, to - from);
    let f = 1;
    for (let i = 1; i < p.length; i++) if (p[i] - p[i - 1] > p[f] - p[f - 1]) f = i;
    const r = q => +q.toFixed(3);
    return {
      "moves s": r(long / fps),
      x: r(z[0] - a[0]),
      y: r(z[1] - a[1]),
      "size from": r(a[2] / z[2]),
      "fastest at": r(Math.min(1, Math.max(0, (f - 0.5 - from) / long))),
      "half way at": r((cross(0.5) - from) / long),
      "past its end": r(Math.max(...p) - 1),
    };
  };
  const follow = async (k0, k1, start, o = {}) => {
    let [x, y] = start,
      vx = 0,
      vy = 0,
      size;
    const out = [];
    for (let k = k0; k <= k1; k++) {
      const all = await things(k, o),
        far = e =>
          Math.hypot((e.x - x - vx) * W, (e.y - y - vy) * H) + (size ? 60 * Math.abs(Math.log(e.size / size)) : 0),
        e = all.sort((p, q) => far(p) - far(q))[0];
      if (!e) {
        out.push([k]);
        continue;
      }
      if (out.length) {
        vx = e.x - x;
        vy = e.y - y;
      }
      x = e.x;
      y = e.y;
      size = e.size;
      out.push([
        k,
        +(e.x * W).toFixed(2),
        +(e.y * H).toFixed(2),
        +((e.box[2] - e.box[0]) * W).toFixed(1),
        +((e.box[3] - e.box[1]) * H).toFixed(1),
        e.colour,
      ]);
    }
    return out;
  };
  const bezier = (x1, y1, x2, y2) => {
    const c = (a, b, s) => ((1 - 3 * b + 3 * a) * s + (3 * b - 6 * a)) * s * s + 3 * a * s;
    return t => {
      const x = Math.min(1, Math.max(0, t));
      let lo = 0,
        hi = 1,
        s = x;
      for (let i = 0; i < 24; i++) {
        if (c(x1, x2, s) < x) lo = s;
        else hi = s;
        s = (lo + hi) / 2;
      }
      return c(y1, y2, s);
    };
  };
  const NAMED = {
    settle: [0.05, 0.95, 0.25, 0.985],
    leave: [0.75, 0.015, 0.95, 0.05],
    surge: [1, 0.28, 0.23, 0.92],
    snap: [1, 0, 0, 1],
    "even speed": [1 / 3, 1 / 3, 2 / 3, 2 / 3],
    inOutS: [0.65, 0, 0.35, 1],
    inOut: [0.86, 0, 0.07, 1],
    outC: [0.22, 0.61, 0.36, 1],
    outQ: [0.16, 1, 0.3, 1],
    inC: [0.55, 0.055, 0.68, 0.19],
  };
  /* Tries every start and length for each known curve, then lets a bezier find its own shape from the best of them. Where it starts and how far it goes follow by least squares. */
  const fit = list => {
    const L = list.filter(q => q.length > 1 && Number.isFinite(q[1])),
      n = L.length,
      my = L.reduce((s, q) => s + q[1], 0) / n;
    const error = (p, from, frames) => {
      const e = bezier(Math.min(1, Math.max(0, p[0])), p[1], Math.min(1, Math.max(0, p[2])), p[3]),
        u = L.map(q => e((q[0] - from) / frames)),
        mu = u.reduce((s, q) => s + q, 0) / n;
      let a = 0,
        b = 0;
      u.forEach((q, i) => {
        a += (q - mu) * (L[i][1] - my);
        b += (q - mu) ** 2;
      });
      if (b < 1e-9) return { err: 1e9 };
      const go = a / b,
        start = my - go * mu;
      return { err: Math.sqrt(u.reduce((s, q, i) => s + (start + go * q - L[i][1]) ** 2, 0) / n), go, start };
    };
    const first = L[0][0],
      span = L[n - 1][0] - first,
      tries = [];
    for (const [name, p] of Object.entries(NAMED)) {
      let best = { err: 1e9 };
      for (let f = -0.5; f <= 0.6; f += 0.05)
        for (let s = 0.3; s <= 1.6; s += 0.05) {
          const from = first + f * span,
            frames = s * span,
            e = error(p, from, frames);
          if (e.err < best.err) best = { ...e, from, frames };
        }
      for (let step = span * 0.025; step > 0.05; step /= 2)
        for (const [df, ds] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
          [1, -1],
          [-1, 1],
        ]) {
          const from = best.from + df * step,
            frames = Math.max(1, best.frames + ds * step),
            e = error(p, from, frames);
          if (e.err < best.err) best = { ...e, from, frames };
        }
      tries.push({ name, p, ...best });
    }
    tries.sort((a, b) => a.err - b.err);
    /* A search that starts from one curve can stick in a dip, so each known curve gets to be the start. */
    const own = tries
      .map(from1 => {
        let own = { ...from1, p: [...from1.p] };
        for (let step = 0.16; step > 0.003; step /= 2)
          for (let again = true, lap = 0; again && lap < 60; lap++) {
            again = false;
            for (let i = 0; i < 6; i++)
              for (const s of [step, -step]) {
                const p = [...own.p];
                let { from, frames } = own;
                if (i < 4) p[i] += s;
                else if (i === 4) {
                  from += s * span * 0.25;
                  frames -= s * span * 0.25;
                } else frames += s * span * 0.25;
                if (frames < 1 || p[0] < 0 || p[0] > 1 || p[2] < 0 || p[2] > 1) continue;
                const e = error(p, from, frames);
                if (e.err < own.err * 0.9998) {
                  own = { ...e, p, from, frames };
                  again = true;
                }
              }
          }
        return own;
      })
      .sort((a, b) => a.err - b.err)[0];
    const say = q => ({
      from: +q.start.toFixed(2),
      by: +q.go.toFixed(2),
      "first frame": +q.from.toFixed(1),
      frames: +q.frames.toFixed(1),
      seconds: +(q.frames / fps).toFixed(3),
      error: +q.err.toFixed(2),
    });
    return {
      known: { curve: tries[0].name, ...say(tries[0]) },
      own: { curve: `bezier(${own.p.map(q => +q.toFixed(3)).join(", ")})`, ...say(own) },
    };
  };
  /* Finds where each block of a frame came from in an earlier one, then the one shift and zoom that most blocks agree on. The earlier frame stays the same while the picture is still near it, so small errors do not add up. */
  const camera = async (k0, k1) => {
    const w = 240,
      B = 12,
      R = 22,
      grey = async k => {
        const g = await read(k, undefined, w),
          o = new Float32Array(g.w * g.h);
        for (let i = 0; i < o.length; i++) o[i] = 0.3 * g.d[i * 4] + 0.59 * g.d[i * 4 + 1] + 0.11 * g.d[i * 4 + 2];
        return { o, w: g.w, h: g.h };
      };
    let a = await grey(k0),
      last = a,
      from = [0, 0, 1],
      now = from;
    const out = [[k0, 0, 0, 1, 1]],
      f = W / w;
    const against = (a, b) => {
      const list = [];
      for (let y = 0; y + B <= b.h; y += B)
        for (let x = 0; x + B <= b.w; x += B) {
          let m = 0,
            q = 0;
          for (let j = 0; j < B; j++)
            for (let i = 0; i < B; i++) {
              const v = b.o[(y + j) * b.w + x + i];
              m += v;
              q += v * v;
            }
          const rough = q / (B * B) - (m / (B * B)) ** 2;
          if (rough < 30) continue;
          const miss = (dx, dy, top = 1e9) => {
            const X0 = x + dx,
              Y0 = y + dy;
            if (X0 < 0 || Y0 < 0 || X0 + B > a.w || Y0 + B > a.h) return 1e9;
            let s = 0;
            for (let j = 0; j < B; j++) {
              for (let i = 0; i < B; i++) s += Math.abs(b.o[(y + j) * b.w + x + i] - a.o[(Y0 + j) * a.w + X0 + i]);
              if (s >= top) return s;
            }
            return s;
          };
          let best = miss(0, 0),
            mx = 0,
            my = 0;
          for (let dy = -R; dy <= R; dy++)
            for (let dx = -R; dx <= R; dx++) {
              const s = miss(dx, dy, best);
              if (s < best) {
                best = s;
                mx = dx;
                my = dy;
              }
            }
          if (best > B * B * 14) {
            list.push(null);
            continue;
          }
          const part = (l, r) => {
              const d = Math.max(l, r) - best;
              return d > 0 && l < 1e9 && r < 1e9 ? (l - r) / (2 * d) : 0;
            },
            cx = x + B / 2 - b.w / 2,
            cy = y + B / 2 - b.h / 2;
          /* an edge that runs along one direction only says nothing about the other */
          const side = [miss(mx - 1, my), miss(mx + 1, my), miss(mx, my - 1), miss(mx, my + 1)],
            flat = Math.min(...side) - best < B * B * 0.25;
          if (flat) continue;
          list.push([cx, cy, -(mx + part(side[0], side[1])), -(my + part(side[2], side[3]))]);
        }
      /* p is where a block is now, d how far it came: d = shift + (1 - 1 / zoom) * (p - 0). Pairs of blocks propose, all blocks vote. */
      const L = list.filter(Boolean);
      let top = { n: 0, z: 0, x: 0, y: 0 };
      const vote = (z, x, y, near) => L.filter(q => Math.hypot(q[2] - x - z * q[0], q[3] - y - z * q[1]) < near);
      for (let i = 0; i < 160 && L.length > 1; i++) {
        const p = L[(i * 7919) % L.length],
          q = L[(i * 104729 + 1) % L.length],
          ex = p[0] - q[0],
          ey = p[1] - q[1],
          e = ex * ex + ey * ey;
        if (e < 900) continue;
        const z = ((p[2] - q[2]) * ex + (p[3] - q[3]) * ey) / e,
          x = p[2] - z * p[0],
          y = p[3] - z * p[1],
          n = vote(z, x, y, 0.8).length;
        if (n > top.n) top = { n, z, x, y };
      }
      if (top.n > 1)
        for (let i = 0; i < 3; i++) {
          const V = vote(top.z, top.x, top.y, 0.8),
            n = V.length;
          if (n < 2) break;
          const m = [0, 1, 2, 3].map(j => V.reduce((s, q) => s + q[j], 0) / n);
          let c = 0,
            e = 0;
          for (const q of V) {
            c += (q[2] - m[2]) * (q[0] - m[0]) + (q[3] - m[3]) * (q[1] - m[1]);
            e += (q[0] - m[0]) ** 2 + (q[1] - m[1]) ** 2;
          }
          const z = e ? c / e : 0;
          top = { n, z, x: m[2] - z * m[0], y: m[3] - z * m[1] };
        }
      const zoom = 1 / (1 - top.z);
      return { x: top.x * zoom, y: top.y * zoom, zoom, sure: top.n / Math.max(1, list.length) };
    };
    for (let k = k0 + 1; k <= k1; k++) {
      const b = await grey(k);
      let m = against(a, b);
      if (a !== last && m.sure < 0.7) {
        const n = against(last, b);
        if (n.sure > m.sure) {
          m = n;
          a = last;
          from = now;
        }
      }
      now = [from[0] * m.zoom + m.x * f, from[1] * m.zoom + m.y * f, from[2] * m.zoom];
      out.push([k, +(now[0] / W).toFixed(4), +(now[1] / H).toFixed(4), +now[2].toFixed(4), +m.sure.toFixed(2)]);
      last = b;
      if (Math.hypot(m.x, m.y) > 10 || Math.abs(m.zoom - 1) > 0.08) {
        a = b;
        from = now;
      }
    }
    return out;
  };
  let bus;
  const listen = async (from = 0, to) => {
    clear();
    if (!bus) {
      const x = new AudioContext(),
        s = x.createMediaElementSource(v),
        m = x.createChannelMerger(4),
        n = x.createGain();
      s.connect(n);
      [
        ["lowpass", 140],
        ["bandpass", 1400],
        ["highpass", 6000],
      ].forEach(([type, f], i) => {
        const b = x.createBiquadFilter();
        b.type = type;
        b.frequency.value = f;
        n.connect(b);
        b.connect(m, 0, i);
      });
      n.connect(m, 0, 3);
      const p = x.createScriptProcessor(512, 4, 1),
        mute = x.createGain();
      mute.gain.value = 0;
      m.connect(p);
      p.connect(mute);
      mute.connect(x.destination);
      bus = { x, log: [], p };
      p.onaudioprocess = e => {
        if (!v.paused && bus.keep) bus.keep.push([v.currentTime, new Float32Array(e.inputBuffer.getChannelData(3))]);
        if (!v.paused)
          bus.log.push([
            v.currentTime,
            ...[0, 1, 2, 3].map(i => {
              let q = 0;
              const d = e.inputBuffer.getChannelData(i);
              for (const a of d) q += a * a;
              return Math.sqrt(q / d.length);
            }),
          ]);
      };
    }
    await bus.x.resume();
    bus.log.length = 0;
    await seek(from);
    v.volume = 1;
    v.muted = false;
    v.playbackRate = 1;
    const end = Math.min(to ?? v.duration, v.duration - 0.05);
    await v.play();
    while (v.currentTime < end && !v.ended) await wait(80);
    v.pause();
    v.muted = true;
    const L = bus.log,
      db = q => +(20 * Math.log10(Math.max(q, 1e-5))).toFixed(1),
      loud = [];
    for (let t = from; t < end; t += 0.1) {
      const q = L.filter(e => e[0] >= t && e[0] < t + 0.1);
      if (q.length) loud.push([+t.toFixed(1), db(Math.max(...q.map(e => e[4])))]);
    }
    const sharp = {};
    ["low", "middle", "high"].forEach((name, b) => {
      const f = L.map((e, j) => {
          const past = L.slice(Math.max(0, j - 6), j);
          return [
            e[0],
            Math.max(0, e[b + 1] - (past.length ? past.reduce((s, q) => s + q[b + 1], 0) / past.length : 0)),
          ];
        }),
        top = [...f].sort((p, q) => q[1] - p[1])[Math.floor(f.length * 0.02)]?.[1] || 1,
        out = [];
      f.forEach(([t, q], j) => {
        if (
          q > top * 0.55
          && q >= Math.max(...f.slice(Math.max(0, j - 7), j + 8).map(e => e[1]))
          && (!out.length || t - out.at(-1)[0] > 0.07)
        )
          out.push([+t.toFixed(3), +(q / top).toFixed(2)]);
      });
      sharp[name] = out;
    });
    return { loud, sharp };
  };
  /* The strength of each pitch in n samples from i. */
  const spectrum = (x, i, n) => {
    const re = new Float64Array(n),
      im = new Float64Array(n);
    for (let j = 0; j < n; j++) re[j] = (x[i + j] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * j) / n));
    for (let j = 1, r = 0; j < n; j++) {
      let b = n >> 1;
      for (; r & b; b >>= 1) r ^= b;
      r ^= b;
      if (j < r) [re[j], re[r]] = [re[r], re[j]];
    }
    for (let m = 2; m <= n; m <<= 1)
      for (let j = 0; j < n; j += m)
        for (let q = 0; q < m / 2; q++) {
          const w = (-2 * Math.PI * q) / m,
            c = Math.cos(w),
            s = Math.sin(w),
            A = j + q,
            D = A + m / 2,
            x1 = re[D] * c - im[D] * s,
            y1 = re[D] * s + im[D] * c;
          re[D] = re[A] - x1;
          im[D] = im[A] - y1;
          re[A] += x1;
          im[A] += y1;
        }
    return Float64Array.from({ length: n / 2 }, (_, j) => re[j] ** 2 + im[j] ** 2);
  };
  /* What was there in the 0.2 s before the range is taken away from every moment of it, so a steady bed of music does not count. */
  const sound = async (from, to) => {
    const lead = Math.min(0.25, from);
    await listen(Math.max(0, from - lead), 0.001);
    bus.keep = [];
    await listen(from - lead, to + 0.05);
    const kept = bus.keep,
      rate = bus.x.sampleRate;
    bus.keep = undefined;
    if (!kept.length) throw new Error("nothing was heard: is the pane in view and the video loaded?");
    const N = 2048,
      hop = 256,
      zero = kept[0][0],
      x = new Float32Array(kept.length * 512);
    kept.forEach(([, d], i) => x.set(d, i * 512));
    const hz = rate / N,
      all = [];
    for (let i = 0; i + N <= x.length; i += hop) all.push({ t: zero + (i + N / 2) / rate, s: spectrum(x, i, N) });
    const before = all.filter(q => q.t < from - 0.01),
      bed = Float64Array.from(
        { length: N / 2 },
        (_, j) => before.reduce((m, q) => m + q.s[j], 0) / Math.max(1, before.length),
      ),
      F = all
        .filter(q => q.t >= from - 0.01)
        .map(({ t, s }) => {
          const o = s.map((z, j) => Math.max(0, z - 2 * bed[j]));
          let e = 0,
            c = 0;
          for (let j = 2; j < o.length; j++) {
            e += o[j];
            c += o[j] * j * hz;
          }
          let g = 0,
            m = 2;
          for (let j = 2; j < 460; j++) {
            if (o[j] > o[m]) m = j;
          }
          for (let j = Math.max(2, m - 3); j <= m + 3; j++) g += o[j];
          return { t, e, bright: e ? c / e : 0, tone: e ? g / e : 0, pitch: m * hz };
        });
    const top = F.reduce((a, b) => (b.e > a.e ? b : a)),
      i = F.indexOf(top);
    let a = i,
      z = i;
    while (a > 0 && F[a - 1].e > top.e / 100) a--;
    while (z < F.length - 1 && F[z + 1].e > top.e / 100) z++;
    const say = q => ({ "bright Hz": Math.round(q.bright), pitch: q.tone > 0.5 ? Math.round(q.pitch) : "none" }),
      step = p => F[Math.round(a + (z - a) * p)];
    return {
      lands: +top.t.toFixed(3),
      rises: +(top.t - F[a].t).toFixed(3),
      falls: +(F[z].t - top.t).toFixed(3),
      start: say(step(0.1)),
      loudest: say(top),
      end: say(step(0.8)),
      "over what was there, dB":
        before.length ?
          Math.round(
            10
              * Math.log10(
                top.e
                  / Math.max(
                    1e-12,
                    bed.reduce((q, w) => q + w, 0),
                  ),
              ),
          )
        : null,
      "cut short by the range": z === F.length - 1,
    };
  };
  /* Ten small pictures a second. change is the mean step of a pixel from one to the next, 0 to 255; a turn is a peak in it: a cut, or a move that changes most of the frame. The ground is the commonest colour of a picture; full is the share of the picture that is not ground. */
  const style = (from = 0, to) => {
    const mine = ++turn,
      w = 160,
      h = Math.round((w * H) / W),
      c = new OffscreenCanvas(w, h),
      x = c.getContext("2d", { willReadFrequently: true }),
      T = [];
    for (let t = from; t < Math.min(to ?? v.duration, v.duration - 0.05); t += 0.1) T.push(t);
    Object.assign(run, { wanted: T.length, left: T.length, error: "", style: undefined });
    const at = (list, p) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(p * list.length))],
      two = q => +q.toFixed(2);
    (async () => {
      try {
        const change = [],
          light = [],
          full = [],
          rich = [],
          votes = new Map();
        let last;
        for (const t of T) {
          if (mine !== turn) return;
          clear();
          await seek(t);
          x.drawImage(v, 0, 0, w, h);
          const { data: d } = x.getImageData(0, 0, w, h),
            own = new Map();
          let y = 0,
            s = 0,
            move = 0;
          for (let i = 0; i < d.length; i += 4) {
            const [r, g, b] = [d[i], d[i + 1], d[i + 2]],
              key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4),
              e = own.get(key) ?? [0, 0, 0, 0];
            e[0]++;
            e[1] += r;
            e[2] += g;
            e[3] += b;
            own.set(key, e);
            y += 0.2126 * r + 0.7152 * g + 0.0722 * b;
            s += Math.max(r, g, b) - Math.min(r, g, b);
            if (last) move += (Math.abs(r - last[i]) + Math.abs(g - last[i + 1]) + Math.abs(b - last[i + 2])) / 3;
          }
          const n = w * h,
            top = [...own.values()].sort((a, b) => b[0] - a[0])[0],
            base = [1, 2, 3].map(i => top[i] / top[0]);
          let off = 0;
          for (let i = 0; i < d.length; i += 4)
            if (Math.abs(d[i] - base[0]) + Math.abs(d[i + 1] - base[1]) + Math.abs(d[i + 2] - base[2]) > 40) off++;
          for (const [key, e] of own) {
            const q = votes.get(key) ?? [0, 0, 0, 0];
            votes.set(
              key,
              q.map((z, i) => z + e[i]),
            );
          }
          if (last) change.push(move / n);
          light.push(y / n / 255);
          rich.push(s / n / 255);
          full.push(off / n);
          last = d;
          run.left--;
        }
        const high = Math.max(6, 3 * at(change, 0.5)),
          turns = [];
        change.forEach((q, i) => {
          if (
            q >= high
            && q === Math.max(...change.slice(Math.max(0, i - 3), i + 4))
            && (!turns.length || T[i + 1] - turns.at(-1) > 0.35)
          )
            turns.push(two(T[i + 1]));
        });
        const long = T.at(-1) - from,
          holds = [from, ...turns, T.at(-1)].map((t, i, a) => t - (a[i - 1] ?? t)).slice(1),
          total = T.length * w * h,
          colours = [];
        for (const e of [...votes.values()].sort((a, b) => b[0] - a[0])) {
          const q = [1, 2, 3].map(i => e[i] / e[0]),
            near = colours.find(o => o.q.reduce((s, z, i) => s + Math.abs(z - q[i]), 0) < 48);
          if (near) near.share += e[0] / total;
          else if (colours.length < 6) colours.push({ q, share: e[0] / total });
        }
        run.style = {
          seconds: two(long),
          turns,
          "turns in 10 s": two((turns.length * 10) / long),
          "longest without a turn": two(Math.max(...holds)),
          "share still": two(change.filter(q => q < 0.4).length / change.length),
          change: two(at(change, 0.5)),
          "change at its strongest": two(at(change, 0.9)),
          light: two(at(light, 0.5)),
          "light from": two(at(light, 0.1)),
          "light to": two(at(light, 0.9)),
          colourful: two(at(rich, 0.5)),
          full: two(at(full, 0.5)),
          colours: colours.map(({ q, share }) => [hexOf(...q), two(share)]),
        };
      } catch (e) {
        run.error = String(e);
      }
    })();
    return `${T.length} pictures`;
  };
  return {
    open,
    load,
    style,
    camera,
    sum,
    reveal,
    join,
    sound,
    sheet,
    hex,
    diff,
    things,
    follow,
    fit,
    listen,
    hide: () => document.getElementById("S-sheet")?.remove(),
    state: () => ({ ...run, kept: kept.size }),
    forget: () => {
      turn++;
      kept.clear();
    },
    get fps() {
      return fps;
    },
    set fps(n) {
      fps = n;
    },
  };
})();
("S is ready: start with await S.open()");
