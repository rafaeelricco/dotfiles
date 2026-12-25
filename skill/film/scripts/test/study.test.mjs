import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { bezier, inOutS, settle } from "../../assets/kit/math.js";

/* A video whose movement is known: a red box that settles and a blue one that eases, on a grey ground, with three clicks. */
const W = 960,
  H = 540,
  FPS = 60,
  N = 120,
  CLICKS = [0.4, 1.0, 1.5],
  RED = { from: 100, by: 500, start: 10, frames: 48 },
  BLUE = { from: 120, by: 260, start: 30, frames: 50 };
const red = k => RED.from + RED.by * settle((k - RED.start) / RED.frames),
  blue = k => BLUE.from + BLUE.by * inOutS((k - BLUE.start) / BLUE.frames);
let dir, server, browser, page;
const cover = (a, b, x) => Math.max(0, Math.min(b, x + 1) - Math.max(a, x));
function picture(k) {
  const f = Buffer.alloc(W * H * 3, 210),
    box = (X, Y, w, h, c) => {
      for (let y = Math.floor(Y); y < Y + h; y++)
        for (let x = Math.floor(X); x < X + w; x++) {
          const a = cover(X, X + w, x) * cover(Y, Y + h, y),
            i = (y * W + x) * 3;
          for (let j = 0; j < 3; j++) f[i + j] = f[i + j] * (1 - a) + c[j] * a;
        }
    };
  box(red(k) - 40, 100, 80, 60, [220, 40, 30]);
  box(700, blue(k) - 25, 90, 50, [30, 70, 220]);
  return f;
}
before(async () => {
  dir = await mkdtemp(join(tmpdir(), "film-study-"));
  const rate = 48000,
    pcm = Buffer.alloc((rate * N * 2) / FPS);
  for (const c of CLICKS)
    for (let i = 0; i < 1400; i++)
      pcm.writeInt16LE(Math.round(24000 * Math.exp(-i / 260) * Math.sin(i * 0.2)), (Math.round(c * rate) + i) * 2);
  await writeFile(join(dir, "a.pcm"), pcm);
  const v = join(dir, "v.webm");
  const made = spawnSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-y",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgb24",
      "-s",
      `${W}x${H}`,
      "-r",
      String(FPS),
      "-i",
      "-",
      "-f",
      "s16le",
      "-ar",
      String(rate),
      "-ac",
      "1",
      "-i",
      join(dir, "a.pcm"),
      "-c:v",
      "libvpx-vp9",
      "-crf",
      "12",
      "-b:v",
      "0",
      "-deadline",
      "realtime",
      "-cpu-used",
      "6",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "libopus",
      v,
    ],
    { input: Buffer.concat(Array.from({ length: N }, (_, k) => picture(k))), maxBuffer: 1e9 },
  );
  assert.equal(made.status, 0, String(made.stderr));
  const film = await readFile(v);
  server = createServer((q, r) => {
    if (q.url !== "/v.webm") {
      r.setHeader("content-type", "text/html");
      return r.end('<!DOCTYPE html><body><video src="/v.webm"></video>');
    }
    const [, a, b] = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? "") ?? [],
      from = Number(a ?? 0),
      to = b ? Number(b) : film.length - 1;
    r.writeHead(a ? 206 : 200, {
      "content-type": "video/webm",
      "accept-ranges": "bytes",
      "content-length": to - from + 1,
      ...(a ? { "content-range": `bytes ${from}-${to}/${film.length}` } : {}),
    });
    r.end(film.subarray(from, to + 1));
  }).listen(0, "127.0.0.1");
  await new Promise(ok => server.once("listening", ok));
  const { chromium } = await import("playwright-core");
  browser = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
  page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => document.querySelector("video").readyState > 1);
  await page.evaluate(await readFile(new URL("../study.js", import.meta.url), "utf8"));
});
after(async () => {
  await browser?.close();
  server?.close();
  await rm(dir, { recursive: true, force: true });
});

test("open finds the size and the frame rate", async () => {
  const o = await page.evaluate(() => S.open());
  assert.deepEqual(o.size, [W, H]);
  assert.equal(o.fps, FPS);
});
test("things finds each box where it is", async () => {
  const all = await page.evaluate(() => S.things(20));
  assert.equal(all.length, 2);
  const r = all.find(e => e.colour.startsWith("#d") || e.colour.startsWith("#c"));
  assert.ok(Math.abs(r.x * W - red(20)) < 1.2, `${r.x * W} is not ${red(20)}`);
  assert.ok(Math.abs(r.y * H - 130) < 1.2);
});
test("follow and fit give back the movement that was drawn", async () => {
  const path = await page.evaluate(([x, y]) => S.follow(8, 60, [x, y]), [red(8) / W, 130 / H]);
  assert.equal(path.length, 53);
  for (const [k, x] of path) assert.ok(Math.abs(x - red(k)) < 1.5, `frame ${k}: ${x} is not ${red(k)}`);
  const f = await page.evaluate(p => S.fit(p.map(([k, x]) => [k, x])), path);
  assert.equal(f.known.curve, "settle");
  assert.ok(Math.abs(f.known.by - RED.by) < 12, JSON.stringify(f));
  assert.ok(Math.abs(f.known.frames - RED.frames) < 4, JSON.stringify(f));
  assert.ok(f.own.error <= f.known.error);
});
test("fit names an even ease in and out", async () => {
  const list = Array.from({ length: 70 }, (_, k) => [k, BLUE.from + BLUE.by * inOutS((k - 8) / 50)]),
    f = await page.evaluate(p => S.fit(p), list);
  assert.equal(f.known.curve, "inOutS");
  assert.ok(Math.abs(f.known.frames - 50) < 3, JSON.stringify(f));
});
test("fit finds the shape of a curve nobody named", async () => {
  const e = bezier(0.3, 0.1, 0.1, 1),
    list = Array.from({ length: 50 }, (_, k) => [k, 20 + 300 * e((k - 5) / 40)]),
    f = await page.evaluate(p => S.fit(p), list);
  assert.ok(f.own.error < 2.5, JSON.stringify(f));
});
test("diff is nothing on a still frame and something on a moving one", async () => {
  const d = await page.evaluate(() => S.diff(0.02, 0.3));
  const at = k => d.find(q => q[0] === k)[1];
  assert.ok(at(5) < 0.15, String(at(5)));
  assert.ok(at(12) > 0.4, String(at(12)));
});
test("load keeps frames and sheet draws them", async () => {
  const r = await page.evaluate(async () => {
    S.load(0.1, 0.3);
    while (S.state().left) await new Promise(ok => setTimeout(ok, 50));
    const s = await S.sheet([0.1, 0.3, 6], { cols: 3 });
    return { ...S.state(), ...s };
  });
  assert.equal(r.error, "");
  assert.equal(r.kept, 13);
  assert.equal(r.sheet[0], 3 * 255);
});
test("listen finds each click", async () => {
  const s = await page.evaluate(() => S.listen(0, 1.9)),
    hits = s.sharp.middle.map(q => q[0]);
  assert.equal(hits.length, CLICKS.length, JSON.stringify(s.sharp));
  hits.forEach((t, i) => assert.ok(Math.abs(t - CLICKS[i]) < 0.05, `${t} is not ${CLICKS[i]}`));
});
