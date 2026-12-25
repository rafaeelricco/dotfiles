/* What is wrong with the sound of a film, told from its samples. */
import { spawn } from "node:child_process";
import { text } from "./ffmpeg.mjs";

const RATE = 48000;
export const HEAR = {
  loud: [
    -20, -11,
  ] /* LUFS. Players bring films to about -14: far under it one has to turn up, far over it only the punch is lost */,
  peak: -1 /* dB true peak. Compression for the web adds up to 1 dB, and over 0 it crackles */,
  silent: -60 /* dBFS over a twentieth of a second. Rooms and laptop fans are louder */,
  gap: 1.5 /* seconds of silence in the middle. A stop before a big moment takes at most one */,
  hole: 0.12 /* seconds. A silence that short between two loud moments is a lost piece, not a pause */,
  frames: 1.5 /* a hit later or earlier than this against its cue is seen as late or early */,
  onset: 6 /* dB a hit must rise within 10 ms to be heard as one */,
};

/* All samples as one Float32Array of left, right, left, right. */
export async function samples(file) {
  const p = spawn(
      "ffmpeg",
      ["-v", "error", "-i", file, "-map", "0:a:0", "-f", "f32le", "-ac", "2", "-ar", String(RATE), "-"],
      { stdio: ["ignore", "pipe", "pipe"] },
    ),
    parts = [];
  let err = "";
  p.stderr.on("data", d => {
    err += d;
  });
  for await (const c of p.stdout) parts.push(c);
  const b = Buffer.concat(parts);
  if (!b.length) throw new Error(`ffmpeg could not read the sound of ${file}: ${err.trim().slice(0, 300)}`);
  return new Float32Array(b.buffer, b.byteOffset, b.byteLength >> 2);
}
export function loudness(file) {
  const { err } = text("ffmpeg", [
      "-hide_banner",
      "-nostats",
      "-i",
      file,
      "-map",
      "0:a:0",
      "-af",
      "ebur128=peak=true:framelog=quiet",
      "-f",
      "null",
      "-",
    ]),
    read = name =>
      Number(new RegExp(`${name}:\\s+(-?[\\d.]+|-inf)`).exec(err.slice(err.lastIndexOf("Summary:")))?.[1] ?? NaN);
  return { lufs: read("I"), peak: read("Peak") };
}
const db = x => 20 * Math.log10(Math.max(x, 1e-9));
/* Level of every step of the sound, in dBFS. */
const levels = (x, step) =>
  Float32Array.from({ length: Math.floor(x.length / 2 / step) }, (_, i) => {
    let s = 0;
    for (let j = i * step * 2; j < (i + 1) * step * 2; j++) s += x[j] * x[j];
    return db(Math.sqrt(s / (step * 2)));
  });
/* Places where the wave is cut flat: equal samples at its top that it reaches in one big step. */
export function clipped(x) {
  const at = [];
  for (let c = 0; c < 2; c++)
    for (let i = c + 2, n = 1; i < x.length; i += 2) {
      if (x[i] === x[i - 2] && Math.abs(x[i]) > 0.3) {
        n++;
        continue;
      }
      if (n > 3) {
        const a = i - 2 * (n + 1),
          top = Math.abs(x[i - 2]);
        if (Math.abs(x[a]) < top - 0.01 && Math.abs(x[i]) < top - 0.01) at.push(i / 2 / RATE);
      }
      n = 1;
    }
  return at.sort((a, b) => a - b);
}

/* How sharply the sound rises at each millisecond, in dB, in the band where it rises most: low, middle or high. */
export function rises(x, from, to) {
  const a = Math.max(0, Math.round((from - 0.05) * RATE)),
    n = Math.min(x.length / 2, Math.round((to + 0.05) * RATE)) - a,
    E = [0, 1, 2].map(() => new Float32Array(Math.floor(n / 48)));
  let l = 0,
    m = 0;
  for (let i = 0; i < E[0].length * 48; i++) {
    const v = (x[(a + i) * 2] + x[(a + i) * 2 + 1]) / 2;
    l += 0.026 * (v - l);
    m += 0.23 * (v - m);
    const k = Math.floor(i / 48);
    E[0][k] += l * l;
    E[1][k] += (m - l) ** 2;
    E[2][k] += (v - m) ** 2;
  }
  const mean = (e, i, j) => {
    let s = 0;
    for (let k = Math.max(0, i); k < Math.min(e.length, j); k++) s += e[k];
    return s / (48 * (j - i));
  };
  return {
    at: i => a / RATE + i / 1000,
    rise: Float32Array.from(E[0], (_, i) =>
      Math.max(
        ...E.map(e => {
          const now = mean(e, i, i + 10);
          return now < 1e-6 ? 0 : 10 * Math.log10(now / (mean(e, i - 25, i - 2) + 1e-8));
        }),
      ),
    ),
  };
}
/* Where the hit of a cue is in the sound: seconds away from the cue, 0 when it is there, null when there is none within a tenth of a second. */
export function hit(x, t, near) {
  const { at, rise } = rises(x, t - 0.12, t + 0.12);
  let best = 0,
    lag = null;
  for (let i = 0; i < rise.length; i++) {
    const d = at(i) - t;
    if (Math.abs(d) <= near && rise[i] >= HEAR.onset) return 0;
    if (Math.abs(d) <= 0.1 && rise[i] > best) {
      best = rise[i];
      lag = d;
    }
  }
  return best >= 1.5 * HEAR.onset ? lag : null;
}

/* cues: { t, name } of those that land in one instant. stem is the file with the effects alone; music has hits of its own, so without the stem a late cue is only a guess and does not stop. */
export async function listen(file, { cues = [], fps = 60, stem } = {}) {
  const x = await samples(file),
    long = x.length / 2 / RATE,
    { lufs, peak } = loudness(file),
    out = [],
    add = (at, what, over, stop, to = at) => out.push({ at, to, what, over, stop });
  if (!(lufs > -69)) {
    add(0, "the sound is silent", 9, true);
    return { findings: out, lufs, peak, long };
  }
  if (lufs < HEAR.loud[0]) add(0, `quiet: ${lufs} LUFS`, HEAR.loud[0] - lufs, false);
  if (lufs > HEAR.loud[1]) add(0, `loud: ${lufs} LUFS`, lufs - HEAR.loud[1], false);
  const flat = clipped(x);
  if (flat.length > 2) add(flat[0], `clipped in ${flat.length} places`, flat.length, true, flat.at(-1));
  if (peak > HEAR.peak) add(0, `peaks at ${peak} dB; leave ${HEAR.peak}`, peak - HEAR.peak + 1, peak > 0);
  const L = levels(x, RATE / 20),
    quiet = [];
  for (let i = 0; i < L.length; i++)
    if (L[i] < HEAR.silent) {
      let z = i;
      while (z < L.length && L[z] < HEAR.silent) z++;
      quiet.push([i / 20, z / 20]);
      i = z;
    }
  for (const [a, z] of quiet)
    if (a > 0 && z < L.length / 20 - 0.05 && z - a > HEAR.gap)
      add(a, `silent for ${(z - a).toFixed(1)} s`, (z - a) / HEAR.gap, false, z);
  const F = levels(x, RATE / 500);
  for (let i = 5; i < F.length; i++)
    if (F[i] < -80) {
      let z = i;
      while (z < F.length && F[z] < -80) z++;
      const s = (z - i) / 500,
        top = (a, b) => Math.max(...F.subarray(Math.max(0, a), b));
      if (s >= 0.004 && s <= HEAR.hole && z < F.length && top(i - 5, i) > -40 && top(z, z + 5) > -40)
        add(i / 500, `a hole of ${Math.round(s * 1000)} ms in the sound`, 5, true, z / 500);
      i = z;
    }
  if (F.at(-2) > -40) add(long, "the sound is cut off at the end", 3, false);
  const own = stem && cues.length ? await samples(stem) : x;
  for (const c of cues.filter(c => c.t >= 0 && c.t < long)) {
    const d = hit(own, c.t, HEAR.frames / fps);
    if (d === null) add(c.t, `nothing is heard for the cue ${c.name}`, 1, false);
    else if (d)
      add(
        c.t,
        `${c.name} is heard ${Math.round(Math.abs(d) * 1000)} ms ${d > 0 ? "after" : "before"} its cue`,
        (Math.abs(d) * fps) / HEAR.frames,
        Boolean(stem),
      );
  }
  return { findings: out, lufs, peak, long };
}
