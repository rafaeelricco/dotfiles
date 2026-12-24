#!/usr/bin/env node
/* The film command. Run it with no arguments for the list. */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { check, lines } from "./lib/check.mjs";
import { cut } from "./lib/cut.mjs";
import { doctor } from "./lib/doctor.mjs";
import { font } from "./lib/font.mjs";
import { list, print } from "./lib/list.mjs";
import { beats, combine, create, cues, deliver, sound } from "./lib/make.mjs";
import { kitOf, project } from "./lib/page.mjs";
import { pieces } from "./lib/pieces.mjs";
import { look, render } from "./lib/render.mjs";
import { sheet } from "./lib/sheet.mjs";
import { compare, open, study, unlike } from "./lib/study.mjs";

/* An option as a number, at least `least`. Nothing when it was not given. */
const N = (o, name, least = -Infinity) => {
  if (o[name] === undefined) return;
  const n = Number(o[name]);
  if (!o[name].trim() || !(n >= least))
    throw new Error(`--${name} ${o[name]} is not a number${least > -Infinity ? ` of ${least} or more` : ""}`);
  return n;
};
const whole = (o, name) => {
  const n = N(o, name, 1);
  if (n % 1) throw new Error(`--${name} ${n} is not a whole number`);
  return n;
};
const tiles = o => ({ name: o.name, cols: whole(o, "cols"), w: whole(o, "w"), per: whole(o, "per") });
const say = (...s) => console.log(s.filter(Boolean).join("  ")),
  span = f => `${f.from.toFixed(3)}-${f.to.toFixed(3)}`,
  MB = n => `${(n / 1e6).toFixed(1)} MB`;
const COMMANDS = {
  new: [
    "new <dir> [--title t] [--size WxH] [--fps n]",
    "a new film to start from: six seconds that show how the parts are used",
    async ([dir], o) => say(await create(dir, { title: o.title, size: o.size, fps: N(o, "fps") })),
  ],
  list: [
    "list [kind]",
    "what the kit offers, with the numbers each part takes",
    ([kind]) => {
      const r = list(kitOf("."), kind);
      say(print(r));
      if (r.missing.length) throw new Error(`\nno comment above: ${r.missing.join(", ")}`);
    },
  ],
  look: [
    "look <dir> <1.2,3 | from:to:fps> [--name n] [--cols n] [--w px] [--per n] [--fast]",
    "stills from the film, tiled and marked with their time",
    async ([dir, when], o) => {
      const { files, pace } = await look(await project(dir), when, { ...tiles(o), fast: o.fast });
      for (const f of files) say(f.file, span(f), `up to ${f.samples} samples`);
      say(pace.text);
      for (const s of pace.slow) say(s);
    },
  ],
  render: [
    "render <dir> [--from s --to s] [--all] [--parts n] [--draft]",
    "the picture as video, without sound. Only the seconds that changed are drawn again; a range or --all draws them in any case, --draft makes a quick small copy",
    async ([dir], o) => {
      const film = await project(dir),
        range = { from: N(o, "from"), to: N(o, "to"), parts: whole(o, "parts") },
        r =
          o.draft ?
            await render(film, { ...range, draft: true })
          : await pieces(film, {
              ...range,
              all: o.all,
              tell: (n, of) => {
                if (n % 10 === 0 && n < of) say(`${n} of ${of} seconds drawn`);
              },
            });
      if (o.draft) say(r.file, `${r.frames} frames in ${r.seconds} s`);
      else
        say(
          r.file ?? "out/picture.mp4 was not made",
          `drew ${r.drawn} of ${r.of} seconds in ${r.seconds} s`,
          r.drawn && `about ${r.samples} samples a frame`,
          r.missing && `${r.missing} other seconds are missing or out of date; run render without a range`,
        );
      say(r.pace.text);
      for (const s of r.pace.slow) say(s);
    },
  ],
  beats: [
    "beats <dir> [song] [--bpm n]",
    "the beats, bars, drops and loudness of the song film.json names under music, or of another one, to out/beats.json. Give bpm when the tempo comes out at half or double",
    async ([dir, song], o) => beats(await project(dir), song, N(o, "bpm", 20)),
  ],
  cues: [
    "cues <dir>",
    "writes out/cues.json, what the film asks to be heard",
    async ([dir]) => {
      const r = await cues(await project(dir));
      say(r.file, `${r.count} cues`);
    },
  ],
  sound: [
    "sound <dir>",
    "the cues, then the whole mix, to out/sound.wav",
    async ([dir]) => {
      if (!(await sound(await project(dir))))
        say("the film is silent: it has no cues, no sound/score.py, and no music or voice in film.json");
    },
  ],
  join: [
    "join <dir>",
    "picture and sound together, to out/<title>.mp4",
    async ([dir]) => {
      const r = await combine(await project(dir));
      say(r.file, `${r.seconds.toFixed(3)} s`, MB(r.size));
    },
  ],
  check: [
    "check <dir | video>",
    "what people keep missing, worst first. Exit code 1 when something has to be fixed",
    async ([target]) => {
      const r = await check(target);
      say(r.file, r.facts);
      for (const l of lines(r.findings)) say(l);
      if (!r.findings.length) say("nothing found");
      if (r.findings.some(f => f.stop)) process.exitCode = 1;
    },
  ],
  sheet: [
    "sheet <video> <1.2,3 | from:to[:fps]> [--name n] [--cols n] [--w px] [--per n]",
    "contact sheets from any video file, each frame with its time and its change; red jumps, blue is the same as the one before. Without fps, every frame",
    async ([video, when], o) => {
      for (const f of await sheet(video, when, tiles(o)))
        say(
          f.file,
          span(f),
          f.jumps.length && `jumps ${f.jumps.join(" ")}`,
          f.same.length && `same ${f.same.join(" ")}`,
        );
    },
  ],
  cut: [
    "cut <dir>",
    "cuts a recording by edit.json to out/cut.mp4, and gives every word its new time in out/words.json",
    ([dir]) => {
      const p = cut(dir);
      say(
        `${p.parts.length} parts, ${p.seconds.toFixed(3)} s\nstays: ${p.words.map(w => w.word).join(" ")}\ngone:  ${p.gone.join(" ")}`,
      );
    },
  ],
  study: [
    'study <file> ["S.camera(10, 30)" ...] [--style] [--near saved.json]',
    "measures any video or sound file with the functions that scripts/study.js names at its top. --style gives the numbers of its whole look, --near what differs from a saved one, largest first",
    async ([file, ...asked], o) => {
      if (!asked.length && !o.style && !o.near)
        throw new Error('say what to measure, such as "S.camera(10, 30)" or --style');
      if (asked.length)
        for (const [i, r] of (await study(file, asked)).entries()) say(`${asked[i]}\n${JSON.stringify(r)}`);
      if (o.style || o.near) {
        const saved = o.near && JSON.parse(readFileSync(o.near, "utf8")),
          [mine] = await study(file, ["--style"]);
        say(JSON.stringify(mine));
        if (saved)
          say(
            compare(mine, saved)
              .map(q => `${q.off.toFixed(1)}x the limit  ${q.what}: ${q.mine}, the style has ${q.style}`)
              .join("\n") || "close to the style in every number",
          );
      }
    },
  ],
  like: [
    "like <borrowed.json> [video]",
    "compares every rebuilt move with the one it was learned from, by the limits for exact or similar. Without a video it only says what the list leaves open. Exit code 1 when something is open or not like the original",
    async ([file, video]) => {
      const list = JSON.parse(readFileSync(file, "utf8")),
        left = open(list);
      if (left.length) throw new Error(left.join("\n"));
      if (!video) return say(`${list.moves.length} moves for: ${list.for}`);
      const todo = list.moves.filter(m => m.mine),
        got =
          todo.length ?
            await study(
              video,
              todo.map(m => m.mine),
            )
          : [];
      for (const m of list.moves) {
        const mine = got[todo.indexOf(m)],
          off = mine && unlike(m.was, mine, m.close);
        if (!off || off.length) process.exitCode = 1;
        say(
          !off ? "?  "
          : off.length ? "NO "
          : "ok ",
          m.name,
          m.close,
          !off && 'not measured: "mine" is empty',
        );
        for (const q of off ?? []) say(`      ${q.what}: was ${JSON.stringify(q.was)}, is ${JSON.stringify(q.mine)}`);
        for (const l of m.layers ?? []) say(`      look: ${l.theirs} -> ${l.ours}`);
      }
    },
  ],
  heard: [
    "heard <video> <words.json> [--model base.en] [--fetch]",
    "writes down the words that can be understood in the finished sound and compares them with those that should be said. Exit code 1 when one is missing, changed or added. --fetch downloads the model",
    ([file, words], o) => {
      const r = spawnSync(
        "uv",
        [
          "run",
          "--quiet",
          fileURLToPath(new URL("lib/heard.py", import.meta.url)),
          file,
          words,
          ...(o.model ? ["--model", o.model] : []),
          ...(o.fetch ? ["--fetch"] : []),
        ],
        { stdio: "inherit" },
      );
      if (r.error) throw r.error;
      process.exitCode = r.status;
    },
  ],
  export: [
    "export <dir> [--under 29]",
    "joins, adds a copy under that many megabytes when the film is larger, and freezes the kit in the project",
    async ([dir], o) => {
      const r = await deliver(await project(dir), N(o, "under", 0.1));
      say(r.full.file, MB(r.full.size));
      if (r.small) say(r.small.file, MB(r.small.size));
      say(r.kit, r.frozen ? "the film already had its own kit" : "the kit of today, which this film uses from now on");
    },
  ],
  font: [
    'font <dir> "Family Name" [400,700,400i] [--subset latin,cyrillic]',
    "fetches an open font with its licence from Fontsource and adds it to film.json",
    async ([dir, family, weights], o) => {
      const r = await font(await project(dir), family, weights, o.subset);
      say(`${r.family}, ${r.license}`);
      for (const f of r.files) say(f);
    },
  ],
  doctor: [
    "doctor",
    "whether everything is there, and the one command that adds what is not",
    async () => {
      const all = await doctor();
      for (const c of all) say(c.ok ? "ok " : "NO ", c.what, !c.ok && c.fix && `run: ${c.fix}`);
      if (all.some(c => !c.ok)) process.exitCode = 1;
    },
  ],
};
/* Every option stands in the line that shows how a command is used; those with a value name it there. */
const optionsOf = use =>
  Object.fromEntries(
    [...use.matchAll(/--(\w+)( [^\]\s-])?/g)].map(([, name, value]) => [name, { type: value ? "string" : "boolean" }]),
  );
const least = use => use.replace(/\[[^\]]*\]/g, "").match(/<[^>]*>|"[^"]*"/g)?.length ?? 0;

const [name, ...rest] = process.argv.slice(2),
  command = COMMANDS[name];
if (!command) {
  say(
    Object.values(COMMANDS)
      .map(([use, what]) => `film ${use}\n    ${what}`)
      .join("\n"),
  );
  process.exit(name && name !== "help" && name !== "--help" ? 1 : 0);
}
try {
  const [use, , run] = command,
    { positionals, values } = parseArgs({ args: rest, options: optionsOf(use), allowPositionals: true });
  if (positionals.length < least(use)) throw new Error(`use: film ${use}`);
  await run(positionals, values);
  process.exit();
} catch (e) {
  console.error(e.message.replace(/ To specify a positional argument[\s\S]*/, ""));
  process.exit(1);
}
