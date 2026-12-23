/* Fetches an open font from the npm packages of Fontsource, with its licence, and names it in film.json. */
import { exec } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { alone } from "./queue.mjs";

/* The files of a .tgz as { path: bytes }. */
export function unpack(tgz) {
  const b = gunzipSync(tgz),
    out = {},
    word = (a, n) => b.toString("utf8", a, a + n).split("\0")[0];
  for (let at = 0; at + 512 <= b.length && b[at];) {
    const size = parseInt(word(at + 124, 12), 8) || 0,
      path = [word(at + 345, 155), word(at, 100)].filter(Boolean).join("/");
    if ("0\0".includes(String.fromCharCode(b[at + 156])))
      out[path.replace(/^[^/]+\//, "")] = b.subarray(at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}
/* A package as { path: bytes }, or null when there is none of that name. Every call has a folder of its own, so several can run at once. */
async function fetchPackage(name) {
  const dir = await mkdtemp(join(tmpdir(), "film-font-"));
  try {
    const words = await new Promise(ok =>
      exec(`npm pack ${name} --loglevel=error`, { cwd: dir }, (e, out, err) => ok(e ? err || e.message : "")),
    );
    if (/E404|404 Not Found/.test(words)) return null;
    if (words)
      throw new Error(
        `npm could not fetch ${name}: ${words
          .replace(/npm (error|ERR!) ?/g, "")
          .trim()
          .split("\n")
          .slice(0, 2)
          .join(" ")}`,
      );
    return unpack(
      await readFile(
        join(
          dir,
          (await readdir(dir)).find(f => f.endsWith(".tgz")),
        ),
      ),
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/* The files to take from a package: [{ from, weight, style }]. weights: '400,700,400i', or nothing for all of a variable font. */
export function wanted(files, weights, subsets = ["latin", "latin-ext"]) {
  const info = JSON.parse(files["metadata.json"]),
    { id } = info,
    has = f => files[`files/${f}`],
    parts = subsets.filter(s => info.subsets.includes(s));
  if (!parts.length) throw new Error(`${info.family} has no ${subsets.join(", ")}; it has ${info.subsets.join(", ")}`);
  if (info.variable && !weights) {
    const { min, max } = info.variable.wght ?? { min: 400, max: 400 },
      axis = info.variable.wght ? "wght" : "standard";
    return {
      info,
      take: parts
        .map(s => ({ from: `${id}-${s}-${axis}-normal.woff2`, weight: `${min} ${max}`, style: "normal" }))
        .filter(f => has(f.from)),
    };
  }
  const asked =
      weights ? weights.split(",").map(w => w.trim()) : [400, 700].filter(w => info.weights.includes(w)).map(String),
    list = asked.length ? asked : [String(info.weights[0])];
  const bad = list.find(
    w =>
      !/^\d+i?$/.test(w) || !info.weights.includes(parseInt(w)) || (w.endsWith("i") && !info.styles.includes("italic")),
  );
  if (bad)
    throw new Error(
      `${info.family} has no weight ${bad}; it has ${info.weights.join(", ")}${info.styles.includes("italic") ? ", each also as italic, such as 400i" : ""}`,
    );
  return {
    info,
    take: list
      .flatMap(w =>
        parts.flatMap(s =>
          ["woff2", "woff"].map(kind => ({
            from: `${id}-${s}-${parseInt(w)}-${w.endsWith("i") ? "italic" : "normal"}.${kind}`,
            weight: String(parseInt(w)),
            style: w.endsWith("i") ? "italic" : "normal",
          })),
        ),
      )
      .filter(f => has(f.from)),
  };
}

/* A variable font covers every weight in one file. Asked for single weights it takes those, as woff2 for the page and as woff for letters with thickness, which cannot be read from the others. */
export async function font(film, family, weights, subset) {
  const id = String(family ?? "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!id) throw new Error('name the font, for example: film font <dir> "Space Grotesk"');
  const files =
    (weights ? null : await fetchPackage(`@fontsource-variable/${id}`)) ?? (await fetchPackage(`@fontsource/${id}`));
  if (!files) throw new Error(`Fontsource has no "${family}"; look for its name on fontsource.org`);
  const { info, take } = wanted(files, weights, subset?.split(",")),
    dir = join(film.root, "assets", "fonts"),
    to = join(film.root, "film.json");
  if (!take.length) throw new Error(`the package of ${info.family} does not hold the files it should`);
  await mkdir(dir, { recursive: true });
  for (const f of take) await writeFile(join(dir, f.from), files[`files/${f.from}`]);
  await writeFile(
    join(dir, `${id}-LICENSE.txt`),
    files.LICENSE
      ?? files["LICENSE.txt"]
      ?? `${info.license?.type ?? ""} ${info.license?.url ?? ""}\n${info.license?.attribution ?? ""}\n`,
  );
  const fresh = take
    .filter(f => f.from.endsWith(".woff2"))
    .map(f => ({
      family: info.family,
      file: `assets/fonts/${f.from}`,
      weight: f.weight,
      ...(f.style === "italic" && { style: "italic" }),
    }));
  await alone(
    `${to}.busy`,
    `${to} is being changed by another program; if there is none, delete ${to}.busy`,
    async () => {
      const json = JSON.parse(await readFile(to, "utf8"));
      json.fonts = [...(json.fonts ?? []).filter(f => !fresh.some(q => q.file === f.file)), ...fresh];
      await writeFile(to, JSON.stringify(json, null, 2) + "\n");
    },
    5000,
  );
  return {
    family: info.family,
    license: info.license?.type ?? "see its licence file",
    files: [...take.map(f => f.from), `${id}-LICENSE.txt`].map(f => `assets/fonts/${f}`),
  };
}
