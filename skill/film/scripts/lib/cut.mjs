/* Cuts a recording to the parts worth keeping, and gives each spoken word its new time.

   Reads <dir>/edit.json, writes out/cut.mp4, out/cut.srt and out/words.json: [[word, start, end], ...], the form `sing` takes
   edit.json: { file, keep: [[in, out], ...], words: [{ word, start, end }, ...], fps }   seconds of the recording; fps is film.json's unless given */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { probe } from "./ffmpeg.mjs";

const EDGE = 0.005; // seconds of fade at each end of a part, so that a seam does not click
const CLOSE = 1e-6;

/* Where each part and word stands in the new film. Parts begin and end on whole frames. */
export function plan({ keep, words = [], fps }) {
  if (!(fps > 0)) throw new Error("edit.json or film.json has to give fps");
  if (!keep?.length) throw new Error("edit.json keeps nothing");
  let frames = 0;
  const parts = keep.map(([a, b], i) => {
    const from = Math.round(a * fps),
      to = Math.round(b * fps);
    if (!(from >= 0 && to > from)) throw new Error(`part ${i + 1} (${a} to ${b}) is empty or runs backwards`);
    if (i && from < Math.round(keep[i - 1][1] * fps)) throw new Error(`part ${i + 1} starts before part ${i} ends`);
    const part = { from: from / fps, to: to / fps, at: frames / fps };
    frames += to - from;
    return part;
  });
  const kept = [],
    gone = [];
  for (const { word, start, end } of words) {
    if (!(end > start)) throw new Error(`"${word}" at ${start} has no length`);
    const p = parts.find(q => end > q.from + CLOSE && start < q.to - CLOSE);
    if (!p) {
      gone.push(word);
      continue;
    }
    if (start < p.from - CLOSE || end > p.to + CLOSE)
      throw new Error(
        `a cut goes through "${word}" (${start} to ${end}); the part runs from ${p.from.toFixed(3)} to ${p.to.toFixed(3)}`,
      );
    kept.push({ word, start: start - p.from + p.at, end: end - p.from + p.at });
  }
  return { parts, seconds: frames / fps, words: kept, gone };
}

const stamp = t => {
  const ms = Math.round(t * 1000),
    two = n => String(n).padStart(2, "0");
  return `${two(Math.floor(ms / 3600000))}:${two(Math.floor(ms / 60000) % 60)}:${two(Math.floor(ms / 1000) % 60)},${String(ms % 1000).padStart(3, "0")}`;
};
export const srt = words =>
  words.map((w, i) => `${i + 1}\n${stamp(w.start)} --> ${stamp(w.end)}\n${w.word}\n`).join("\n");

/* Picture and sound go through the same list of parts, so they cannot drift apart. A recording without sound gives a picture alone. */
export const graph = (parts, fps, sound = true) =>
  [
    `[0:v]fps=${fps},split=${parts.length}${parts.map((_, i) => `[p${i}]`).join("")}`,
    ...(sound ?
      [`[0:a]aresample=48000:async=1:first_pts=0,asplit=${parts.length}${parts.map((_, i) => `[s${i}]`).join("")}`]
    : []),
    ...parts.flatMap(({ from, to }, i) => [
      `[p${i}]trim=start_frame=${Math.round(from * fps)}:end_frame=${Math.round(to * fps)},setpts=PTS-STARTPTS[v${i}]`,
      ...(sound ?
        [
          `[s${i}]atrim=${from}:${to},asetpts=PTS-STARTPTS,afade=t=in:d=${EDGE},afade=t=out:st=${to - from - EDGE}:d=${EDGE}[a${i}]`,
        ]
      : []),
    ]),
    `${parts.map((_, i) => `[v${i}]${sound ? `[a${i}]` : ""}`).join("")}concat=n=${parts.length}:v=1:a=${sound ? "1[v][a]" : "0[v]"}`,
  ].join(";");

export function cut(dir) {
  const read = f => JSON.parse(readFileSync(join(dir, f), "utf8")),
    edit = read("edit.json");
  const fps = edit.fps ?? (existsSync(join(dir, "film.json")) ? read("film.json").fps : undefined),
    src = resolve(dir, edit.file);
  if (!existsSync(src)) throw new Error(`edit.json names ${edit.file}, but it is not there`);
  /* The cut is written to out/, which the code of the film can read. */
  if (!realpathSync(src).startsWith(realpathSync(dir) + sep))
    throw new Error(`${src} lies outside the project; copy it into the folder of the film`);
  const p = plan({ ...edit, fps }),
    sound = Boolean(probe(src).audio),
    out = f => join(dir, "out", f);
  mkdirSync(join(dir, "out"), { recursive: true });
  const r = spawnSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-y",
      "-i",
      src,
      "-filter_complex",
      graph(p.parts, fps, sound),
      "-map",
      "[v]",
      ...(sound ? ["-map", "[a]", "-c:a", "aac", "-b:a", "256k"] : []),
      "-c:v",
      "libx264",
      "-crf",
      "14",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      out("cut.mp4"),
    ],
    { encoding: "utf8" },
  );
  if (r.error) throw r.error;
  if (r.status) throw new Error(`ffmpeg failed: ${r.stderr.trim().slice(0, 1500)}`);
  writeFileSync(out("words.json"), JSON.stringify(p.words.map(w => [w.word, w.start, w.end])));
  writeFileSync(out("cut.srt"), srt(p.words));
  return p;
}
