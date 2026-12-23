/* Finds in a finished video what people keep missing. A finding either stops, because it is wrong or harmful, or asks for a look, because it may be meant. */
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, statSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { probe } from "./ffmpeg.mjs";
import { listen } from "./hear.mjs";
import { landings } from "./list.mjs";
import { cuesOf, finalOf } from "./make.mjs";
import { kitOf, project, withPages } from "./page.mjs";
import { faults, SMALL, watch } from "./see.mjs";
import { EVERY, inspect } from "./still.mjs";
import { pixels } from "./video.mjs";

/* True when the index stands before the pictures, so a web page can play the file while it loads. */
export function startsFast(file) {
  const f = openSync(file, "r"),
    b = Buffer.alloc(16);
  try {
    for (let at = 0; readSync(f, b, 0, 16, at) > 8;) {
      const kind = b.toString("latin1", 4, 8),
        size = b.readUInt32BE(0);
      if (kind === "moov") return true;
      if (kind === "mdat") return false;
      at += size === 1 ? Number(b.readBigUInt64BE(8)) : Math.max(8, size);
    }
    return true;
  } finally {
    closeSync(f);
  }
}
const age = f => (existsSync(f) ? statSync(f).mtimeMs : 0);
const within = path =>
  !existsSync(path) ? []
  : statSync(path).isFile() ? [path]
  : readdirSync(path, { recursive: true, withFileTypes: true })
      .filter(e => e.isFile() && !/__pycache__/.test(e.parentPath))
      .map(e => join(e.parentPath, e.name));
/* The file that was changed last, of all files in these paths. */
const newest = paths =>
  paths
    .flatMap(within)
    .map(f => ({ f, at: age(f) }))
    .reduce((m, q) => (q.at > m.at ? q : m), { at: 0 });

/* What the file is, against what film.json asks for. */
function shape(film, file, v, cues) {
  const out = [],
    add = (what, stop, over = 9) => out.push({ at: 0, what, stop, over }),
    final = file === finalOf(film),
    P = f => join(film.root, ...f.split("/")),
    picture = P("out/picture.mp4");
  if (v.width !== film.width || v.height !== film.height)
    add(`the picture is ${v.width}x${v.height}, film.json says ${film.width}x${film.height}`, true);
  if (Math.abs(v.fps - film.fps) > 0.01)
    add(`it runs at ${+v.fps.toFixed(3)} frames a second, film.json says ${film.fps}`, true);
  if (Math.abs(v.long - film.duration) > 1.01 / film.fps)
    add(`the picture is ${v.long.toFixed(3)} s long, film.json says ${film.duration}`, true);
  if (final && !startsFast(file)) add("a web page has to load all of it before it can play; join it again", false);
  const made = age(picture),
    wav = age(P("out/sound.wav")),
    kit = kitOf(film.root),
    named = list => list.map(q => P(String(q.file ?? q))),
    sounds = [film.music ?? [], film.voice ?? []].flat();
  const tell = (made, paths, what, again) => {
    const q = newest(paths);
    if (made && q.at > made)
      add(
        `${q.f.startsWith(kit) ? join("kit", relative(kit, q.f)) : relative(film.root, q.f)} was changed after the ${what}; run ${again}`,
        false,
      );
  };
  tell(
    made,
    [
      ...["src", "film.json", "times.json"].map(P),
      ...named([film.fonts ?? [], ...[film.pictures, film.data, film.clips].map(o => Object.values(o ?? {}))].flat()),
      ...within(kit).filter(f => f.endsWith(".js")),
    ],
    "picture was drawn",
    "render",
  );
  tell(
    wav,
    [...["sound", "film.json", "times.json"].map(P), ...named(sounds), join(kit, "sound")],
    "sound was made",
    "sound",
  );
  if (final && Math.max(made, wav) > age(file))
    add("the picture or the sound was made again after it was joined; run join", false);
  if (
    existsSync(P("out/cues.json"))
    && JSON.stringify(JSON.parse(readFileSync(P("out/cues.json"), "utf8"))) !== JSON.stringify(cues)
  )
    add("the cues of the film changed after the sound was made; run sound", false);
  if (final && !v.audio) add("it has no sound", false);
  return out;
}

export async function check(target) {
  const film = existsSync(join(target, "film.json")) ? await project(target) : null,
    file = film ? [finalOf(film), join(film.root, "out", "picture.mp4")].find(existsSync) : resolve(target);
  if (!file) throw new Error("there is no picture yet; run render first");
  if (!existsSync(file)) throw new Error(`no such video or project: ${file}`);
  const v = probe(file);
  if (!v.width) throw new Error(`${file} has no picture`);
  const own =
    film ?
      await withPages(film, 1, {}, async ([p]) => ({ cues: await cuesOf(p), cuts: (await p.ask("cuts")) ?? [] }))
    : { cues: [], cuts: [] };
  const k = SMALL / Math.min(v.width, v.height),
    W = Math.round((v.width * k) / 2) * 2,
    H = Math.round((v.height * k) / 2) * 2,
    stem = film && join(film.root, "out", "stems", "effects.wav"),
    kinds = film ? landings(kitOf(film.root)) : {};
  const cues = own.cues
    .filter(([, name]) => ["hit", "last"].includes(kinds[name] ?? kinds[String(name).split(".")[0]]))
    .map(([t, name]) => ({ t, name }));
  const [seen, odd, heard] = await Promise.all([
    watch(pixels(file, `scale=${W}:${H}:flags=area,format=yuv420p`, W * H * 1.5), { W, H, fps: v.fps }),
    inspect(
      pixels(
        file,
        `select='not(mod(n\\,${Math.max(1, Math.round(v.fps * EVERY))}))',scale=${v.width}:${v.height},format=yuv420p`,
        v.width * v.height * 1.5,
      ),
      { W: v.width, H: v.height, palette: film?.palette, sd: v.matrix === "bt601" },
    ),
    v.audio ? listen(file, { cues, fps: v.fps, stem: stem && existsSync(stem) ? stem : undefined }) : null,
  ]);
  const doubts = film ? [...new Set([...seen.sudden.map(s => s.i), ...seen.twice].flatMap(i => [i - 1, i]))] : [],
    during =
      doubts.length ?
        ((await withPages(film, 1, {}, ([p]) =>
          p.ask(
            "turning",
            doubts.map(i => i / v.fps),
          ),
        )) ?? [])
      : [],
    turning = new Set(during.map(t => Math.round(t * v.fps)));
  const long = seen.n / v.fps,
    out = [
      ...(film ? shape(film, file, { ...v, long }, own.cues) : []),
      ...faults(seen, own.cuts, turning),
      ...odd,
      ...(heard?.findings ?? []),
    ];
  if (v.format !== "yuv420p")
    out.push({ at: 0, what: `${v.format} pictures do not play everywhere; use yuv420p`, stop: true, over: 9 });
  if (v.matrix !== "auto")
    out.push({
      at: 0,
      what: "the file does not say which colours it uses (bt709), so some players shift them",
      stop: false,
      over: 1,
    });
  if (heard && Math.abs(heard.long - long) > 1.5 / v.fps + 0.022)
    out.push({
      at: Math.min(heard.long, long),
      what: `the sound is ${heard.long.toFixed(3)} s long and the picture ${long.toFixed(3)} s`,
      stop: true,
      over: 9,
    });
  return {
    file,
    name: basename(file),
    facts: [
      `${v.width}x${v.height}`,
      `${+v.fps.toFixed(3)} frames a second`,
      `${long.toFixed(3)} s`,
      `${(v.size / 1e6).toFixed(1)} MB`,
      heard ? `${heard.lufs} LUFS, peak ${heard.peak} dB` : "no sound",
    ].join(", "),
    findings: out.sort((a, b) => b.stop - a.stop || b.over - a.over || a.at - b.at),
  };
}

/* One line for each finding, worst first. After three of a kind the others share one line. */
export function lines(findings) {
  const kind = f => `${f.stop} ${f.what.replace(/\(.*?\)|[\d.]+/g, "")}`,
    groups = Map.groupBy(findings, kind),
    done = new Set(),
    line = (f, what) => `${f.stop ? "stop" : "look"}  ${f.at.toFixed(3).padStart(8)}  ${what}`;
  return findings.flatMap(f => {
    const g = groups.get(kind(f)),
      i = g.indexOf(f);
    if (g.length < 5 || i < 3) return [line(f, f.what)];
    if (done.has(g)) return [];
    done.add(g);
    return [
      line(
        f,
        `${g.length - 3} more like the last: ${g
          .slice(3)
          .map(q => q.at.toFixed(3))
          .sort((a, b) => a - b)
          .join(" ")}`,
      ),
    ];
  });
}
