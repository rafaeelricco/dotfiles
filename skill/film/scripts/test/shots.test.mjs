import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  cutsOf,
  learn,
  leaves,
  looks,
  moveOf,
  movesOf,
  numbers,
  palette,
  shots,
  together,
  toneOf,
} from "../lib/shots.mjs";

/* Four shots of 30 frames with known cuts: still and warm, a push in, a pan to the right with one white flash, still and cold. Black bars above and below. */
const W = 640,
  H = 360,
  BAR = 45,
  N = 30;
let dir, file, got;
const cell = (x, y, seed) => {
  const h = Math.sin(Math.floor(x / 34) * 12.99 + Math.floor(y / 34) * 78.2 + seed) * 43758.5;
  return 0.3 + 0.7 * (h - Math.floor(h));
};
const SHOTS = [
  { c: [230, 150, 70], at: (x, y) => [x, y] },
  { c: [90, 160, 90], at: (x, y, k) => [x / 1.01 ** k, y / 1.01 ** k] },
  { c: [170, 170, 170], at: (x, y, k) => [x + 5 * k, y] },
  { c: [40, 70, 160], at: (x, y) => [x, y] },
];
const frame = k => {
  const n = Math.floor(k / N),
    { c, at } = SHOTS[n],
    f = Buffer.alloc(W * H * 3);
  for (let y = BAR; y < H - BAR; y++)
    for (let x = 0; x < W; x++) {
      const [u, v] = at(x - W / 2, y - H / 2, k % N),
        q = k === 75 ? 9 : cell(u + 5000, v + 5000, n * 7);
      for (let i = 0; i < 3; i++) f[(y * W + x) * 3 + i] = Math.min(255, c[i] * q);
    }
  return f;
};
before(async () => {
  dir = mkdtempSync(join(tmpdir(), "shots-test-"));
  file = join(dir, "a film.mp4");
  const args = `-v error -y -f rawvideo -pix_fmt rgb24 -s ${W}x${H} -r 30 -i - -c:v libx264 -crf 12 -pix_fmt yuv420p`;
  const r = spawnSync("ffmpeg", [...args.split(" "), file], {
    input: Buffer.concat(Array.from({ length: 4 * N }, (_, k) => frame(k))),
    maxBuffer: 1e9,
  });
  assert.equal(r.status, 0, String(r.stderr));
  got = await shots(file);
});
after(() => rmSync(dir, { recursive: true, force: true }));

test("every cut is found, and a flash is none", () =>
  assert.deepEqual(
    got.shots.map(s => [s.from, s.to]),
    [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
    JSON.stringify(got),
  ));
test("the camera of each shot is told apart", () => {
  assert.deepEqual(
    got.shots.map(s => s.camera.kind),
    ["still", "in", "to the right", "still"],
    JSON.stringify(got.shots.map(s => s.camera)),
  );
  const z = got.shots[1].camera["grows a second"];
  assert.ok(Math.abs(z - (1.01 ** 30 - 1)) < 0.05, z);
});
test("black bars count neither as light nor as shape", () => {
  assert.equal(got.bars, true);
  assert.ok(Math.abs(got.shape - W / (H - 2 * BAR)) < 0.1, got.shape);
  assert.ok(
    got.shots.every(s => s.darkest > 0.03),
    JSON.stringify(got.shots),
  );
});
test("warm and cold light are read from the picture", () => {
  const [a, , , d] = got.shots.map(s => s.highlights).map(c => parseInt(c.slice(1, 3), 16) - parseInt(c.slice(5), 16));
  assert.ok(a > 60 && d < -60, `${a} ${d}`);
});
test("a tremble shows, and a smooth move does not", () => {
  const path = f => Array.from({ length: 49 }, (_, k) => [k, 0.004 * k + f(k), 0, 1, 1]);
  assert.ok(
    moveOf(
      path(() => 0),
      24,
    ).shake < 0.0005,
  );
  assert.ok(
    moveOf(
      path(k => 0.004 * Math.sin(k * 1.9)),
      24,
    ).shake > 0.0015,
  );
  assert.equal(moveOf([[0, 0, 0, 1, 1], ...path(() => 0).map(q => [...q.slice(0, 4), 0.1])], 24).kind, "not clear");
});
test("only what every video has is shared", () => {
  const v = (seconds, highlights) => ({
      shots: [{ seconds, light: 0.4, darkest: 0.1, brightest: 0.8, colourful: 0.3, shadows: "#102030", highlights }],
    }),
    all = together([v(2, "#ffd0a0"), v(2.2, "#ffd8a0"), v(9, "#ffd4a4")]);
  assert.equal(all["shot length"].shared, false);
  assert.equal(all["highlights, warm"].shared, true);
  assert.deepEqual(
    leaves(v(9, "#a0d0ff"), { together: all }).map(q => q.what),
    ["highlights, warm"],
  );
  assert.deepEqual(leaves(v(40, "#ffd4a4"), { together: all }), []);
});
test("the style is written once, with sheets, and never over what was judged by eye", async () => {
  const to = join(dir, "style"),
    r = await learn([file, file], to),
    text = readFileSync(r.note, "utf8");
  assert.equal(r.sheets.length, 2);
  for (const s of [...r.sheets, join(to, "look.json")]) assert.ok(existsSync(s), s);
  assert.match(text, /What the videos share/);
  assert.equal(text.match(/~\? mm/g).length, 8);
  await assert.rejects(learn([file], to), /already there/);
});
test("a picture that only moves has no cut", () => {
  const still = Buffer.alloc(96 * 54 * 3, 90);
  assert.deepEqual(cutsOf(Array.from({ length: 20 }, () => still)), []);
  assert.equal(toneOf([still]).colours.length, 1);
  assert.ok(numbers(got)["share with a still camera"] === 0.5);
});
test("a green cast leaves the look", () => {
  const v = highlights => ({
      shots: [{ seconds: 2, light: 0.4, darkest: 0.1, brightest: 0.8, colourful: 0.3, shadows: "#202020", highlights }],
    }),
    all = together([v("#c0c0c0"), v("#c4c0c0")]);
  assert.deepEqual(
    leaves(v("#a0d0a0"), { together: all }).map(q => q.what),
    ["highlights, green"],
  );
});
test("the colours of all videos are pooled, and each camera move is counted", () => {
  const v = colours => ({ shots: [{ seconds: 3, colours }] }),
    P = palette([
      v([["#ff8000", 0.6]]),
      v([
        ["#fa8404", 0.4],
        ["#0000ff", 0.6],
      ]),
    ]);
  assert.deepEqual(
    P.map(q => [q.share, q.videos]),
    [
      [0.5, 2],
      [0.3, 1],
    ],
  );
  const m = movesOf([got]);
  assert.equal(m[0].kind, "still");
  assert.equal(m[0].share, 0.5);
  assert.equal(m.length, 3);
});
test("a long shot is looked at once a second, and a camera that is rarely clear is left out", () => {
  assert.equal(looks(1).length, 3);
  assert.equal(looks(14.3).length, 14);
  assert.equal(looks(900).length, 24);
  const v = (long, sure) => ({ ...got.shots[0], seconds: long, camera: { ...got.shots[0].camera, sure } }),
    film = { shots: [v(20, 0.07), v(2, 0.7)], pace: { "turns in 10 s": 4 } };
  assert.equal(numbers(film)["share with a still camera"], undefined);
  assert.equal(numbers(film)["turns in 10 s"], 4);
  assert.deepEqual(movesOf([film]), []);
  assert.equal(movesOf([film, { shots: [v(3, 0.7)] }])[0].share, 1);
});
