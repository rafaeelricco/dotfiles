import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cut, plan, srt } from "../lib/cut.mjs";
import { probe } from "../lib/ffmpeg.mjs";

const W = (word, start, end) => ({ word, start, end });

test("words move with their part and removed words are named", () => {
  const p = plan({
    fps: 30,
    keep: [
      [0, 1.1],
      [2, 3.1],
    ],
    words: [W("Keep", 0.1, 0.45), W("this.", 0.5, 1), W("Um", 1.3, 1.7), W("Cut", 2.1, 2.5)],
  });
  assert.equal(p.seconds.toFixed(4), "2.2000");
  assert.deepEqual(p.gone, ["Um"]);
  assert.equal(p.words[2].start.toFixed(4), "1.2000");
});
test("a cut through a word is refused", () =>
  assert.throws(() => plan({ fps: 30, keep: [[0, 0.8]], words: [W("this", 0.5, 1)] }), /goes through "this"/));
test("parts that overlap, are empty or have no fps are refused", () => {
  assert.throws(
    () =>
      plan({
        fps: 30,
        keep: [
          [0, 2],
          [1, 3],
        ],
      }),
    /starts before/,
  );
  assert.throws(() => plan({ fps: 30, keep: [[1, 1.001]] }), /empty/);
  assert.throws(() => plan({ keep: [[0, 1]] }), /fps/);
});
test("many cuts do not add up to a drift", () => {
  const keep = Array.from({ length: 200 }, (_, i) => [i, i + 0.517]),
    p = plan({ fps: 29.97, keep });
  assert.ok(p.parts.every(q => Math.abs(q.at * 29.97 - Math.round(q.at * 29.97)) < 1e-6));
});
test("subtitle times", () => assert.match(srt([W("a", 3661.5, 3662)]), /01:01:01,500 --> 01:01:02,000/));

/* A white flash and a beep share the same tenth of a second at 1.0 and at 4.0. After the cut both have to stand at the new times, still together. */
test("picture and sound stay together in a real file", () => {
  const dir = mkdtempSync(join(tmpdir(), "cut-test-")),
    on = "between(t,1,1.1)+between(t,4,4.1)";
  try {
    const run = args => {
      const r = spawnSync("ffmpeg", ["-v", "error", "-y", ...args], { maxBuffer: 1 << 28 });
      assert.equal(r.status, 0, String(r.stderr));
      return r.stdout;
    };
    run([
      "-f",
      "lavfi",
      "-i",
      "color=black:s=64x64:r=30:d=5",
      "-f",
      "lavfi",
      "-i",
      `aevalsrc='0.5*sin(2*PI*1000*t)*(${on})':s=48000:d=5`,
      "-vf",
      `drawbox=c=white:t=fill:enable='${on}'`,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      join(dir, "raw.mp4"),
    ]);
    writeFileSync(
      join(dir, "edit.json"),
      JSON.stringify({
        file: "raw.mp4",
        fps: 30,
        keep: [
          [0.5, 1.5],
          [3.5, 4.5],
        ],
        words: [W("one", 1, 1.1), W("two", 4, 4.1)],
      }),
    );
    cut(dir);
    const f = join(dir, "out", "cut.mp4"),
      px = run(["-i", f, "-vf", "scale=1:1,format=gray", "-f", "rawvideo", "-"]),
      pcm = run(["-i", f, "-ac", "1", "-ar", "48000", "-f", "s16le", "-"]);
    assert.equal(px.length, 60);
    const words = JSON.parse(readFileSync(join(dir, "out", "words.json"), "utf8"));
    const loud = (from, to) => {
      for (let i = Math.round(from * 48000); i < to * 48000; i++)
        if (Math.abs(pcm.readInt16LE(i * 2)) > 3000) return i / 48000;
      return NaN;
    };
    for (const [i, t] of [0.5, 1.5].entries()) {
      assert.ok(Math.abs(words[i][1] - t) < 1e-6);
      assert.ok(px[Math.round(t * 30)] > 200 && px[Math.round(t * 30) - 1] < 60, `flash at ${t}`);
      assert.ok(Math.abs(loud(t - 0.3, t + 0.3) - t) < 1 / 60, `beep at ${loud(t - 0.3, t + 0.3)}, wanted ${t}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("a recording outside the project is not cut, also through a link", () => {
  const top = mkdtempSync(join(tmpdir(), "cut-away-")),
    dir = join(top, "film");
  try {
    mkdirSync(join(top, "away"));
    mkdirSync(dir);
    const raw = join(top, "away", "raw.mp4"),
      r = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=s=64x64:r=30:d=1", raw]);
    assert.equal(r.status, 0, String(r.stderr));
    symlinkSync(join(top, "away"), join(dir, "link"), "junction");
    for (const file of ["../away/raw.mp4", "link/raw.mp4", raw]) {
      writeFileSync(join(dir, "edit.json"), JSON.stringify({ file, fps: 30, keep: [[0, 0.5]] }));
      assert.throws(() => cut(dir), /outside the project/, file);
    }
    assert.ok(!existsSync(join(dir, "out")));
  } finally {
    rmSync(top, { recursive: true, force: true });
  }
});
test("a recording without sound is cut to a picture alone", () => {
  const dir = mkdtempSync(join(tmpdir(), "cut-mute-"));
  try {
    const raw = join(dir, "raw.mp4"),
      r = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=s=64x64:r=30:d=3", raw]);
    assert.equal(r.status, 0, String(r.stderr));
    writeFileSync(
      join(dir, "edit.json"),
      JSON.stringify({
        file: "raw.mp4",
        fps: 30,
        keep: [
          [0, 1],
          [2, 3],
        ],
      }),
    );
    cut(dir);
    const p = probe(join(dir, "out", "cut.mp4"));
    assert.equal(p.frames, 60);
    assert.equal(p.audio, null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
