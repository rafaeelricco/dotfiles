/* From an empty folder to the file that is handed over. */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { ffmpeg, probe, TAGS } from "./ffmpeg.mjs";
import { age, newest, pictureInputs } from "./inputs.mjs";
import { kitOf, SKILL, withPages } from "./page.mjs";

/* A title as a file name that every system takes. */
export const fileName = (title = "film") =>
  (s => (/^(con|prn|aux|nul|com\d|lpt\d|picture|draft|cut|)$/i.test(s) ? `${s} film`.trim() : s))(
    String(title)
      .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 100)
      .replace(/[. ]+$/, ""),
  );
export const finalOf = film => join(film.root, "out", `${fileName(film.title)}.mp4`);

export async function create(dir, { title, size, fps, animatic } = {}) {
  const root = resolve(dir),
    to = join(root, "film.json"),
    [, w, h] = /^(\d+)x(\d+)$/i.exec(size ?? "1920x1080") ?? [];
  if (existsSync(to)) throw new Error(`${root} already holds a film`);
  if (!w || w % 2 || h % 2) throw new Error(`"${size}" is not a size; write it as 1080x1920, both even`);
  if (fps !== undefined && !(fps >= 1 && fps <= 240)) throw new Error(`"${fps}" is not a frame rate`);
  await mkdir(root, { recursive: true });
  await cp(join(SKILL, "assets", animatic ? "animatic" : "starter"), root, { recursive: true, force: false });
  const info = JSON.parse(await readFile(to, "utf8"));
  await writeFile(
    to,
    JSON.stringify({ ...info, title: title ?? basename(root), width: +w, height: +h, fps: fps ?? info.fps }, null, 2)
      + "\n",
  );
  return root;
}

export async function cuesOf(page) {
  const list = await page.ask("cues");
  if (!Array.isArray(list))
    throw new Error(`cues is a list of [second, 'sound', { options }], not ${JSON.stringify(list)}`);
  const bad = list.find(c => !Array.isArray(c) || !Number.isFinite(c[0]) || typeof c[1] !== "string");
  if (bad) throw new Error(`a cue is [second, 'sound', { options }], not ${JSON.stringify(bad)}`);
  return list;
}
/* Writes what the film asks to be heard, as [[second, sound, { options }], ...]. */
export async function cues(film) {
  const list = await withPages(film, 1, {}, ([p]) => cuesOf(p)),
    out = join(film.root, "out", "cues.json");
  await mkdir(join(film.root, "out"), { recursive: true });
  await writeFile(out, `[\n${list.map(c => `  ${JSON.stringify(c)}`).join(",\n")}\n]\n`);
  return { file: out, count: list.length };
}
/* True when the film asks for nothing that can be heard. */
const silent = async film =>
  !(await cues(film)).count
  && ![film.music ?? [], film.voice ?? []].flat().length
  && !existsSync(join(film.root, "sound", "score.py"));
/* A Python tool of a kit, run on this film with the rights of the user. */
const tool = (film, kit, file, ...args) => {
  const r = spawnSync("uv", ["run", "--quiet", join(kit, "sound", file), film.root, ...args], {
    stdio: "inherit",
  });
  if (r.error)
    throw new Error(
      r.error.code === "ENOENT" ? "uv is not installed or not on the PATH; run: film doctor" : r.error.message,
    );
  return !r.status;
};
export const beats = (film, song, bpm) => {
  /* beats.py reads its arguments by place: an empty song keeps the bpm in its own, and means the one in film.json. */
  /* Measuring a song needs nothing of the film, so it never runs a kit that came with the project. */
  if (
    !tool(
      film,
      join(SKILL, "assets", "kit"),
      "beats.py",
      ...(song || bpm ? [song ?? ""] : []),
      ...(bpm ? [String(bpm)] : []),
    )
  )
    throw new Error("the beats were not found");
};
/* The cues, then the mix. False when the film is silent; a sound it had before is then taken away. */
export async function sound(film) {
  if (await silent(film)) {
    for (const f of ["sound.wav", "stems"]) await rm(join(film.root, "out", f), { recursive: true, force: true });
    return false;
  }
  if (!tool(film, kitOf(film.root), "mix.py")) throw new Error("the mixer stopped before it was done");
  return true;
}

export async function combine(film) {
  const [picture, wav] = ["picture.mp4", "sound.wav"].map(f => join(film.root, "out", f)),
    out = finalOf(film);
  if (existsSync(join(film.root, "out", "picture", "incomplete")))
    throw new Error("the picture is incomplete; run render without a range");
  if (!existsSync(picture)) throw new Error("there is no picture yet; run render first");
  const changed = newest(pictureInputs(film));
  if (changed.at > age(picture)) throw new Error(`${changed.f} changed after the picture was drawn; run render`);
  const mute = !existsSync(wav);
  if (mute && !(await silent(film))) throw new Error("there is no sound yet; run sound first");
  const v = probe(picture),
    a = mute ? null : probe(wav),
    long = v.frames / v.fps;
  if (
    v.frames !== Math.round(film.duration * film.fps)
    || v.width !== film.width
    || v.height !== film.height
    || Math.abs(v.fps - film.fps) > 0.01
  )
    throw new Error("the picture does not match film.json; run render");
  if (a && Math.abs(long - a.duration) > 1 / v.fps + 1e-3)
    throw new Error(
      `the picture is ${long.toFixed(3)} s long and the sound ${a.duration.toFixed(3)} s; make both again from the same film.json`,
    );
  await ffmpeg([
    "-i",
    picture,
    ...(mute ? [] : ["-i", wav]),
    "-map",
    "0:v:0",
    "-c:v",
    "copy",
    ...(mute ? [] : ["-map", "1:a:0", "-c:a", "aac", "-b:a", "320k", "-ar", "48000"]),
    "-metadata",
    `title=${film.title ?? ""}`,
    "-movflags",
    "+faststart",
    out,
  ]).done;
  return { file: out, seconds: long, size: (await stat(out)).size };
}

/* The same film in at most `bytes`. Two passes, so quiet scenes leave their share to busy ones. */
export async function squeeze(file, out, bytes) {
  const v = probe(file),
    tmp = await mkdtemp(join(tmpdir(), "film-pass-")),
    voice = v.audio ? Math.min(192e3, (bytes * 8 * 0.12) / v.duration) : 0;
  try {
    for (let room = 0.985, i = 0; i < 4; i++) {
      const rate = Math.floor(((bytes * 8 * room) / v.duration - voice - 4e3) / 1000);
      if (rate < 50) throw new Error(`${v.duration.toFixed(0)} s do not fit in ${(bytes / 1e6).toFixed(0)} MB`);
      const pass = (n, ...rest) =>
        ffmpeg([
          "-i",
          file,
          "-map",
          "0:v:0",
          ...(n === 2 && v.audio ? ["-map", "0:a:0"] : []),
          "-c:v",
          "libx264",
          "-preset",
          "slow",
          "-b:v",
          `${rate}k`,
          "-pix_fmt",
          "yuv420p",
          "-x264-params",
          "aq-mode=3",
          ...TAGS,
          "-pass",
          String(n),
          "-passlogfile",
          join(tmp, "log"),
          ...rest,
        ]).done;
      await pass(1, "-an", "-f", "null", "-");
      await pass(
        2,
        "-c:a",
        "aac",
        "-b:a",
        String(Math.round(voice)),
        "-map_metadata",
        "0",
        "-movflags",
        "+faststart",
        out,
      );
      const { size } = await stat(out);
      if (size <= bytes) return { file: out, size };
      room *= (bytes / size) * 0.99;
    }
    throw new Error(`${out} stays above ${(bytes / 1e6).toFixed(0)} MB`);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}
/* The file to hand over, a small copy when it is larger than `under` megabytes, and the kit beside the film, so the film can still be drawn when the skill has changed. */
export async function deliver(film, under = 29) {
  const full = await combine(film),
    kit = join(film.root, "kit"),
    frozen = existsSync(kit),
    out = join(film.root, "out"),
    stem = `${fileName(film.title)} `;
  for (const f of await readdir(out))
    if (f.startsWith(stem) && /^[\d.]+ MB\.mp4$/.test(f.slice(stem.length)))
      await rm(join(out, f)); /* small copies of an older film */
  if (!frozen)
    await cp(join(SKILL, "assets", "kit"), kit, {
      recursive: true,
      preserveTimestamps: true,
      filter: f => !/__pycache__/.test(f),
    });
  return {
    full,
    small:
      full.size > under * 1e6 ?
        await squeeze(full.file, full.file.replace(/\.mp4$/, ` ${under} MB.mp4`), under * 1e6)
      : null,
    kit,
    frozen,
  };
}
