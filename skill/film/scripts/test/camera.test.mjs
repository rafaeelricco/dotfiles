import test from "node:test";
import assert from "node:assert/strict";
import { cams, chain, cover, fly, live, through } from "../../assets/kit/camera.js";

const close = (a, b, by, why) => assert.ok(Math.abs(a - b) <= by, `${why}: ${a} is not ${b} within ${by}`);

test("chain passes through its keys, never overshoots and keeps its speed at a key", () => {
  const K = [
    [0, 0],
    [1, 2],
    [2, 3],
    [4, 9],
    [5, 9],
    [6, 4],
  ];
  for (const [t, v] of K) close(chain(t, K), v, 1e-9, `key ${t}`);
  for (let t = 0; t < 4.985; t += 0.01) assert.ok(chain(t + 0.01, K) >= chain(t, K) - 1e-9, `goes back at ${t}`);
  const speed = t => (chain(t + 1e-4, K) - chain(t - 1e-4, K)) / 2e-4;
  close(speed(1 - 1e-3), speed(1 + 1e-3), 0.02, "speed at key 1");
  assert.ok(speed(1) > 0.8);
  close(speed(4.5), 0, 1e-6, "rest between equal keys");
  close(speed(1e-4), 0, 0.01, "starts from rest");
});
test("fly keeps one point of the frame still while it zooms", () => {
  const K = [
      [0, { x: 0, y: 0, zoom: 1 }],
      [2, { x: 400, y: -100, zoom: 12 }],
    ],
    still = 400 / (1 - 1 / 12),
    on = t => {
      const c = fly(t, K);
      return (still - c.x) * c.zoom;
    };
  for (const t of [0.3, 0.9, 1.4, 1.9]) close(on(t), on(0), 1e-6, `at ${t}`);
  assert.deepEqual(fly(9, K), K[1][1]);
});
test("a held camera starts from rest and never stands still after", () => {
  const v = t =>
    Math.hypot(live(t + 0.01).x - live(t).x, live(t + 0.01).y - live(t).y)
    + Math.abs(live(t + 0.01).zoom - live(t).zoom) * 960;
  close(live(0).x, 0, 1e-9, "start");
  assert.ok(v(0) < 0.01);
  for (let t = 1; t < 20; t += 0.25) assert.ok(v(t) > 0.02, `stands still at ${t}`);
});
test("cameras add up and zooms multiply", () =>
  assert.deepEqual(cams({ x: 1, zoom: 2 }, null, { x: 2, y: 3, zoom: 1.5 }), {
    x: 3,
    y: 3,
    z: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    zoom: 3,
  }));
test("through is fastest on the cut and moves the same way on both sides", () => {
  const at = 2,
    step = t => through(t + 1 / 60, at, 60) - through(t, at, 60),
    before = step(at - 1 / 60 - 1e-9),
    after = step(at);
  close(before, 60 * Math.exp(-0.47), 0.5, "last step before");
  assert.ok(after > 0.4 * before && after < 1.4 * before, `first step after ${after} against ${before}`);
  for (let k = 2; k < 20; k++)
    assert.ok(
      step(at - k / 60 - 1e-9) < step(at - (k - 1) / 60 - 1e-9) && step(at + (k - 1) / 60) < step(at + (k - 2) / 60),
      `frame ${k}`,
    );
  close(through(at - 1, at, 60), 0, 0.5, "starts from its place");
  close(through(at + 1, at, 60), 0, 0.5, "ends in its place");
});
test("a window grown by cover hides its round corners, and not by much more than it must", () => {
  for (const [w, h, r] of [
    [400, 300, 40],
    [300, 600, 60],
    [120, 120, 60],
    [900, 80, 8],
    [500, 281.25, 0],
  ]) {
    const s = cover(1920, 1080, w, h, r),
      q = Math.min(r, w / 2, h / 2) * s,
      out = k => {
        const x = 960 * k - (w * s) / 2 + q,
          y = 540 * k - (h * s) / 2 + q;
        return Math.hypot(Math.max(x, 0), Math.max(y, 0)) + Math.min(Math.max(x, y), 0) - q;
      };
    assert.ok(out(1) <= 0, `corner shows for ${w}x${h}r${r}`);
    assert.ok(out(1.02) > 0, `${w}x${h}r${r} grows too far`);
  }
});
