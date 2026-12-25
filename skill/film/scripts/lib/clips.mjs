import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ffmpeg, probe } from "./ffmpeg.mjs";

/* Turns each clip named in film.json into numbered pictures, once per version of the file and height of the film. from and to cut it; the rest of the film then counts from its new start. */
export async function clips(film) {
  const list = Object.entries(film.clips ?? {}).map(([name, c]) => [name, typeof c === "string" ? { file: c } : c]),
    home = join(film.root, "out", "clips"),
    done = {};
  /* The folder of a clip is cleared before it is made again, so it has to lie in out/clips. */
  for (const [name] of list)
    if (/^\.{0,2}$|[\\/]/.test(name))
      throw new Error(`"${name}" cannot be the name of a clip in film.json; write it without / or \\`);
  await mkdir(home, { recursive: true });
  if ((await realpath(home)) !== join(await realpath(film.root), "out", "clips"))
    throw new Error(`${home} is a link that leads out of its place; put a real folder there`);
  for (const [name, { file, from = 0, to, fps = film.fps }] of list) {
    const src = join(film.root, file);
    if (!existsSync(src)) throw new Error(`film.json names the clip ${file}, but it is not there`);
    const p = probe(src),
      h = Math.min(p.height, film.height * 1.5),
      key = JSON.stringify([file, (await stat(src)).mtimeMs, from, to, fps, h, p.matrix]),
      dir = join("out", "clips", name),
      out = join(film.root, dir),
      mark = join(out, "made.json");
    if ((await readFile(mark, "utf8").catch(() => "")) !== key) {
      await rm(out, { recursive: true, force: true });
      await mkdir(out, { recursive: true });
      await ffmpeg([
        ...(from ? ["-ss", String(from)] : []),
        ...(to ? ["-to", String(to)] : []),
        "-i",
        src,
        "-vf",
        `fps=${fps},scale=-2:${Math.round(h / 2) * 2}:in_color_matrix=${p.matrix}:out_color_matrix=bt601:out_range=full`,
        "-q:v",
        "2",
        join(out, "%05d.jpg"),
      ]).done;
      await writeFile(mark, key);
    }
    const frames = (await readdir(out)).filter(f => f.endsWith(".jpg")).length;
    done[name] = {
      dir: dir.replaceAll("\\", "/"),
      frames,
      fps,
      width: Math.round((p.width * h) / p.height),
      height: Math.round(h),
      seconds: frames / fps,
    };
  }
  return done;
}
