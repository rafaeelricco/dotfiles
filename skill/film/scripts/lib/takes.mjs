/* Footage that came back from a video model, held against the plan it was made from. */
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { ffmpeg, probe } from "./ffmpeg.mjs";
import { planOf } from "./handoff.mjs";
import { reach } from "./page.mjs";
import { look } from "./render.mjs";
import { sheet } from "./sheet.mjs";
import { leaves, shots } from "./shots.mjs";

const IN = "assets/takes";
/* What a file in assets/takes shows, by its name: part-2 b.mp4 or shot-4 a.mp4. */
export function rangeOf(name, plan, parts) {
  const [, kind, n] = /^(part|shot)-(\d+)(?!\d)/i.exec(name) ?? [];
  if (!kind) return null;
  const whole = kind.toLowerCase() === "part" ? parts?.find(p => p.n === +n) : plan.shots[n - 1];
  if (!whole) throw new Error(`${IN}/${name}: there is no ${kind.toLowerCase()} ${n}`);
  return { from: whole.from, to: whole.to };
}
/* Pair cuts in time order. Keep as many as possible within the tolerance, then minimise total timing error. */
export function match(want, found, near = 0.6) {
  const better = (a, b) => a.count > b.count || (a.count === b.count && a.error < b.error),
    empty = { count: 0, error: 0 };
  let next = Array(found.length + 1).fill(empty);
  for (let i = want.length - 1; i >= 0; i--) {
    const row = [];
    row[found.length] = empty;
    for (let j = found.length - 1; j >= 0; j--) {
      const gap = Math.abs(want[i] - found[j]);
      let best = better(next[j], row[j + 1]) ? next[j] : row[j + 1];
      if (gap <= near) {
        const tail = next[j + 1],
          pair = { count: tail.count + 1, error: tail.error + gap, i, j, tail };
        if (!better(best, pair)) best = pair;
      }
      row[j] = best;
    }
    next = row;
  }
  const cuts = want.map(want => ({ want })),
    used = new Set();
  for (let pair = next[0]; pair.count; pair = pair.tail) {
    const { i, j } = pair;
    cuts[i].got = found[j];
    cuts[i].late = +(found[j] - want[i]).toFixed(2);
    used.add(j);
  }
  return { cuts, extra: found.filter((_, j) => !used.has(j)) };
}

/* A missing cut is an estimate. Keep it between the neighbouring matches, even for a short take. */
export function boundaries(cuts, seconds) {
  const times = [0];
  for (let i = 0; i <= cuts.length; i++) {
    const right = i === cuts.length ? seconds : cuts[i].got;
    if (right === undefined) continue;
    const first = times.length - 1;
    for (let j = first; j < i; j++) {
      const t = cuts[j].want;
      times.push(t > times.at(-1) && t < right ? t : times.at(-1) + (right - times.at(-1)) / (i - j + 1));
    }
    times.push(right);
  }
  return times;
}

/* Measures every take and lays it beside the boxes: the plan on the left, the take on the right, one row for each shot. */
export async function takes(film, { look: saved, only } = {}) {
  const { plan, say } = await planOf(film),
    dir = join(film.root, IN),
    names = existsSync(dir) ? (await readdir(dir)).filter(f => /\.(mp4|mov|webm|mkv|m4v)$/i.test(f)).sort() : [],
    list = join(film.root, "out", "handoff", "handoff.json"),
    parts = existsSync(list) ? JSON.parse(readFileSync(list, "utf8")).parts : undefined;
  const todo = names.filter(n => !only || n === only).map(name => ({ name, range: rangeOf(name, plan, parts) }));
  if (!todo.length)
    throw new Error(
      `${only ? `no ${only}` : "no takes"} in ${dir}; name them after what they show: part-1 a.mp4, shot-3 b.mp4`,
    );
  const out = [];
  for (const { name, range } of todo) {
    if (!range) {
      out.push({ name, skipped: "its name does not begin with part-N or shot-N" });
      continue;
    }
    const file = await reach(film.root, join(dir, name)),
      seen = await shots(file),
      mine = plan.shots.filter(s => s.from >= range.from - 1e-6 && s.to <= range.to + 1e-6),
      { cuts, extra } = match(
        mine.slice(1).map(s => s.from - range.from),
        seen.shots.slice(1).map(s => s.from),
      ),
      times = boundaries(cuts, seen.seconds),
      begin = times.slice(0, -1),
      end = times.slice(1);
    const rows = mine.map((s, i) => {
        const mid = (begin[i] + end[i]) / 2,
          own = seen.shots.find(q => mid >= q.from && mid < q.to) ?? seen.shots.at(-1);
        return {
          shot: plan.shots.indexOf(s) + 1,
          from: +begin[i].toFixed(2),
          seconds: +(end[i] - begin[i]).toFixed(2),
          wanted: +(s.to - s.from).toFixed(2),
          plan: say.cameraWords(plan, s),
          camera: own.camera,
        };
      }),
      at = (a, b) => [0.1, 0.5, 0.9].map(p => a + p * (b - a)),
      side = await mkdirs(film);
    /* A shot that already shows its take is drawn with boxes again here. */
    const stem = name.replace(/\.\w+$/, ""),
      top = begin.every((b, i) => end[i] > b + 0.1) && mine.flatMap(s => at(s.from, s.to)), // a take that ends early has nothing to lay beside
      sheets = [];
    if (top) {
      const o = { cols: 3, w: 400, per: 24 },
        a = (
          await look({ ...film, boxes: true, clips: undefined }, top.map(t => t.toFixed(4)).join(), {
            ...o,
            name: `.plan ${stem}`,
          })
        ).files,
        b = await sheet(
          file,
          begin
            .flatMap((q, i) => at(q, Math.min(end[i], seen.seconds - 0.05)))
            .map(t => t.toFixed(4))
            .join(),
          {
            ...o,
            name: `.take ${stem}`,
            dir: side,
          },
        );
      for (const [i, q] of a.entries()) {
        const to = join(side, `take ${stem}${a.length > 1 ? `-${i + 1}` : ""}.jpg`),
          h = probe(q.file).height;
        await ffmpeg([
          "-i",
          q.file,
          "-i",
          b[i].file,
          "-filter_complex",
          `[1]scale=-2:${h}[b];[0][b]hstack`,
          "-frames:v",
          "1",
          "-update",
          "1",
          "-q:v",
          "3",
          to,
        ]).done;
        sheets.push(to);
        await Promise.all([q.file, b[i].file].map(f => rm(f, { force: true })));
      }
    }
    out.push({
      name,
      seconds: seen.seconds,
      wanted: +(range.to - range.from).toFixed(2),
      shape: seen.shape,
      cuts,
      extra,
      rows,
      sheets,
      look: saved && leaves(seen, saved),
    });
  }
  return out;
}
const mkdirs = async film => {
  const d = join(film.root, "out", "look");
  await mkdir(d, { recursive: true });
  return d;
};

/* The sound the chosen takes came with, each at its place in the film, as one file. Null when none has any. */
export async function takesSound(film) {
  const { plan } = await planOf(film),
    clips = Object.fromEntries(
      Object.entries(film.clips ?? {}).map(([k, c]) => [k, typeof c === "string" ? { file: c } : c]),
    ),
    used = plan.shots
      .filter(s => s.take)
      .map(s => {
        const c = clips[s.take.clip];
        if (!c) throw new Error(`film.json has no clip "${s.take.clip}", which the shot at ${s.from} takes`);
        return {
          file: join(film.root, c.file),
          from: (c.from ?? 0) + (s.take.from ?? 0),
          at: s.from,
          long: s.to - s.from,
        };
      })
      .filter(u => probe(u.file).audio);
  if (!used.length) return null;
  const to = join(film.root, "assets", "takes.wav");
  await ffmpeg([
    ...used.flatMap(u => ["-ss", u.from.toFixed(4), "-t", u.long.toFixed(4), "-i", u.file]),
    "-filter_complex",
    `${used
      .map(
        (u, i) =>
          `[${i}:a]aresample=48000,aformat=channel_layouts=stereo,afade=t=in:d=0.01,afade=t=out:st=${Math.max(0, u.long - 0.02).toFixed(4)}:d=0.02,adelay=${Math.round(u.at * 1000)}:all=1[a${i}]`,
      )
      .join(
        ";",
      )};${used.map((_, i) => `[a${i}]`).join("")}amix=inputs=${used.length}:normalize=0,apad=whole_dur=${film.duration}[m]`,
    "-map",
    "[m]",
    "-t",
    String(film.duration),
    to,
  ]).done;
  return to;
}
