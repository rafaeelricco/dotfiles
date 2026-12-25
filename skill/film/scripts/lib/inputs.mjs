import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { kitOf } from "./page.mjs";

export const age = f => (existsSync(f) ? statSync(f).mtimeMs : 0);
const within = path =>
  !existsSync(path) ? []
  : statSync(path).isFile() ? [path]
  : readdirSync(path, { recursive: true, withFileTypes: true })
      .filter(e => e.isFile() && !/__pycache__/.test(e.parentPath))
      .map(e => join(e.parentPath, e.name));
/* The file that was changed last, of all files in these paths. */
export const newest = paths =>
  paths
    .flatMap(within)
    .map(f => ({ f, at: age(f) }))
    .reduce((m, q) => (q.at > m.at ? q : m), { at: 0 });

export function pictureInputs(film) {
  const P = f => join(film.root, ...f.split("/")),
    kit = kitOf(film.root),
    named = list => list.map(q => P(String(q.file ?? q)));
  return [
    ...["src", "film.json", "times.json"].map(P),
    ...named([film.fonts ?? [], ...[film.pictures, film.data, film.clips].map(o => Object.values(o ?? {}))].flat()),
    ...within(kit).filter(f => f.endsWith(".js")),
  ];
}
