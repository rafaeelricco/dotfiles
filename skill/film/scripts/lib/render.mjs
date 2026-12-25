import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { paceOf, withPages } from "./page.mjs";
import { encoder, ffmpeg, TAGS, TO709 } from "./ffmpeg.mjs";
import { alive } from "./queue.mjs";

/* "1.2,3" or "from:to" or "from:to:fps". Without a rate a range means every frame. */
export function moments(s, rate = 60) {
  const q = String(s ?? "")
      .split(s?.includes(":") ? ":" : ",")
      .map(x => (x.trim() ? Number(x) : NaN)),
    [a, b, f = rate] = q;
  if (q.some(v => !Number.isFinite(v)) || (s.includes(":") && (q.length > 3 || !(b > a) || !(f > 0))))
    throw new Error(`"${s ?? ""}" is not a time; write seconds as 1.2,3 or from:to or from:to:fps`);
  if (!s.includes(":")) return q;
  if (q.length === 2) {
    const first = Math.ceil(a * rate - 1e-9),
      end = Math.ceil(b * rate - 1e-9);
    return Array.from({ length: Math.max(1, end - first) }, (_, i) => (first + i) / rate);
  }
  return Array.from({ length: Math.max(1, Math.round((b - a) * f)) }, (_, i) => a + i / f);
}
export const pagesOf = (list, n) =>
  Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, (i + 1) * n));
/* How a sheet of n pictures is laid out: columns and the width of each. One picture keeps its full size. */
export const grid = (n, full, { cols, w } = {}) => {
  const C = n === 1 ? 1 : (cols ?? Math.min(5, Math.ceil(Math.sqrt(n))));
  return { C, W: w ?? (n === 1 ? full : Math.floor(2000 / C)) };
};

/* The frames [first, end) between two seconds of the film. */
export function stretch(film, from = 0, to = film.duration, fps = film.fps) {
  if (!(from >= 0 && to > from && to <= film.duration))
    throw new Error(`${from} to ${to} is no part of a film of ${film.duration} s`);
  const a = Math.round(from * fps);
  return [a, Math.max(a + 1, Math.round(to * fps))];
}

/* Stills straight from the film, tiled. One moment gives one full-size picture. */
export async function look(film, times, { name = "look", cols, w, per = 30, fast } = {}) {
  const T = moments(times, film.fps),
    out = T.find(t => t < 0 || t > film.duration);
  if (out !== undefined) throw new Error(`${out} s is outside the film, which is ${film.duration} s long`);
  const { C, W } = grid(T.length, film.width, { cols, w }),
    dir = join(film.root, "out", "look"),
    files = [];
  let next;
  await mkdir(dir, { recursive: true });
  return withPages(film, 1, { sheet: b => writeFile(next, b) }, async ([p], pace) => {
    for (const [i, part] of pagesOf(T, per).entries()) {
      next = join(dir, `${name}${T.length > per ? `-${i + 1}` : ""}.jpg`);
      const used = await p.ask("sheet", part, { cols: C, w: W, quality: fast ? { least: 8, most: 8 } : undefined });
      files.push({ file: next, from: part[0], to: part.at(-1), samples: Math.max(...used) });
    }
    return { files, pace: paceOf(pace) };
  });
}

/* The picture, frame by frame. Parts are drawn side by side and joined, which is safe because a frame depends only on its time. */
export async function render(film, { from = 0, to = film.duration, parts: asked = 2, draft = false, out } = {}) {
  const fps = draft ? 30 : film.fps,
    [a, b] = stretch(film, from, to, fps),
    parts = Math.min(asked, b - a),
    dir = join(film.root, "out"),
    file =
      out
      ?? join(
        dir,
        draft ? "draft.mp4"
        : from || to !== film.duration ? `part-${from}-${to}.mp4`
        : "picture.mp4",
      ),
    tmp = join(dir, `.parts-${process.pid}`),
    t0 = Date.now();
  const cut = Array.from({ length: parts + 1 }, (_, i) => Math.round(a + ((b - a) * i) / parts)),
    names = cut.slice(0, parts).map((_, i) => `p${i}.mp4`),
    enc = [];
  await mkdir(tmp, { recursive: true });
  for (const f of await readdir(dir)) {
    const pid = /^\.parts-(\d+)$/.exec(f)?.[1];
    if (pid && !alive(+pid)) await rm(join(dir, f), { recursive: true, force: true });
  } /* left by a run that was stopped */
  try {
    const { used, pace } = await withPages(
      film,
      parts,
      { frame: (i, bytes) => enc[cut.findLastIndex((c, k) => k < parts && c <= i)].put(i, bytes) },
      async (pages, pace) => {
        names.forEach((n, i) => {
          enc[i] = encoder(
            [
              "-f",
              "image2pipe",
              "-c:v",
              "mjpeg",
              "-r",
              String(fps),
              "-i",
              "-",
              "-vf",
              draft ? `scale=960:-2,${TO709}` : TO709,
              "-c:v",
              "libx264",
              "-preset",
              draft ? "veryfast" : "medium",
              "-crf",
              draft ? "20" : "13",
              "-x264-params",
              "aq-mode=3",
              ...TAGS,
              join(tmp, n),
            ],
            cut[i],
          );
        });
        const used = await Promise.all(
          pages.map((p, i) => p.ask("run", cut[i], cut[i + 1], fps, draft ? { least: 8, most: 8 } : undefined)),
        );
        await Promise.all(enc.map(e => e.end()));
        return { used, pace: paceOf(pace) };
      },
    );
    await writeFile(join(tmp, "list.txt"), names.map(n => `file '${n}'`).join("\n"));
    await ffmpeg([
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      join(tmp, "list.txt"),
      "-c",
      "copy",
      "-movflags",
      "+faststart",
      file,
    ]).done;
    return {
      file,
      frames: b - a,
      seconds: Math.round((Date.now() - t0) / 1000),
      samples: Math.round(used.reduce((s, v) => s + v, 0) / parts),
      pace,
    };
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}
