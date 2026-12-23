/* Any video as plain pixels. The browser that draws the films cannot play H.264, so ffmpeg reads it. */
import { spawn } from "node:child_process";
import { text } from "./ffmpeg.mjs";

/* When every frame is shown, in seconds from the start of the file. */
export function stamps(file) {
  const r = text("ffprobe", [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-show_entries",
    "packet=pts_time,flags:format=start_time",
    "-of",
    "json",
    file,
  ]);
  if (r.code) throw new Error(r.err.trim());
  const { packets = [], format } = JSON.parse(r.out),
    start = Number(format?.start_time) || 0;
  return packets
    .filter(p => p.pts_time !== undefined && !p.flags?.includes("D"))
    .map(p => Number(p.pts_time) - start)
    .sort((a, b) => a - b);
}
/* The frame that is on screen at a second. A quarter of a frame early still counts, so a time rounded to 0.001 finds its frame. */
export function frameAt(T, t) {
  const slack = (T.at(-1) - T[0]) / Math.max(1, T.length - 1) / 4;
  let lo = 0,
    hi = T.length - 1;
  while (lo < hi) {
    const m = Math.ceil((lo + hi) / 2);
    if (T[m] <= t + slack) lo = m;
    else hi = m - 1;
  }
  return lo;
}

/* Frames as buffers of `size` bytes, one after another. The filter sets their shape and format. */
export async function* pixels(file, filter, size, from = 0) {
  const p = spawn(
    "ffmpeg",
    [
      "-v",
      "error",
      ...(from > 0 ? ["-ss", from.toFixed(6)] : []),
      "-i",
      file,
      "-map",
      "0:v:0",
      "-vf",
      filter,
      "-fps_mode",
      "passthrough",
      "-f",
      "rawvideo",
      "-",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  let err = "",
    b = Buffer.allocUnsafe(size),
    at = 0;
  p.stderr.on("data", d => {
    err += d;
  });
  const closed = new Promise((ok, no) => {
    p.once("error", no);
    p.once("close", ok);
  });
  closed.catch(() => {});
  try {
    for await (const c of p.stdout)
      for (let o = 0; o < c.length;) {
        const n = Math.min(size - at, c.length - o);
        c.copy(b, at, o, o + n);
        at += n;
        o += n;
        if (at === size) {
          yield b;
          b = Buffer.allocUnsafe(size);
          at = 0;
        }
      }
    if (await closed) throw new Error(`ffmpeg could not read ${file}: ${err.trim().slice(0, 600)}`);
  } finally {
    p.kill();
  }
}
/* Only the frames in `want`, a rising list of frame numbers. Starting ffmpeg again costs about as much as reading eight more seconds. */
export async function* chosen(file, T, want, filter, size) {
  for (let a = 0; a < want.length;) {
    let z = a,
      i = want[a];
    while (z + 1 < want.length && T[want[z + 1]] - T[want[z]] < 8) z++;
    for await (const b of pixels(file, filter, size, i ? (T[i - 1] + T[i]) / 2 : 0)) {
      if (i++ === want[a]) {
        yield b;
        if (++a > z) break;
      }
    }
    if (a <= z) throw new Error(`${file} ends before ${T[want[a]].toFixed(3)} s`);
  }
}
