/* The picture is kept as one piece for each second in out/picture/. A piece is drawn again only when what it shows has changed, so a small change costs seconds and the rest of the film stays the same, byte for byte. */
import { existsSync, writeFileSync } from "node:fs";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { paceOf, withPages } from "./page.mjs";
import { encoder, ffmpeg, TAGS, TO709 } from "./ffmpeg.mjs";
import { alone } from "./queue.mjs";
import { stretch } from "./render.mjs";

const CRF = "13";
/* Frames [start, end) of every piece. The last one may be short. */
export const cutUp = (frames, size) =>
  Array.from({ length: Math.ceil(frames / size) }, (_, k) => [k * size, Math.min(frames, (k + 1) * size)]);
/* Which pieces to draw: those inside a range if there is one, else those that are missing or whose print differs. */
export const stale = (pieces, { range, have, was, now }) =>
  pieces
    .map((_, k) => k)
    .filter(k => (range ? pieces[k][0] < range[1] && pieces[k][1] > range[0] : !have[k] || was[k] !== now[k]));

export async function pieces(film, how) {
  const dir = join(film.root, "out", "picture"),
    lock = join(dir, "busy");
  await mkdir(dir, { recursive: true });
  return alone(
    lock,
    `this film is being drawn by another program; wait for it, or delete ${lock} if there is none`,
    () => draw(film, dir, how),
  );
}
async function draw(film, dir, { from, to, parts = 2, all = false, tell = () => {} } = {}) {
  const { fps } = film,
    size = Math.round(fps),
    list = cutUp(Math.round(film.duration * fps), size),
    book = join(dir, "prints.json"),
    file = k => join(dir, `${String(k).padStart(4, "0")}.mp4`),
    drawn = () => list.map((_, k) => existsSync(file(k)) && was[k]),
    t0 = Date.now();
  const kind = [film.width, film.height, fps, CRF].join(" "),
    old = await readFile(book, "utf8")
      .then(JSON.parse)
      .catch(() => ({})),
    was = old.kind === kind && !all ? old.prints : {},
    now = {},
    enc = new Map(),
    range = from === undefined && to === undefined ? null : stretch(film, from, to);
  /* Keep the previous picture for inspection, but do not let join reuse it after an interrupted or partial draw. */
  const incomplete = join(dir, "incomplete");
  await writeFile(incomplete, "");
  for (const f of await readdir(dir))
    if (f.endsWith(".part.mp4")) await rm(join(dir, f)); /* left by a run that was stopped */
  const done = await withPages(
    film,
    parts,
    { frame: (i, bytes) => enc.get(Math.floor(i / size)).put(i, bytes) },
    async (pages, pace) => {
      const share = async (jobs, f) => {
          const q = [...jobs];
          await Promise.all(
            pages.map(async p => {
              while (q.length) await f(p, q.shift());
            }),
          );
        },
        used = [];
      const have = drawn();
      /* A range also looks at the drawn pieces outside it, or a picture could be joined from old and new ones. */
      await share(
        list.map((_, k) => k).filter(k => !range || have[k] || (list[k][0] < range[1] && list[k][1] > range[0])),
        async (p, k) => {
          now[k] = await p.ask("print", ...list[k], fps);
        },
      );
      const todo = stale(list, { range, have, was, now });
      let n = 0;
      await share(todo, async (p, k) => {
        const e = encoder(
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
            TO709,
            "-c:v",
            "libx264",
            "-preset",
            "medium",
            "-crf",
            CRF,
            "-x264-params",
            "aq-mode=3",
            ...TAGS,
            `${file(k)}.part.mp4`,
          ],
          list[k][0],
        );
        delete was[k];
        enc.set(k, e);
        used.push(await p.ask("run", ...list[k], fps));
        await e.end();
        enc.delete(k);
        await rename(`${file(k)}.part.mp4`, file(k));
        was[k] = now[k];
        writeFileSync(book, JSON.stringify({ kind, prints: was }));
        tell(++n, todo.length);
      });
      return {
        drawn: todo.length,
        pace: paceOf(pace),
        samples: Math.round(used.reduce((s, v) => s + v, 0) / Math.max(1, used.length)),
      };
    },
  );
  const left = stale(list, { have: drawn(), was, now });
  if (left.length)
    return {
      ...done,
      of: list.length,
      seconds: Math.round((Date.now() - t0) / 1000),
      missing: left.length,
    };
  const out = join(film.root, "out", "picture.mp4"),
    pending = join(dir, "picture.part.mp4"),
    names = join(dir, "list.txt");
  await writeFile(names, list.map((_, k) => `file '${String(k).padStart(4, "0")}.mp4'`).join("\n"));
  await ffmpeg(["-f", "concat", "-safe", "0", "-i", names, "-c", "copy", "-movflags", "+faststart", pending]).done;
  await rename(pending, out);
  await rm(names);
  await rm(incomplete);
  return { ...done, of: list.length, file: out, seconds: Math.round((Date.now() - t0) / 1000) };
}
