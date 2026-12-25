/* What the kit offers, read from its source, so the list is never older than the code. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

/* Where each kind lives and how it is called. A kind without a table lists what its file exports. */
const KINDS = {
  surfaces: { file: "paint.js", table: "PAINTS", call: "g.paint(name, { c, k })" },
  clouds: {
    file: "paint.js",
    table: "DUST",
    call: "g.dust(name, dust(n, (i) => ({ a: [x, y, z, size], b, s: [four rnd] })), { c, k })",
  },
  effects: { file: "fx.js", table: "FX", call: "g.fx(name, { c, k })" },
  transitions: { file: "transitions.js", table: "TRANSITIONS", call: "g.transition(name, p, first, second, { c, k })" },
  in: { file: "type.js", table: "IN", call: "say(g, t, layout(text), { in: name })" },
  out: { file: "type.js", table: "OUT", call: "say(g, t, layout(text), { out: name, until })" },
  rooms: { file: "world.js", table: "ROOMS", call: "world(stage, { light: (t) => ROOMS.name(t) })" },
  materials: { file: "face.js", table: "FACE", call: "face(g, name, draw, { k, c })" },
  words: { file: "type.js" },
  lines: { file: "phrases.js" },
  camera: { file: "camera.js" },
  interface: { file: "ui.js" },
  solids: { file: "world.js" },
  footage: { file: "footage.js" },
  animatic: { file: "animatic.js" },
  plan: { file: "shots.js", call: "a film drawn from shots.json; its form stands at the top of the file" },
  sounds: { file: "sound/fx.py", call: "cues: [[second, 'whoosh.soft', { gain, pan, pitch, seed, ...options }]]" },
  music: { file: "sound/music.py", call: "m.name([(second, kind), ...]) in sound/score.py" },
};

/* The end of the text, template or comment that starts at i, or i when none does. */
const past = (s, i) => {
  if (s.startsWith("/*", i)) return s.indexOf("*/", i) + 2;
  if (s.startsWith("//", i)) return s.indexOf("\n", i);
  if (!"'\"`".includes(s[i])) return i;
  for (let k = i + 1; k < s.length; k++) {
    if (s[k] === "\\") k++;
    else if (s[k] === s[i]) return k + 1;
    else if (s[i] === "`" && s.startsWith("${", k)) k = shut(s, k + 1) - 1;
  }
  throw new Error("a text in the kit never ends");
};
/* The place behind the bracket that closes the one at i. */
const shut = (s, i) => {
  for (let k = i, deep = 0; k < s.length;) {
    const e = past(s, k);
    if (e > k) {
      k = e;
      continue;
    }
    if ("([{".includes(s[k])) deep++;
    if (")]}".includes(s[k]) && !--deep) return k + 1;
    k++;
  }
  throw new Error("a bracket in the kit never closes");
};
const tidy = s => s.replace(/\s+/g, " ").trim();

/* The entries of an object: name, the comment right above, and the code. */
export function table(src, name) {
  const at = src.search(new RegExp(`^export const ${name} = \\{`, "m")),
    out = [];
  if (at < 0) throw new Error(`${name} is not where the list looks for it`);
  for (let k = src.indexOf("{", at) + 1, note = ""; ;) {
    if (/[\s,]/.test(src[k])) {
      k++;
      continue;
    }
    if (src[k] === "}") return out;
    const e = past(src, k);
    if (src[k] === "/") {
      note = tidy(src.slice(k + 2, e - 2));
      k = e;
      continue;
    }
    const from = k,
      key = /^['"]?([\w$]+)/.exec(src.slice(k, k + 80))[1];
    while (src[k] !== "," && src[k] !== "}") {
      const q = past(src, k);
      k =
        q > k ? q
        : "([{".includes(src[k]) ? shut(src, k)
        : k + 1;
    }
    out.push({ name: key, note, code: src.slice(src.indexOf(":", from) + 1, k).trim() });
    note = "";
  }
}
/* What a file exports: name, the comment right above, and what a call takes. */
export function exported(src) {
  return [...src.matchAll(/^export (?:const|(?:async )?function) (\w+)/gm)].map(m => {
    const note = /\/\*((?:(?!\*\/)[\s\S])*)\*\/[ \t]*\r?\n$/.exec(src.slice(0, m.index))?.[1] ?? "",
      k = m.index + m[0].length + src.slice(m.index + m[0].length).search(/[({]/),
      piece = src.startsWith("piece((", k - 5),
      bare = /^\s*=\s*(\w+)\s*=>/.exec(src.slice(m.index + m[0].length))?.[1]; // one name without brackets
    const takes =
      bare ? `(${bare})`
      : src[k] === "{" ?
        `: ${table(src, m[1])
          .map(e => e.name)
          .join(" ")}`
      : piece ? tidy(src.slice(k + 1, shut(src, k + 1))).replace("(g, t, c", "(g, t")
      : tidy(src.slice(k, shut(src, k)));
    return { name: m[1], note: tidy(note), takes };
  });
}
/* The functions of a Python file: name, its first words, and what a call takes. */
export const defined = src =>
  [...src.matchAll(/^def ([a-z]\w*)\((.*)\):\r?\n(?: {4}"""([\s\S]*?)""")?/gm)].map(([, name, takes, note = ""]) => ({
    name,
    note: tidy(note),
    takes: `(${takes})`,
  }));
const block = (src, name) => {
  const at = src.search(new RegExp(`^${name} = [{(]`, "m"));
  return src.slice(at, shut(src, src.slice(at).search(/[{(]/) + at));
};

/* Where in its sound each effect lands: hit, last, peak, end or rise. */
export const landings = kit =>
  Object.fromEntries(
    [...block(readFileSync(join(kit, "sound", "fx.py"), "utf8"), "NATURE").matchAll(/'([\w.]+)': \([^']*'(\w+)'/g)].map(
      ([, name, how]) => [name, how],
    ),
  );

const LANDS = {
  hit: "on its first contact",
  last: "on its strongest contact",
  peak: "at its loudest",
  end: "where it stops",
  rise: "half way up",
};
const readers = {
  transitions: src => {
    const usual = Object.fromEntries(table(src, "USUAL").map(e => [e.name, e.code])),
      pace = Object.fromEntries(table(src, "PACE").map(e => [e.name, /([\d.]+)\]$/.exec(e.code)?.[1]]));
    return table(src, "TRANSITIONS").map(e => ({
      ...e,
      note: e.note && `${e.note}. Usual k ${usual[e.name] ?? "none"}, ${pace[e.name] ?? "?"} s`,
    }));
  },
  sounds: (src, kit) => {
    const lands = landings(kit),
      kinds = Object.fromEntries(
        [...block(src, "KINDS").matchAll(/'(\w+)': \(([^)]*)\)/g)].map(([, n, list]) => [
          n,
          [...list.matchAll(/'(\w+)'/g)].map(m => m[1]),
        ]),
      );
    return defined(src)
      .filter(f => lands[f.name])
      .map(f => ({
        ...f,
        name: kinds[f.name] ? kinds[f.name].map(k => `${f.name}.${k}`).join(" ") : f.name,
        note: f.note && `${f.note} Lands ${LANDS[lands[f.name]]}.`,
        takes: f.takes.replace(/kind='\w+'(, )?/, ""),
      }));
  },
  music: src => {
    const styles = block(src, "STYLES").match(/\w+/g);
    return defined(src)
      .filter(f => styles.includes(f.name))
      .map(f => ({ ...f, takes: f.takes.replace("(m, ", "(") }));
  },
};
const read = (kit, kind) => {
  const { file, table: name } = KINDS[kind],
    src = readFileSync(join(kit, ...file.split("/")), "utf8"),
    tables = Object.values(KINDS).map(k => k.table);
  return (
    readers[kind] ? readers[kind](src, kit)
    : name ? table(src, name)
    : exported(src).filter(e => !tables.includes(e.name))
  );
};

/* Every entry of one kind, or of all. missing names those that have no comment. */
export function list(kit, only) {
  if (only && !KINDS[only]) throw new Error(`the kit has no ${only}; there are: ${Object.keys(KINDS).join(" ")}`);
  const kinds = (only ? [only] : Object.keys(KINDS)).map(kind => ({ kind, ...KINDS[kind], entries: read(kit, kind) }));
  return {
    kinds,
    missing: kinds.flatMap(k =>
      k.entries.filter(e => !e.note).map(e => `${k.file} ${k.table ? `${k.table}.` : ""}${e.name}`),
    ),
  };
}
export const print = ({ kinds }) =>
  kinds
    .map(({ kind, file, call, entries }) =>
      [
        `${kind}  ${call ? `${call}   ` : ""}${file}`,
        ...entries.map(e => `  ${e.name}${e.takes ?? ""}${e.takes ? "\n      " : "  "}${e.note || "NO COMMENT"}`),
      ].join("\n"),
    )
    .join("\n\n");
