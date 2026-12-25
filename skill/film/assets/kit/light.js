/* How light changes over time. Each function takes seconds and returns a number, 1 for the light at rest, unless it says otherwise.
   Use the number in grade(t) as exposure, or as the hdr or a of one thing: grade: (t) => ({ exposure: tube(t - 2) }). */
import { clamp, lerp, ramp, smooth, wob, rnd } from "./math.js";

/* A bulb that warms up after the switch: level 0 to 1, and its colour from deep red to its own warm white. */
export const bulb = (t, { time = 0.5, warm = "#ffe0b8" } = {}) => {
  const h = t <= 0 ? 0 : 1 - Math.exp((-3 * t) / time);
  return { level: h ** 2.6, fill: ramp(["#2a0403", "#87290b", "#d1885a", warm], h) };
};
/* A light that is switched on and whose contact bounces: on, nearly off, on again, all within a tenth of a second. */
export const flick = t =>
  t <= 0 ? 0 : (
    1
    - 0.85 * smooth(0.025, 0.04, t) * (1 - smooth(0.06, 0.08, t))
    + 0.35 * Math.exp(-Math.max(0, t - 0.07) / 0.08) * smooth(0.06, 0.08, t)
  );
/* A fluorescent tube that fails to start twice, catches at `time`, and then hums. */
export const tube = (t, { time = 1, hum = 0.02 } = {}) => {
  if (t <= 0) return 0;
  const try_ = (at, a, k) => (t < at ? 0 : a * smooth(at, at + 0.02, t) * Math.exp(-(t - at) / k)),
    on = smooth(time, time + 0.05, t);
  return (
    (try_(0, 0.55, 0.06) + try_(time * 0.52, 0.8, 0.09)) * (1 - on)
    + on * (0.82 + 0.18 * (1 - Math.exp(-(t - time) / 0.6)) + hum * wob(t * 14, 5))
  );
};
/* A tube near its end: it holds, dips now and then, and never dips more than three times in any second. */
export const failing = (t, { depth = 0.7, seed = 3 } = {}) => {
  const n = Math.floor(t * 2.5),
    u = (t * 2.5 - n) / 2.5,
    at = 0.08 + 0.1 * rnd(n, seed),
    dip = rnd(n, seed + 1) < 0.55 ? smooth(at, at + 0.02, u) * (1 - smooth(at + 0.05, at + 0.16, u)) : 0;
  return 1 - depth * dip;
};
/* A flash at t = 0 that dies away: `gain` times the light in its first frame. tau is the time in which it loses two thirds. */
export const flash = (t, { gain = 2.1, tau = 0.13 } = {}) => 1 + (t < 0 ? 0 : (gain - 1) * Math.exp(-t / tau));
/* Light that jumps on every beat, or on every second one when the music is so fast that it would flash more than three times a second. offset is the time of the first beat; every: 4 takes each fourth one. */
export const pulse = (t, { bpm = 120, offset = 0, every = Math.ceil(bpm / 180), gain = 1.35, tau = 0.17 } = {}) => {
  const p = (60 / bpm) * every,
    u = t - offset;
  return u < 0 ? 1 : flash(u % p, { gain, tau });
};
/* A heartbeat: a strong beat and a weaker one just after it. */
export const heart = (t, { period = 1.17, gain = 1.15 } = {}) => {
  const u = ((t % period) + period) % period,
    a = gain - 1,
    b = (at, k) => (u < at ? 0 : k * smooth(at, at + 0.03, u) * Math.exp(-(u - at) / 0.17));
  return 1 + a * b(0, 1) + a * b(0.258, 0.45);
};
/* Flashes that spare the eyes: never more than three a second, and soft on both sides. */
export const strobe = (t, { rate = 2, gain = 1.6 } = {}) => {
  const p = 1 / Math.min(3, Math.max(0.05, rate)),
    u = ((t % p) + p) % p;
  return 1 + (gain - 1) * smooth(0, 0.05, u) * (1 - smooth(0.07, 0.24, u));
};
/* A slow sunrise. Returns { exposure, temp, saturation } to spread into grade(t). */
export const sunrise = (t, { time = 6, from = 0.12 } = {}) => {
  const u = clamp(t / time),
    e = u * u * (3 - 2 * u);
  return {
    exposure: from * (1 / from) ** e,
    temp: lerp(-0.7, 0, smooth(0, 0.35, u)) + 1.1 * smooth(0.1, 0.5, u) * (1 - 0.85 * smooth(0.5, 1, u)),
    saturation: lerp(0.65, 1, smooth(0, 0.6, u)),
  };
};
/* The power goes at t = 0 and comes back after `dark` seconds: a filament that cools, a flat black, a start that overshoots. */
export const outage = (t, { dark = 1.2 } = {}) =>
  t <= 0 ? 1
  : t < dark ? clamp(1 - t / 0.5) ** 2.8
  : flick(t - dark);
/* The colour of metal or a filament as it cools: u is 0 when white hot and 1 when black. */
export const cooling = u => ramp(["#fce9c0", "#ebad86", "#ba6933", "#87290b", "#2a0403", "#000000"], u);
/* A clock for g.paint({ t }) that rushes on every beat and nearly stands still between two. Returns seconds. */
export const kick = (t, { bpm = 120, offset = 0, push = 0.75, tau = 0.34, idle = 0.1 } = {}) => {
  const p = 60 / bpm,
    n = Math.floor((t - offset) / p);
  if (n < 0) return idle * t;
  let s = 0;
  for (let i = Math.max(0, n - 12); i <= n; i++) s += 1 - Math.exp(-(t - offset - i * p) / tau);
  return idle * t + push * (s + Math.max(0, n - 12));
};
/* Which part of a longer exposure instant i shows, 0 to 1. Draw the scene at t - 0.5 * late(g.sub.i) and moving lights leave half a second of trail; the effect 'slit' uses the same order.
   The trail is a row of copies, one for each instant. It looks like a line while speed x trail time / instants stays under a tenth of the thing's size; `most: 128` in the film doubles the instants, and the effect 'trails' is smooth at any speed. */
export const late = i => {
  let x = 0,
    f = 0.5;
  while (i) {
    x += f * (i & 1);
    i >>= 1;
    f /= 2;
  }
  return x;
};
