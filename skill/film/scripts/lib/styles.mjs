/* The catalog of styles: one folder for each in ~/film-styles, all in the same form, so that they can be listed, compared and seen side by side. */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { cp, mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { LOOK, movesOf, palette, shots, together } from "./shots.mjs";
import { CLOSE } from "./study.mjs";
import { page } from "./shelf.mjs";

export const HOME = join(homedir(), "film-styles");
/* What a style may hold. card.json is written by keep: { is, tags, from: [links], kept: day }. */
export const FORM = ["style.md", "look.json", "style.json", "borrowed.json", "moves.js", "sheets", "stills"];
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const json = file => {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    throw new Error(`${basename(file)} cannot be read: ${e.message}`);
  }
};
/* How many places of a style.md still wait for an eye. */
export const blanks = text => text.match(/(?<=^|[\s~|])\?(?=\s|$)/gm)?.length ?? 0;
const pictures = dir =>
  existsSync(dir) ?
    readdirSync(dir)
      .filter(f => /^[^.].*\.jpg$/i.test(f))
      .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
  : [];

/* One style as it lies in its folder, with everything that is wrong with it in `faults`. */
export function read(dir) {
  const s = { name: basename(dir), dir, is: "", tags: [], from: [], faults: [] },
    get = file => {
      if (!existsSync(join(dir, file))) return;
      try {
        return json(join(dir, file));
      } catch (e) {
        s.faults.push(e.message);
      }
    },
    card = get("card.json"),
    note = join(dir, "style.md");
  if (!card) s.faults.push("card.json is missing");
  else {
    const texts = list => (Array.isArray(list) ? list.filter(q => typeof q === "string") : []);
    Object.assign(s, {
      is: String(card.is ?? "").trim(),
      tags: texts(card.tags),
      from: texts(card.from),
      kept: card.kept,
    });
    if (!s.is) s.faults.push('card.json: "is" is empty');
    if (!s.tags.length) s.faults.push('card.json: "tags" is empty');
  }
  if (!existsSync(note)) s.faults.push("style.md is missing");
  else {
    const n = blanks(readFileSync(note, "utf8"));
    if (n) s.faults.push(`style.md has ${n} ? to fill in`);
  }
  s.look = get("look.json");
  if (s.look && !(s.look.together && s.look.palette && s.look.moves && s.look.videos)) {
    s.faults.push("look.json is not from film study");
    delete s.look;
  }
  const pace = get("style.json");
  if (pace !== undefined) {
    if (Object.keys(CLOSE).some(k => Number.isFinite(pace?.[k]))) s.pace = pace;
    else s.faults.push("style.json needs measurements from S.style");
  }
  const moves = get("borrowed.json")?.moves;
  s.moves = Array.isArray(moves) ? moves : [];
  if (!s.look && !s.pace && !s.moves.length)
    s.faults.push("it holds no numbers: supply look.json, style.json or moves in borrowed.json");
  s.stills = pictures(join(dir, "stills"));
  s.sheets = pictures(join(dir, "sheets"));
  return s;
}
/* All styles by name, or those in which every word is found in the name, the line or the tags. */
export function styles(at = HOME, words = []) {
  const root = resolve(at);
  if (!existsSync(root)) return [];
  return readdirSync(root)
    .filter(f => !f.startsWith(".") && statSync(join(root, f)).isDirectory())
    .sort()
    .map(f => read(join(root, f)))
    .filter(s => {
      const text = [s.name, s.is, ...s.tags].join(" ").toLowerCase();
      return words.every(w => text.includes(w.toLowerCase()));
    });
}

/* Puts a style into the catalog from the folder film study wrote, with single files beside it when they lie elsewhere. The product it was learned for stays out. */
export async function keep(name, paths, { is, tags, from, at = HOME } = {}) {
  const root = resolve(at),
    to = join(root, name),
    wrong = [],
    found = new Map();
  if (!NAME.test(name)) throw new Error(`"${name}" cannot be a name: use small letters, digits and -`);
  if (existsSync(to)) throw new Error(`${to} is already there; change it in place, or choose another name`);
  for (const p of paths.map(q => resolve(q))) {
    if (!existsSync(p)) throw new Error(`no such file or folder: ${p}`);
    const list =
      statSync(p).isDirectory() && !FORM.includes(basename(p)) ? FORM.map(f => join(p, f)).filter(existsSync) : [p];
    if (!list.length) wrong.push(`${p} holds nothing of a style (${FORM.join(", ")})`);
    for (const f of list) {
      const b = basename(f);
      if (!FORM.includes(b)) wrong.push(`${f} is not part of a style (${FORM.join(", ")})`);
      else if (found.has(b) && found.get(b) !== f) wrong.push(`two of ${b}: ${found.get(b)} and ${f}`);
      else found.set(b, f);
    }
  }
  const links = (from ?? "").split(/\s+/).filter(Boolean),
    card = {
      is: is?.trim() ?? "",
      tags: [
        ...new Set(
          (tags ?? "")
            .split(",")
            .map(t => t.trim().toLowerCase())
            .filter(Boolean),
        ),
      ],
      from: links,
      kept: new Date().toLocaleDateString("sv"),
    };
  for (const l of links) if (!/^https?:\/\//.test(l)) wrong.push(`--from takes links, and ${l} is none`);
  if (wrong.length) throw new Error(wrong.join("\n"));
  await mkdir(root, { recursive: true });
  /* Made aside and moved in whole, so that a style is never there by half. */
  const aside = await mkdtemp(join(root, ".keep-"));
  try {
    for (const [b, f] of found)
      if (b !== "borrowed.json") await cp(f, join(aside, b), { recursive: true });
      else {
        const { for: _, ...list } = json(f),
          moves = (list.moves ?? []).map(({ scene, mine, layers, ...m }) => ({
            ...m,
            ...(layers && { layers: layers.map(({ ours, ...l }) => l) }),
          }));
        await writeFile(join(aside, b), JSON.stringify({ ...list, moves }, null, 1) + "\n");
      }
    await writeFile(join(aside, "card.json"), JSON.stringify(card, null, 1) + "\n");
    const { faults } = read(aside);
    if (faults.length) throw new Error(faults.join("\n"));
    await rename(aside, to);
  } finally {
    await rm(aside, { recursive: true, force: true });
  }
  return { style: read(to), page: await shelf(root) };
}

const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
/* How far two palettes lie apart, 0 to 1: each colour goes to the nearest of the other side, large ones count more. */
export function coloursApart(a, b) {
  const way = (A, B) => {
    const all = A.reduce((s, q) => s + q.share, 0);
    return A.reduce((s, q) => {
      const c = rgb(q.colour);
      return (
        s
        + (q.share / all) * Math.min(...B.map(o => Math.hypot(...rgb(o.colour).map((v, i) => v - c[i])) / Math.sqrt(3)))
      );
    }, 0);
  };
  return (way(a, b) + way(b, a)) / 2;
}
/* How far two mixes of camera moves lie apart: the share of the shots that would have to move otherwise. */
export const movesApart = (a, b) =>
  [...new Set([...a, ...b].map(q => q.kind))].reduce((s, k) => {
    const of = L => L.find(q => q.kind === k)?.share ?? 0;
    return s + Math.abs(of(a) - of(b));
  }, 0) / 2;

/* A look beside a saved one: how far apart in each number, where 1 is the limit at which a viewer feels it. A number the videos of the style do not share counts half, and none counts more than four times, so that one odd number does not decide. */
export function distance(mine, style) {
  const list = [];
  for (const [what, { by, or }] of Object.entries(LOOK)) {
    const a = mine.together[what],
      b = style.together[what];
    if (a && b)
      list.push({
        what,
        mine: a.usual,
        style: b.usual,
        weight: b.shared ? 1 : 0.5,
        off: Math.abs(a.usual - b.usual) / Math.max(by * Math.abs(b.usual), or),
      });
  }
  if (mine.palette.length && style.palette.length)
    list.push({ what: "colours", weight: 1, off: coloursApart(mine.palette, style.palette) / 0.08 });
  if (mine.moves.length && style.moves.length)
    list.push({ what: "camera moves", weight: 1, off: movesApart(mine.moves, style.moves) / 0.3 });
  const all = list.reduce((s, q) => s + q.weight, 0);
  return {
    off: list.reduce((s, q) => s + q.weight * Math.min(4, q.off), 0) / all,
    within: list.filter(q => q.off <= 1).length,
    of: list.length,
    apart: list.filter(q => q.off > 1).sort((a, b) => b.off - a.off),
  };
}
/* The styles by how near they are to a video, or to another style of the catalog. Those without look.json cannot be compared and stand in `without`. */
export async function like(target, list) {
  const own = list.find(s => s.name === target);
  if (own && !own.look) throw new Error(`${target} has no look.json to compare`);
  const v = own ? null : await shots(target, { pace: true }),
    mine = own?.look ?? { together: together([v]), palette: palette([v]), moves: movesOf([v]) },
    rest = list.filter(s => s !== own);
  return {
    near: rest
      .filter(s => s.look)
      .map(s => ({ name: s.name, is: s.is, ...distance(mine, s.look) }))
      .sort((a, b) => a.off - b.off),
    without: rest.filter(s => !s.look).map(s => s.name),
  };
}

/* What stands beside a style in the list and on the page. */
export function brief(s) {
  const L = s.look,
    n = L?.together["shot length"]?.usual,
    turns = L ? L.together["turns in 10 s"]?.usual : s.pace?.["turns in 10 s"],
    all = f => L.videos.reduce((q, v) => q + f(v), 0);
  return {
    /* Films that turn without cutting have a few very long shots and some tiny ones, so the usual length of a shot would mislead. */
    pace:
      !L && turns !== undefined ? `${turns.toFixed(1)} turns in 10 s`
      : turns !== undefined ?
        `${turns.toFixed(1)} turns and ${((10 * all(v => v.shots.length - 1)) / all(v => v.seconds)).toFixed(1)} cuts in 10 s`
      : n === undefined ? ""
      : `shots of ${n} s`,
    camera: (L?.moves ?? [])
      .slice(0, 2)
      .map(q => `${Math.round(q.share * 100)}% ${q.kind}`)
      .join(", "),
    colours: L?.palette ?? [],
    videos: L ? `${L.videos.length} video${L.videos.length > 1 ? "s" : ""}` : "",
    moves: s.moves.length ? `${s.moves.length} move${s.moves.length > 1 ? "s" : ""}` : "",
  };
}
/* Writes the page of the whole catalog, index.html, and gives its path. */
export async function shelf(at = HOME) {
  const file = join(resolve(at), "index.html"),
    mark = '<meta name="generator" content="film styles">';
  if (existsSync(file) && !readFileSync(file, "utf8").includes(mark))
    throw new Error(`${file} was not made by film styles and stays as it is`);
  if (!existsSync(resolve(at))) throw new Error(`no styles yet in ${resolve(at)}`);
  await writeFile(
    file,
    page(
      styles(at).map(s => ({ ...s, brief: brief(s) })),
      mark,
    ),
  );
  return file;
}
