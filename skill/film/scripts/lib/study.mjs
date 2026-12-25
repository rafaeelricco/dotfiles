/* Measures a video or sound file on this computer with the functions of study.js, so a reference and the film made after it are read by the same code. */
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/* How far a number may be from the style before a viewer feels it. by: a share of the saved number; or: a plain distance, for numbers near 0. */
export const CLOSE = {
  "turns in 10 s": { by: 0.3, or: 0.7 },
  "longest without a turn": { by: 0.5, or: 1 },
  "share still": { by: 0.3, or: 0.1 },
  change: { by: 0.4, or: 0.3 },
  "change at its strongest": { by: 0.4, or: 2 },
  light: { by: 0.25, or: 0.1 },
  colourful: { by: 0.4, or: 0.08 },
  full: { by: 0.4, or: 0.1 },
};
/* What differs, largest first; off is 1 at the limit. Colours are left out, because they belong to the product. */
export function compare(mine, style, limits = CLOSE) {
  const shared = Object.entries(limits).filter(([k]) => Number.isFinite(style[k]) && Number.isFinite(mine[k]));
  if (!shared.length) throw new Error("no comparable measurements in the saved style and video");
  return shared
    .map(([what, { by, or }]) => ({
      what,
      mine: mine[what],
      style: style[what],
      off: Math.abs(mine[what] - style[what]) / Math.max(by * Math.abs(style[what]), or),
    }))
    .filter(q => q.off > 1)
    .sort((a, b) => b.off - a.off);
}

/* How far a rebuilt move may be from the one it was learned from: [exact, similar]. or: a plain distance, by: a share of the original. side: the sign has to stay. Nothing in a place means that it may change freely there.
   Colours, the length of a line, the room it makes and the moment in the film are measured but never compared, because they belong to the film they stand in.
   How much of a frame is neither scene depends on those colours too, so what covers a change is a layer in words, for the eye. */
export const LIKE = {
  "apart s": [
    { or: 0.017, by: 0.15 },
    { or: 0.034, by: 0.5 },
  ],
  "each takes s": [
    { or: 0.05, by: 0.1 },
    { or: 0.1, by: 0.5 },
  ],
  "rises, in line heights": [
    { or: 0.15, by: 0.1 },
    { or: 0.3, by: 0.5, side: true },
  ],
  "from the side, in line heights": [
    { or: 0.15, by: 0.1 },
    { or: 0.3, by: 0.5, side: true },
  ],
  "size at start": [{ or: 0.15 }, { or: 0.35 }],
  "the line starts at size": [{ or: 0.06 }, { or: 0.2 }],
  "sharp at start": [{ or: 0.2 }, { or: 0.4 }],
  "there at start": [{ or: 0.35 }],
  "takes s": [
    { or: 0.067, by: 0.05 },
    { or: 0.1, by: 0.5 },
  ],
  "direction, degrees": [{ or: 15 }, { or: 60 }],
  "one part changes in s": [
    { or: 0.07, by: 0.2 },
    { or: 0.15, by: 0.6 },
  ],
  "moves s": [
    { or: 0.05, by: 0.03 },
    { or: 0.1, by: 0.5 },
  ],
  x: [
    { or: 0.01, by: 0.03 },
    { or: 0.05, by: 0.5, side: true },
  ],
  y: [
    { or: 0.01, by: 0.03 },
    { or: 0.05, by: 0.5, side: true },
  ],
  "size from": [
    { or: 0.01, by: 0.03 },
    { or: 0.1, by: 0.3 },
  ],
  "fastest at": [{ or: 0.12 }, { or: 0.25 }],
  "half way at": [{ or: 0.06 }, { or: 0.15 }],
  "past its end": [{ or: 0.03 }, { or: 0.08 }],
  rises: [
    { or: 0.03, by: 0.3 },
    { or: 0.06, by: 1 },
  ],
  falls: [
    { or: 0.03, by: 0.3 },
    { or: 0.06, by: 1 },
  ],
};
const tonal = q => (q.loudest ? q.loudest.pitch !== "none" : undefined);
/* Only numeric measurements with a limit for this comparison count. A camera or follow path needs S.sum first. */
const measures = (q, at) => Object.keys(LIKE).filter(k => LIKE[k][at] && !Array.isArray(q) && Number.isFinite(q?.[k]));
const guidance = "no comparable measurements; use S.reveal, S.join, S.sound or S.sum(await S.camera(...)) for a path";
/* What of a rebuilt move is not like the original. */
export function unlike(was, mine, close) {
  const at = close === "exact" ? 0 : 1,
    off = [],
    differs = (what, a, b) => {
      if (a !== b) off.push({ what, was: a, mine: b });
    };
  const keys = measures(was, at).filter(k => k !== "apart s" || was.unit === mine?.unit);
  if (!keys.some(k => Number.isFinite(mine?.[k]))) return [{ what: guidance, was: keys, mine: measures(mine, at) }];
  differs("kind", was.kind, mine.kind);
  differs("order", was.order, mine.order);
  differs("has a pitch", tonal(was), tonal(mine));
  if (!at) differs("unit", was.unit, mine.unit);
  if (!at && was.point) {
    const far = mine.point ? Math.hypot(was.point[0] - mine.point[0], was.point[1] - mine.point[1]) : 1;
    if (far > 0.12) off.push({ what: "point", was: was.point, mine: mine.point });
  }
  for (const what of keys) {
    const l = LIKE[what][at],
      a = was[what],
      b = mine[what];
    if (!Number.isFinite(b)) {
      off.push({ what, was: a, mine: b });
      continue;
    }
    const gap = what === "direction, degrees" ? Math.abs(((((a - b) % 360) + 540) % 360) - 180) : Math.abs(a - b),
      room = Math.max(l.or ?? 0, (l.by ?? 0) * Math.abs(a));
    if (gap > room + 1e-9 || (l.side && Math.abs(a) > l.or && a * b <= 0)) off.push({ what, was: a, mine: b });
  }
  return off;
}
/* What borrowed.json leaves open. A move is only borrowed for a film that says what it is about, from a part the user asked for, and for a scene that needs it. */
export function open(list) {
  const out = [],
    take = list.take ?? [];
  if (!list.for?.trim()) out.push('"for" is empty: say what this film is about and for whom');
  if (!take.length) out.push('"take" is empty: name what the user wants from the reference');
  if (!list.moves?.length) out.push('"moves" is empty');
  for (const m of list.moves ?? []) {
    const say = s => out.push(`${m.name ?? "a move without a name"}: ${s}`);
    if (!take.includes(m.kind)) say(`"${m.kind}" is not in "take" (${take.join(", ")})`);
    if (!["exact", "similar"].includes(m.close)) say('"close" has to be exact or similar');
    if (!m.scene) say("no scene of this film uses it");
    if (!measures(m.was, m.close === "exact" ? 0 : 1).length) say(guidance);
    if (
      ["transitions", "effects"].includes(m.kind)
      && !(m.layers?.length && m.layers.every(l => l.theirs?.trim() && l.ours?.trim()))
    )
      say('"layers" has to name each layer as { "theirs", "ours" }');
  }
  return out;
}

/* Runs each expression in a page of its own. The browser of the kit cannot play mp4, so it gets a copy it can, at most `wide` pixels wide; every frame of it can be reached at once. */
export async function study(file, asked, { wide = asked.every(q => q === "--style") ? 480 : 1920 } = {}) {
  if (!existsSync(file)) throw new Error(`no such file: ${file}`);
  const dir = mkdtempSync(join(tmpdir(), "film-study-")),
    copy = join(dir, "v.webm");
  let server, browser;
  try {
    const streams = spawnSync(
        "ffprobe",
        ["-v", "error", "-show_entries", "stream=codec_type,avg_frame_rate", "-of", "csv=p=0", file],
        { encoding: "utf8" },
      ).stdout,
      [, up, down] = /video,(\d+)\/(\d+)/.exec(streams) ?? [],
      picture = up > 0,
      fps = picture ? up / down : 60;
    const r = spawnSync(
      "ffmpeg",
      [
        "-v",
        "error",
        "-y",
        "-i",
        file,
        ...(picture ? [] : ["-f", "lavfi", "-i", "color=black:s=64x36:r=60", "-shortest"]),
        "-vf",
        `scale='min(${wide},iw)':-2`,
        "-c:v",
        "libvpx",
        "-crf",
        "8",
        "-b:v",
        "20M",
        "-g",
        "8",
        "-deadline",
        "realtime",
        "-cpu-used",
        "8",
        "-threads",
        "8",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "libopus",
        "-b:a",
        "256k",
        copy,
      ],
      { encoding: "utf8" },
    );
    if (r.status) throw new Error(`ffmpeg could not read ${file}: ${r.stderr.trim().slice(0, 500)}`);
    const film = readFileSync(copy),
      { chromium } = await import("playwright-core");
    server = createServer((q, s) => {
      if (q.url !== "/v.webm") {
        s.setHeader("content-type", "text/html");
        return s.end('<!DOCTYPE html><body><video src="/v.webm"></video>');
      }
      const [, a, b] = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? "") ?? [],
        from = Number(a ?? 0),
        to = b ? Number(b) : film.length - 1;
      s.writeHead(a ? 206 : 200, {
        "content-type": "video/webm",
        "accept-ranges": "bytes",
        "content-length": to - from + 1,
        ...(a && { "content-range": `bytes ${from}-${to}/${film.length}` }),
      });
      s.end(film.subarray(from, to + 1));
    }).listen(0, "127.0.0.1");
    await new Promise(ok => server.once("listening", ok));
    browser = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
    const code = readFileSync(new URL("../study.js", import.meta.url), "utf8");
    return await Promise.all(
      asked.map(async what => {
        const page = await browser.newPage();
        page.setDefaultTimeout(0);
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        await page.waitForFunction(() => document.querySelector("video").readyState > 1);
        await page.evaluate(code);
        await page.evaluate(async fps => {
          await S.open();
          S.fps = fps;
        }, fps);
        if (what !== "--style") return page.evaluate(`(async () => (${what}))()`);
        await page.evaluate(() => S.style());
        await page.waitForFunction(() => S.state().style || S.state().error, null, { polling: 200 });
        const { style, error } = await page.evaluate(() => S.state());
        if (error) throw new Error(error);
        return style;
      }),
    );
  } finally {
    await browser?.close();
    server?.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
