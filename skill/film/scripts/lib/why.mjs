/* Turns what a page throws into one line that names the maker's own file. */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const code = (dir, name) =>
  existsSync(dir) ?
    readdirSync(dir, { recursive: true })
      .filter(f => /\.m?js$/.test(f))
      .sort()
      .map(f => ({ name: `${name}/${f.replaceAll("\\", "/")}`, text: readFileSync(join(dir, f), "utf8") }))
  : [];
/* A browser does not say where a script it cannot read is broken; node does. */
function syntax(files) {
  for (const { name, text } of files) {
    const r = spawnSync(process.execPath, ["--input-type=module", "--check"], { input: text, encoding: "utf8" });
    if (r.status)
      return `${name}:${/^\[stdin\]:(\d+)/m.exec(r.stderr)?.[1] ?? "?"}: ${/^\w*Error: (.*)$/m.exec(r.stderr)?.[1] ?? "not a script"}`;
  }
}

const TABLES = { PAINTS: "surface", DUST: "cloud", FX: "effect", TRANSITIONS: "transition" };
/* The effect a line of a file belongs to, by the nearest name above it. */
function owner(lines, i) {
  for (let k = i, key; k >= 0; k--) {
    const own =
      /\b(PAINTS|DUST|FX|TRANSITIONS)\.(\w+)\s*=/.exec(lines[k])
      ?? /\b(PAINTS|DUST|FX|TRANSITIONS)\[['"](\w+)['"]\]\s*=/.exec(lines[k]);
    if (own) return `the ${TABLES[own[1]]} "${own[2]}"`;
    key ??= /^ {2}(\w+): /.exec(lines[k])?.[1];
    const table = /^(?:export )?const (\w+) = \{/.exec(lines[k])?.[1];
    if (table) return key && TABLES[table] ? `the ${TABLES[table]} "${key}"` : "a shader";
  }
  return "a shader";
}
/* three.js prints the lines around a fault. The file that holds the most of them is where it was written. */
export function shaderFault(text, files) {
  const what =
      /ERROR: \d+:\d+: (.*)/.exec(text)?.[1]?.trim()
      ?? text
        .split("\n")
        .find(l => /error/i.test(l) && !/Shader Error/.test(l))
        ?.trim()
      ?? "it does not link",
    near = [...text.matchAll(/^([> ]) \d+: (.*)$/gm)]
      .map(([, m, s]) => ({ bad: m === ">", s: s.trim() }))
      .filter(l => l.s.length > 1),
    bad = near.find(l => l.bad)?.s;
  let best;
  if (bad)
    for (const f of files) {
      const lines = f.text.split("\n");
      lines.forEach((l, i) => {
        if (!l.includes(bad)) return;
        const around = lines.slice(Math.max(0, i - 7), i + 7).join("\n"),
          n = near.filter(q => around.includes(q.s)).length;
        if (!best || n > best.n) best = { n, at: `${f.name}:${i + 1}`, who: owner(lines, i) };
      });
    }
  const word = /'([^']+)'/.exec(what)?.[1],
    k = Math.max(0, bad?.indexOf(word ?? "") ?? 0),
    piece = bad && (bad.length < 160 ? bad : `...${bad.slice(Math.max(0, k - 60), k + 80)}...`);
  return `${best ? `${best.at}: ${best.who}` : "a shader"} does not compile: ${what}${piece ? `\n    ${piece}` : ""}`;
}

/* stack: what the page threw. lost: files it asked for that are not there. */
export function why(stack, { src, kit, lost = [] }) {
  const mine = code(src, "src"),
    files = [...mine, ...code(kit, "kit")];
  if (stack.includes("Shader Error")) return shaderFault(stack, files);
  const gone = lost.length ? `; not found: ${lost.join(", ")}` : "",
    say = stack
      .split(/\n\s+at /)[0]
      .replace(/^(page\.\w+: |Uncaught |\(in promise\) )*/, "")
      .replace(/^\w*Error: /, "")
      .trim();
  const name = /export named '(\w+)'/.exec(say)?.[1];
  if (name) {
    const f = mine.find(q => new RegExp(`import[^;]*\\b${name}\\b`).test(q.text));
    return `${f ? `${f.name}:${f.text.slice(0, f.text.search(new RegExp(`\\b${name}\\b`))).split("\n").length}: ` : ""}${say}`;
  }
  if (/^\w*SyntaxError/.test(stack.replace(/^page\.\w+: /, "")) || /dynamically imported module/.test(say))
    return syntax(mine) ?? (lost.length ? `not found: ${lost.join(", ")}` : say);
  if (say.startsWith("src/film.js") || say.startsWith("the film in src/")) return say;
  const at = [...stack.matchAll(/127\.0\.0\.1:\d+\/((?:src|kit)\/[^\s:?)]+)[^\s:)]*:(\d+):\d+/g)].map(([, f, l]) => ({
      f,
      l,
    })),
    own = at.find(p => p.f.startsWith("src/")) ?? at[0];
  return `${own ? `${own.f}:${own.l}: ` : ""}${say}${own && at[0] !== own ? ` (inside ${at[0].f}:${at[0].l})` : ""}${gone}`;
}
