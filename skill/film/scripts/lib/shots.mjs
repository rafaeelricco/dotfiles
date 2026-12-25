/* Reads one or more videos shot by shot: where they cut, how long a shot lasts, its light and colours, how its camera moves, and what the videos have in common. */
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { basename, extname, join, resolve } from "node:path";
import { ffmpeg, probe } from "./ffmpeg.mjs";
import { pagesOf } from "./render.mjs";
import { sheet } from "./sheet.mjs";
import { CLOSE, compare, study } from "./study.mjs";
import { pixels, stamps } from "./video.mjs";

const W = 96,
  BINS = 6,
  two = q => +q.toFixed(2),
  hex = c => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join(""),
  luma = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
/* The value below which the share p of a list lies. */
export const share = (list, p) => {
  const s = [...list].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
};
const usual = list => share(list, 0.5);

/* How many of a picture's pixels fall into each of 216 colours, as shares. */
const spread = b => {
  const h = new Float32Array(BINS ** 3),
    bin = v => Math.min(BINS - 1, Math.floor((v * BINS) / 256));
  for (let i = 0; i < b.length; i += 3) h[(bin(b[i]) * BINS + bin(b[i + 1])) * BINS + bin(b[i + 2])]++;
  return h.map(v => (v * 3) / b.length);
};
const apart = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / 2;
const differ = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
};
/* The numbers of the frames that begin a new shot. A cut stands out from the changes around it and changes the picture for good; a flash comes back to where it was. Slow fades between shots are not found. */
export function cutsOf(frames) {
  const D = frames.map((f, i) => (i ? differ(f, frames[i - 1]) : 0)),
    H = frames.map(spread),
    out = [];
  for (let i = 1; i < frames.length; i++) {
    const near = [-4, -3, -2, -1, 1, 2, 3, 4].map(k => D[i + k]).filter(d => d !== undefined);
    if (D[i] < 6 || D[i] < 3 * usual(near) + 3 || D[i] < Math.max(D[i - 1], D[i + 1] ?? 0)) continue;
    const before = Math.max(out.at(-1) ?? 0, i - 3),
      after = Math.min(frames.length - 1, i + 3),
      back = differ(frames[before], frames[after]) < 0.4 * D[i] && apart(H[before], H[after]) < 0.25;
    if (back || (apart(H[i - 1], H[i]) < 0.12 && D[i] < 18)) continue;
    if (i - (out.at(-1) ?? -9) > 2) out.push(i);
  }
  return out;
}
/* The part of the picture that is not a black bar, as [top, bottom] rows. */
function bars(frames, h) {
  const dark = y =>
    frames.every(f => {
      for (let i = y * W * 3; i < (y + 1) * W * 3; i++) if (f[i] > 24) return false;
      return true;
    });
  let a = 0,
    b = h;
  while (a < h / 3 && dark(a)) a++;
  while (b > (h * 2) / 3 && dark(b - 1)) b--;
  return a + h - b > 2 ? [a, b] : [0, h];
}
/* Light and colour of a few pictures together. */
export function toneOf(list) {
  const px = [];
  for (const b of list) for (let i = 0; i < b.length; i += 3) px.push([b[i], b[i + 1], b[i + 2]]);
  px.sort((a, b) => luma(...a) - luma(...b));
  const n = px.length,
    L = p => luma(...px[Math.min(n - 1, Math.floor(p * n))]),
    mean = part => [0, 1, 2].map(i => part.reduce((s, q) => s + q[i], 0) / part.length),
    votes = new Map();
  for (const q of px) {
    const key = q.map(v => v >> 5).join(),
      e = votes.get(key) ?? [0, 0, 0, 0];
    votes.set(key, [e[0] + 1, e[1] + q[0], e[2] + q[1], e[3] + q[2]]);
  }
  const colours = [];
  for (const e of [...votes.values()].sort((a, b) => b[0] - a[0])) {
    const q = [1, 2, 3].map(i => e[i] / e[0]),
      near = colours.find(o => o.q.reduce((s, v, i) => s + Math.abs(v - q[i]), 0) < 60);
    if (near) near.n += e[0];
    else if (colours.length < 6) colours.push({ q, n: e[0] });
  }
  return {
    light: two(L(0.5)),
    darkest: two(L(0.05)),
    brightest: two(L(0.95)),
    colourful: two(px.reduce((s, q) => s + Math.max(...q) - Math.min(...q), 0) / n / 255),
    shadows: hex(mean(px.slice(0, Math.ceil(n / 5)))),
    highlights: hex(mean(px.slice(-Math.ceil(n / 5)))),
    colours: colours.filter(o => o.n / n > 0.03).map(o => [hex(o.q), two(o.n / n)]),
  };
}

/* A camera path of S.camera in words and numbers. Shares of the frame a second; zoom is the growth of the picture a second. */
export function moveOf(path, fps) {
  const s = (path.length - 1) / fps;
  if (s < 0.2) return { kind: "too short to say", sure: 0 };
  const [, x, y, z] = path.at(-1),
    sure = usual(path.slice(1).map(q => q[4])),
    zoom = z ** (1 / s) - 1,
    side = x / s,
    rise = y / s;
  /* What is left when a smooth path is taken away: the tremble of a hand. */
  const w = Math.max(2, Math.round(fps / 4)),
    off = path.map((q, i) => {
      const part = path.slice(Math.max(0, i - w), i + w + 1);
      return Math.hypot(...[1, 2].map(k => q[k] - part.reduce((m, p) => m + p[k], 0) / part.length));
    }),
    shake = usual(off.slice(w, -w).length ? off.slice(w, -w) : off);
  const kinds = [
    [Math.abs(zoom) / 0.02, zoom > 0 ? "in" : "out"],
    [Math.abs(side) / 0.03, side > 0 ? "to the left" : "to the right"],
    [Math.abs(rise) / 0.03, rise > 0 ? "up" : "down"],
  ]
    .filter(([k]) => k > 1)
    .sort((a, b) => b[0] - a[0])
    .map(([, name]) => name);
  return {
    kind:
      sure < 0.4 ? "not clear"
      : kinds.length ? kinds.slice(0, 2).join(" and ")
      : "still",
    "grows a second": two(zoom),
    "sideways a second": two(side),
    "upwards a second": two(rise),
    shake: +shake.toFixed(4),
    sure: two(sure),
  };
}
/* Runs in the page: the camera of every shot. Long shots are read in steps, because a slow move needs few pictures. */
const cameras = (list, fps) =>
  `(async () => { const all = [], was = S.fps; for (const [a, b] of ${JSON.stringify(list)}) { const step = Math.max(1, Math.floor((b - a) / 48)); S.fps = ${fps} / step; const k = Math.ceil(a / step); all.push([S.fps, await S.camera(k, Math.max(k + 1, Math.floor((b - 0.5) / step - 0.5)))]) } S.fps = was; return all })()`;

/* Where in a shot to look: three times, or once a second in a long one, because some films change everything without a cut. Shares of its length. */
export const looks = seconds => {
  const n = Math.min(24, Math.max(3, Math.round(seconds)));
  return Array.from({ length: n }, (_, i) => 0.15 + (0.7 * i) / (n - 1));
};
/* One video, shot by shot. pace adds the numbers of S.style that say how much and how often the picture changes. */
export async function shots(file, { camera = true, pace = false } = {}) {
  const path = resolve(file);
  if (!existsSync(path)) throw new Error(`no such video: ${path}`);
  const v = probe(path);
  if (!v.width) throw new Error(`${path} has no picture`);
  const h = Math.max(2, Math.round((W * v.height) / v.width)),
    T = stamps(path),
    frames = [];
  for await (const b of pixels(path, `scale=${W}:${h}:flags=area:in_color_matrix=${v.matrix},format=rgb24`, W * h * 3))
    frames.push(b);
  if (frames.length < 2) throw new Error(`${path} has only one picture`);
  const [top, bottom] = bars(
      frames.filter((_, i) => i % Math.max(1, Math.round(frames.length / 60)) === 0),
      h,
    ),
    fps = (frames.length - 1) / (T[frames.length - 1] - T[0]),
    starts = [0, ...cutsOf(frames)],
    list = starts.map((a, i) => [a, starts[i + 1] ?? frames.length]),
    asked = [camera && cameras(list, fps), pace && "--style"].filter(Boolean),
    got = asked.length ? await study(path, asked, { wide: 640 }) : [],
    moves = camera ? got[0] : [],
    style = pace && got.at(-1);
  return {
    file: basename(path),
    seconds: two(frames.length / fps),
    fps: two(fps),
    shape: two((v.width / v.height) * (h / (bottom - top))),
    bars: top + h - bottom > 0,
    ...(style && { pace: Object.fromEntries(PACE.map(k => [k, style[k]])) }),
    shots: list.map(([a, b], i) => {
      const some = looks((b - a) / fps).map(p => frames[Math.min(b - 1, a + Math.floor(p * (b - a)))]);
      return {
        n: i + 1,
        from: two(a / fps),
        to: two(b / fps),
        seconds: two((b - a) / fps),
        ...toneOf(some.map(f => f.subarray(top * W * 3, bottom * W * 3))),
        ...(moves[i] && { camera: moveOf(moves[i][1], moves[i][0]) }),
      };
    }),
  };
}

/* What S.style says about pace. Its light and colours are left out, because each shot has its own. */
const PACE = Object.keys(CLOSE).filter(k => !["light", "colourful"].includes(k));
/* How far a video may be from a look before it shows, as in study.mjs. */
export const LOOK = {
  ...Object.fromEntries(PACE.map(k => [k, CLOSE[k]])),
  "shot length": { by: 0.4, or: 0.5 },
  light: { by: 0.25, or: 0.08 },
  darkest: { by: 0.3, or: 0.05 },
  brightest: { by: 0.2, or: 0.1 },
  colourful: { by: 0.35, or: 0.06 },
  "shadows, warm": { by: 0, or: 0.08 },
  "highlights, warm": { by: 0, or: 0.08 },
  "shadows, green": { by: 0, or: 0.05 },
  "highlights, green": { by: 0, or: 0.05 },
  "share with a still camera": { by: 0.3, or: 0.25 },
};
const part = (c, i) => parseInt(c.slice(1 + 2 * i, 3 + 2 * i), 16) / 255,
  /* Red minus blue, -1 to 1: above 0 is warm, below is cold. */
  warm = c => part(c, 0) - part(c, 2),
  /* Green minus the middle of the two others: above 0 is green, below is magenta. */
  green = c => part(c, 1) - (part(c, 0) + part(c, 2)) / 2;
/* The shots whose camera can be read. None when they are less than half of a film: where the things in the picture change shape, as in motion graphics, the few that seem clear say nothing. */
const clear = L => {
  const seen = L.filter(s => s.camera?.sure >= 0.4),
    long = q => q.reduce((s, v) => s + v.seconds, 0);
  return long(seen) >= long(L) / 2 ? seen : [];
};
/* The usual numbers of one video. A long shot counts as much as a short one. */
export function numbers({ shots: L, pace }) {
  const of = f => two(usual(L.map(f))),
    seen = clear(L);
  return {
    ...pace,
    "shot length": of(s => s.seconds),
    light: of(s => s.light),
    darkest: of(s => s.darkest),
    brightest: of(s => s.brightest),
    colourful: of(s => s.colourful),
    "shadows, warm": of(s => warm(s.shadows)),
    "highlights, warm": of(s => warm(s.highlights)),
    "shadows, green": of(s => green(s.shadows)),
    "highlights, green": of(s => green(s.highlights)),
    ...(seen.length && {
      "share with a still camera": two(seen.filter(s => s.camera.kind === "still").length / seen.length),
    }),
  };
}
/* What several videos have in common. A number is shared when every video lies within the limit around the middle one. */
export function together(videos) {
  const all = videos.map(numbers),
    out = {};
  for (const [name, { by, or }] of Object.entries(LOOK)) {
    const L = all.map(q => q[name]).filter(Number.isFinite);
    if (!L.length) continue;
    const mid = usual(L);
    out[name] = {
      usual: mid,
      from: Math.min(...L),
      to: Math.max(...L),
      shared: L.length === videos.length && L.every(q => Math.abs(q - mid) <= Math.max(or, by * Math.abs(mid)) + 1e-9),
    };
  }
  return out;
}
/* The colours of all videos together, largest first: { colour, share, videos: in how many it is }. Every video weighs the same. */
export function palette(videos) {
  const out = [];
  videos.forEach((v, n) => {
    const all = v.shots.reduce((s, q) => s + q.seconds, 0);
    for (const q of v.shots)
      for (const [c, k] of q.colours) {
        const rgb = [0, 1, 2].map(i => part(c, i) * 255),
          w = (k * q.seconds) / all / videos.length,
          near = out.find(o => o.q.reduce((s, x, i) => s + Math.abs(x - rgb[i]), 0) < 60);
        if (!near) out.push({ q: rgb, share: w, seen: new Set([n]) });
        else {
          near.q = near.q.map((x, i) => (x * near.share + rgb[i] * w) / (near.share + w));
          near.share += w;
          near.seen.add(n);
        }
      }
  });
  return out
    .sort((a, b) => b.share - a.share)
    .slice(0, 8)
    .map(o => ({ colour: hex(o.q), share: two(o.share), videos: o.seen.size }));
}
/* How often each camera move comes and how fast it usually is, commonest first. */
export function movesOf(videos) {
  const L = videos.flatMap(v => clear(v.shots).map(s => s.camera)),
    kinds = Map.groupBy(L, c => c.kind);
  return [...kinds]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([kind, q]) => ({
      kind,
      share: two(q.length / L.length),
      "grows a second": two(usual(q.map(c => c["grows a second"]))),
      "crosses a second": two(usual(q.map(c => Math.hypot(c["sideways a second"], c["upwards a second"])))),
      "by hand": two(q.filter(byHand).length / q.length),
    }));
}
/* Where a video leaves a look that was saved in look.json, largest first. */
export const leaves = (video, look) =>
  compare(
    numbers(video),
    Object.fromEntries(
      Object.entries(look.together)
        .filter(([, q]) => q.shared)
        .map(([k, q]) => [k, q.usual]),
    ),
    LOOK,
  );

const row = cells => `| ${cells.join(" | ")} |`,
  grid = (head, rows) => [row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n"),
  colours = L => L.map(([c, k]) => `${c} ${Math.round(k * 100)}%`).join(", ");
const byHand = c => c.shake > 0.0015,
  camera = c =>
    !c ? "?"
    : c.sure < 0.4 ? c.kind
    : `${c.kind}${Math.abs(c["grows a second"]) > 0.02 ? `, size ${c["grows a second"] > 0 ? "+" : ""}${Math.round(c["grows a second"] * 100)}%/s` : ""}${byHand(c) ? ", by hand" : ""}`;
/* The first version of style.md: every number the computer can take, and an empty place for each one only an eye can judge. */
export function words({ videos, together: all, palette: P, moves }) {
  const one = videos.length === 1;
  return `# Style

Measured numbers come from \`film study\`. Cells with a question mark are judged by eye from the sheets: fill them in and keep the ~ that marks an estimate.

## The rule for every shot

? Five to eight sentences with numbers that a new scene can follow, taken from the tables below.

## ${one ? "In numbers" : "What the videos share"}

${grid(
  ["", "usual", "from", "to", ...(one ? [] : ["shared"])],
  Object.entries(all).map(([k, q]) => [k, q.usual, q.from, q.to, ...(one ? [] : [q.shared ? "yes" : "no"])]),
)}

Light runs from 0 (black) to 1 (white). Warm is red minus blue: above 0 is warm, below is cold. Green is green minus the other two: below 0 is magenta. A turn is a cut, or a move that changes most of the picture; change is how far a pixel goes in a tenth of a second, 0 to 255; full is the share of the picture that is not ground.

### Colours

${grid(
  ["colour", "share", ...(one ? [] : ["in videos"])],
  P.map(q => [q.colour, `${Math.round(q.share * 100)}%`, ...(one ? [] : [`${q.videos} of ${videos.length}`])]),
)}

### Camera

${
  moves.length ?
    grid(
      ["move", "of the shots", "size a second", "frame crossed a second", "by hand"],
      moves.map(q => [
        q.kind,
        `${Math.round(q.share * 100)}%`,
        `${q["grows a second"] > 0 ? "+" : ""}${Math.round(q["grows a second"] * 100)}%`,
        `${Math.round(q["crosses a second"] * 100)}%`,
        `${Math.round(q["by hand"] * 100)}%`,
      ]),
    )
  : "It cannot be read, because the pictures change in themselves, as in motion graphics. ? Judge from the sheets what moves, and how."
}

## Patterns

- Light: ? where it comes from, how hard it is, what it leaves dark
- Framing: ? where the subject stands, how much room it has, what is in front of it
- Camera: ? which move goes with which kind of moment
- Cuts: ? on what they fall
- Never seen: ?

${videos
  .map(
    v => `## ${v.file}

${v.seconds} s, ${v.shots.length} shots, ${v.fps} pictures a second, shape ${v.shape}:1${v.bars ? " inside black bars" : ""}

${grid(
  [
    "shot",
    "from",
    "s",
    "camera",
    "light",
    "shadows",
    "highlights",
    "colours",
    "lens",
    "height",
    "framing",
    "light from",
  ],
  v.shots.map(s => [
    s.n,
    s.from,
    s.seconds,
    camera(s.camera),
    `${s.light} (${s.darkest} to ${s.brightest})`,
    s.shadows,
    s.highlights,
    colours(s.colours),
    "~? mm",
    "~? m",
    "~?",
    "~?",
  ]),
)}`,
  )
  .join("\n\n")}
`;
}

/* Clean pictures to know a style by, four or one of each video, spread over its length and kept away from cuts. Named by the number of the video and the second. Black bars are cut off. */
async function stills(files, videos, dir) {
  const count = Math.max(4, files.length),
    out = [];
  await mkdir(dir, { recursive: true });
  for (const [i, f] of files.entries()) {
    const v = videos[i],
      { matrix } = probe(resolve(f)),
      n = Math.ceil((count - i) / files.length);
    for (let k = 0; k < n; k++) {
      const t = ((k + 0.5) / n) * v.seconds,
        s = v.shots.find(q => t < q.to) ?? v.shots.at(-1),
        at = Math.min(s.to - 0.2 * s.seconds, Math.max(s.from + 0.2 * s.seconds, t)).toFixed(2),
        to = join(dir, `${i + 1} ${at}.jpg`),
        crop = v.bars ? `crop=iw:min(ih\\,iw/${v.shape}),` : "";
      await ffmpeg([
        ...["-ss", at, "-i", resolve(f), "-frames:v", "1", "-vf"],
        `${crop}scale=720:-2:in_color_matrix=${matrix}:out_color_matrix=bt601:out_range=pc,format=yuvj420p`,
        ...["-q:v", "3", "-update", "1", to],
      ]).done;
      out.push(to);
    }
  }
  return out;
}
/* Reads the videos and writes style.md, look.json, sheets/ with three pictures of every shot or one a second, and stills/ for the catalog. */
export async function learn(files, dir) {
  const to = resolve(dir),
    note = join(to, "style.md");
  if (existsSync(note))
    throw new Error(`${note} is already there, with what was judged by eye; name another folder with --out`);
  const videos = [];
  for (const three of pagesOf(files, 3)) videos.push(...(await Promise.all(three.map(f => shots(f, { pace: true })))));
  const look = { videos, together: together(videos), palette: palette(videos), moves: movesOf(videos) },
    sheets = [];
  await mkdir(to, { recursive: true });
  for (const [i, f] of files.entries()) {
    const T = videos[i].shots.flatMap(s => looks(s.seconds).map(p => (s.from + p * s.seconds).toFixed(3)));
    sheets.push(
      ...(await sheet(f, T.join(), {
        cols: 6,
        w: 320,
        per: 36,
        dir: join(to, "sheets"),
        name: `${i + 1} ${basename(f, extname(f))}`,
      })),
    );
  }
  await stills(files, videos, join(to, "stills"));
  await writeFile(join(to, "look.json"), JSON.stringify(look, null, 1) + "\n");
  await writeFile(note, words(look));
  return { note, look, sheets: sheets.map(s => s.file) };
}
