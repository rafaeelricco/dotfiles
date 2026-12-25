import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compare, study } from "../lib/study.mjs";

/* A picture with enough in it to follow: it pans 6 px and grows 2% a frame, on known frames. The sound has a falling tone at 0.5 s and a swell of noise that lands at 1.4 s, over a quiet steady hum. */
const W = 640,
  H = 360,
  N = 60,
  RATE = 48000;
let dir, file, got;
const cell = (x, y) => {
  const h = Math.sin(Math.floor(x / 34) * 12.99 + Math.floor(y / 34) * 78.2) * 43758.5;
  return 60 + 150 * (h - Math.floor(h));
};
const frame = k => {
  const f = Buffer.alloc(W * H),
    p = Math.min(k, 20) * 6,
    z = 1.02 ** Math.max(0, Math.min(k - 30, 15));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) f[y * W + x] = cell((x - W / 2) / z + 5000 - p, (y - H / 2) / z + 5000);
  return f;
};
before(async () => {
  dir = mkdtempSync(join(tmpdir(), "learn-test-"));
  file = join(dir, "v.mp4");
  const pcm = Buffer.alloc(RATE * 2 * 2);
  let phase = 0,
    seed = 1;
  for (let i = 0; i < RATE * 2; i++) {
    const t = i / RATE,
      u = t - 0.5;
    let v = 0.01 * Math.sin(2 * Math.PI * 200 * t);
    if (u > 0 && u < 0.4) {
      phase += (2 * Math.PI * (1200 - 1500 * u)) / RATE;
      v += 0.5 * Math.exp(-u * 9) * Math.sin(phase);
    }
    seed = (seed * 16807) % 2147483647;
    const s = t - 1.4;
    v += 0.35 * (s < 0 ? Math.max(0, 1 + s / 0.3) ** 2 : Math.max(0, 1 - s / 0.1)) * (seed / 1073741824 - 1);
    pcm.writeInt16LE(Math.round(v * 32000), i * 2);
  }
  writeFileSync(join(dir, "a.pcm"), pcm);
  const r = spawnSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-y",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "gray",
      "-s",
      `${W}x${H}`,
      "-r",
      "30",
      "-i",
      "-",
      "-f",
      "s16le",
      "-ar",
      String(RATE),
      "-ac",
      "1",
      "-i",
      join(dir, "a.pcm"),
      "-c:v",
      "libx264",
      "-crf",
      "12",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "256k",
      file,
    ],
    { input: Buffer.concat(Array.from({ length: N }, (_, k) => frame(k))), maxBuffer: 1e9 },
  );
  assert.equal(r.status, 0, String(r.stderr));
  got = await study(file, [
    "S.camera(2, 16)",
    "S.camera(31, 44)",
    "S.sound(0.47, 0.95)",
    "S.sound(1.05, 1.6)",
    "--style",
    "(HTMLVideoElement.prototype.requestVideoFrameCallback = () => 0, S.open())",
  ]);
});
after(() => rmSync(dir, { recursive: true, force: true }));

test("camera finds a pan", () => {
  const [, x, y, z, sure] = got[0].at(-1);
  assert.ok(
    Math.abs(x * W - 84) < 3 && Math.abs(y * H) < 2 && Math.abs(z - 1) < 0.01 && sure > 0.6,
    String(got[0].at(-1)),
  );
});
test("camera finds a zoom", () => {
  const [, x, , z, sure] = got[1].at(-1);
  assert.ok(Math.abs(z / 1.02 ** 13 - 1) < 0.02 && Math.abs(x * W) < 6 && sure > 0.5, String(got[1].at(-1)));
});
test("sound tells a falling tone", () => {
  const s = got[2];
  assert.ok(Math.abs(s.lands - 0.52) < 0.05, JSON.stringify(s));
  assert.ok(s.rises < 0.06 && s.falls > 0.15);
  assert.ok(s.loudest.pitch > 1000 && s.end.pitch < s.loudest.pitch - 100, JSON.stringify(s));
});
test("sound tells a swell of noise", () => {
  const s = got[3];
  assert.ok(Math.abs(s.lands - 1.4) < 0.06, JSON.stringify(s));
  assert.ok(s.rises > 2 * s.falls && s.loudest.pitch === "none", JSON.stringify(s));
});
test("style sees movement and stillness", () => {
  const s = got[4];
  assert.ok(s["share still"] > 0.2 && s["share still"] < 0.7, JSON.stringify(s));
  assert.ok(s.colourful < 0.05);
});
test("compare names only what is far off, worst first", () => {
  assert.throws(() => compare({ light: 0.5 }, { full: 0.5 }), /no comparable measurements/);
  assert.deepEqual(compare({ light: 0.5, full: 0.3 }, { light: 0.52, full: 0.3 }), []);
  assert.deepEqual(
    compare({ light: 0.1, "turns in 10 s": 5 }, { light: 0.9, "turns in 10 s": 3 }).map(q => q.what),
    ["light", "turns in 10 s"],
  );
});
test("open counts the frames when the page is hidden", () => {
  assert.equal(got[5].fps, 30, JSON.stringify(got[5]));
  assert.equal(got[5]["fps from"], "counting");
});
test("open tells 29.97 from 30", async () => {
  const at = join(dir, "rate"),
    made = ["30000/1001", "30"].map((rate, i) => {
      const f = `${at}${i}.webm`,
        r = spawnSync("ffmpeg", [
          "-v",
          "error",
          "-y",
          "-f",
          "lavfi",
          "-i",
          `testsrc=s=160x90:r=${rate}:d=19`,
          "-c:v",
          "libvpx",
          "-g",
          "8",
          "-deadline",
          "realtime",
          "-cpu-used",
          "8",
          f,
        ]);
      assert.equal(r.status, 0, String(r.stderr));
      return f;
    });
  assert.deepEqual(
    (await Promise.all(made.map(f => study(f, ["S.open()"])))).map(([o]) => o.fps),
    [29.97, 30],
  );
});
