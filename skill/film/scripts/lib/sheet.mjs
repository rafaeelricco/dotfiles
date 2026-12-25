/* Contact sheets from any video file: every frame with its time and how much it differs from the one before it. */
import { existsSync, realpathSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { ffmpeg, probe } from "./ffmpeg.mjs";
import { grid, moments, pagesOf } from "./render.mjs";
import { chosen, frameAt, stamps } from "./video.mjs";

/* Five by seven dots for each sign a sheet needs, one number to a row. */
const DOTS = {
  0: [14, 17, 19, 21, 25, 17, 14],
  1: [4, 12, 4, 4, 4, 4, 14],
  2: [14, 17, 1, 2, 4, 8, 31],
  3: [31, 2, 4, 2, 1, 17, 14],
  4: [2, 6, 10, 18, 31, 2, 2],
  5: [31, 16, 30, 1, 1, 17, 14],
  6: [6, 8, 16, 30, 17, 17, 14],
  7: [31, 1, 2, 4, 8, 8, 8],
  8: [14, 17, 17, 14, 17, 17, 14],
  9: [14, 17, 17, 15, 1, 2, 12],
  ".": [0, 0, 0, 0, 0, 12, 12],
  "+": [0, 4, 4, 31, 4, 4, 0],
  " ": [],
};
const GREY = [128, 128, 128],
  DARK = [20, 20, 20],
  TIME = [255, 226, 0],
  PALE = [220, 220, 220],
  RED = [255, 48, 48],
  BLUE = [64, 132, 255],
  INK = [0, 0, 0];

const fill = (im, W, x, y, w, h, c) => {
  for (let j = y; j < y + h; j++)
    for (let i = x, o = (j * W + x) * 3; i < x + w; i++, o += 3) {
      im[o] = c[0];
      im[o + 1] = c[1];
      im[o + 2] = c[2];
    }
};
const write = (im, W, x, y, s, k, c) =>
  [...s].forEach((sign, n) =>
    DOTS[sign].forEach((row, j) => {
      for (let i = 0; i < 5; i++) if (row & (16 >> i)) fill(im, W, x + (n * 6 + i) * k, y + j * k, k, k, c);
    }),
  );
const paste = (im, W, x, y, tile, w, h) => {
  for (let j = 0; j < h; j++) tile.copy(im, ((y + j) * W + x) * 3, j * w * 3, (j + 1) * w * 3);
};

/* Average change of all pixels between neighbours in the list, out of 255, and the largest change of any one. Measured on a copy 480 pixels wide, so the number does not depend on the size of the sheet. */
async function changes(video, v, T, want) {
  const h = Math.round((480 * v.height) / v.width),
    n = 480 * h,
    D = [];
  let was;
  for await (const b of chosen(video, T, want, `scale=480:${h}:flags=area,format=gray`, n)) {
    let sum = 0,
      top = 0;
    if (was)
      for (let i = 0; i < n; i++) {
        const d = Math.abs(b[i] - was[i]);
        sum += d;
        if (d > top) top = d;
      }
    D.push(was ? { mean: sum / n, top } : null);
    was = b;
  }
  return D;
}
/* A jump differs three times as much as the frames around it do, which says nothing once frames are more than a tenth of a second apart. Two frames are the same when no pixel changed by more than 3 of 255, which is what grain and encoding leave. */
export const marks = (D, gap = () => 0) =>
  D.map((d, i) => {
    if (!d) return "";
    if (d.top <= 3) return "same";
    if (gap(i) > 0.101) return "";
    const near = [-3, -2, -1, 1, 2, 3]
        .map(k => D[i + k]?.mean)
        .filter(x => x !== undefined)
        .sort((a, b) => a - b),
      usual = near[near.length >> 1] ?? Infinity;
    return d.mean > 3 * usual + 1 ? "jump" : "";
  });

/* The folder for pictures of a video: its project's, or a temporary one when the file belongs to no project. */
function shelf(video) {
  for (let d = dirname(video); ; d = dirname(d)) {
    if (existsSync(join(d, "film.json"))) return join(d, "out", "look");
    if (d === dirname(d)) return join(realpathSync.native(tmpdir()), "film-sheets");
  }
}

/* An unqualified range selects actual presentation timestamps, including variable-rate footage. */
export function frameNumbers(when, T, fps) {
  const range = when.split(":").map(v => (v.trim() ? Number(v) : NaN)),
    [from, to] = range;
  if (range.length === 2 && range.every(Number.isFinite) && to > from) {
    const want = [];
    T.forEach((t, i) => {
      if (t >= from && t < to) want.push(i);
    });
    return want;
  }
  const times = moments(when, fps).filter(t => t > -0.001 && t < T.at(-1) + 2 / fps);
  return [...new Set(times.map(t => frameAt(T, t)))].sort((a, b) => a - b);
}

export async function sheet(file, when, { cols, w, per = 30, name, dir } = {}) {
  const video = resolve(file);
  if (!existsSync(video)) throw new Error(`no such video: ${video}`);
  const v = probe(video),
    T = stamps(video),
    want = frameNumbers(when, T, v.fps);
  if (!want.length) throw new Error(`${when} is outside the video, which is ${v.duration.toFixed(3)} s long`);
  const D = await changes(video, v, T, want),
    M = marks(D, i => T[want[i]] - T[want[i - 1]]),
    to = dir ?? shelf(video),
    { C, W } = grid(want.length, v.width, { cols, w }),
    H = Math.round((W * v.height) / v.width),
    k =
      W >= 900 ? 3
      : W >= 260 ? 2
      : 1,
    strip = 11 * k,
    files = [];
  await mkdir(to, { recursive: true });
  const tiles = chosen(
    video,
    T,
    want,
    `scale=${W}:${H}:flags=bicubic+accurate_rnd:in_color_matrix=${v.matrix},format=rgb24`,
    W * H * 3,
  );
  for (const [p, page] of pagesOf(want, per).entries()) {
    const cw = W + 6,
      ch = H + strip + 6,
      sw = C * cw,
      sh = Math.ceil(page.length / C) * ch,
      im = Buffer.alloc(sw * sh * 3, 128);
    for (const [i, f] of page.entries()) {
      const n = p * per + i,
        x = (i % C) * cw,
        y = Math.floor(i / C) * ch,
        edge =
          M[n] === "jump" ? RED
          : M[n] === "same" ? BLUE
          : GREY;
      fill(im, sw, x, y, cw, ch, edge);
      fill(im, sw, x + 3, y + 3, W, strip, M[n] ? edge : DARK);
      paste(im, sw, x + 3, y + 3 + strip, (await tiles.next()).value, W, H);
      const s = T[f].toFixed(3);
      write(im, sw, x + 3 + 2 * k, y + 3 + 2 * k, s, k, M[n] ? INK : TIME);
      if (D[n])
        write(
          im,
          sw,
          x + 3 + (s.length * 6 + 8) * k,
          y + 3 + 2 * k,
          `+${D[n].mean.toFixed(D[n].mean < 10 ? 2 : 1)}`,
          k,
          M[n] ? INK : PALE,
        );
    }
    const out = join(to, `${name ?? basename(video, extname(video))}${want.length > per ? `-${p + 1}` : ""}.jpg`),
      jpg = ffmpeg(
        [
          "-f",
          "rawvideo",
          "-pix_fmt",
          "rgb24",
          "-s",
          `${sw}x${sh}`,
          "-i",
          "-",
          "-frames:v",
          "1",
          "-q:v",
          "3",
          "-update",
          "1",
          out,
        ],
        { input: "pipe" },
      );
    jpg.p.stdin.end(im);
    await jpg.done;
    const at = kind =>
      page
        .map((f, i) => [f, M[p * per + i]])
        .filter(([, m]) => m === kind)
        .map(([f]) => T[f].toFixed(3));
    files.push({ file: out, from: T[page[0]], to: T[page.at(-1)], jumps: at("jump"), same: at("same") });
  }
  await tiles.return();
  return files;
}
