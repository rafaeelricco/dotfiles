import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { open, study, unlike } from "../lib/study.mjs";

/* Lines of text and changes of scene whose timing is known, drawn pixel by pixel. */
const W = 640,
  H = 360,
  ease = p => 1 - (1 - Math.min(1, Math.max(0, p))) ** 3;
let dir, got;
const canvas = v => Buffer.alloc(W * H, v);
/* A letter is a frame with a bar in it, 26 by 40, so it has an inside and edges. */
const letter = (f, x, y, a) => {
  for (let j = 0; j < 40; j++)
    for (let i = 0; i < 26; i++)
      if (i < 7 || i > 18 || j < 7 || (j > 16 && j < 23)) {
        const p = (Math.round(y) + j) * W + x + i;
        f[p] = Math.round(f[p] + (20 - f[p]) * a);
      }
};
const X = [80, 112, 144, 176, 240, 272, 304, 336];
const letters = k => {
  const f = canvas(240);
  X.forEach((x, i) => {
    const p = ease((k - 5 - 3 * i) / 8);
    if (p > 0) letter(f, x, 160 + 30 * (1 - p), Math.min(1, p * 1.5));
  });
  return f;
};
const words = k => {
  const f = canvas(240);
  X.forEach((x, i) => {
    const p = ease((k - (i > 3 ? 5 : 13)) / 6);
    if (p > 0) letter(f, x, 160 - 20 * (1 - p), p);
  });
  return f;
};
/* The first word stands and slides 60 px to the left while the second comes from 50 px to the right and 24 below, in 10 frames from frame 8; then all of it drifts. */
const room = k => {
  const f = canvas(240),
    p = ease((k - 7) / 10),
    d = 0.15 * Math.max(0, k - 17);
  X.forEach((x, i) => {
    if (i < 4) letter(f, Math.round(x + 140 - 60 * p - d), 160, 1);
    else if (p > 0) letter(f, Math.round(x + 80 + 50 * (1 - p) - d), 160 + 24 * (1 - p), Math.min(1, p * 2));
  });
  return f;
};
/* Letters that rise one after another again, with a bare I between the words: its stroke is found in every other letter. */
const narrow = k => {
  const f = letters(k),
    p = ease((k - 5 - 3 * 4) / 8);
  if (p > 0)
    for (let j = 0; j < 40; j++)
      for (let i = 0; i < 7; i++) f[Math.min(H - 1, Math.round(160 + 30 * (1 - p)) + j) * W + 218 + i] = 20;
  return f;
};
const at = (seed, x, y) => {
  const h = Math.sin(Math.floor(x / 23) * 12.99 + Math.floor(y / 23) * 78.2 + seed) * 43758.5;
  return 30 + 190 * (h - Math.floor(h));
};
const scene = mix => {
  const f = canvas(0);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const m = mix(x, y);
      f[y * W + x] = m < 0 ? 5 : (1 - m) * at(1, x, y) + m * at(9, x, y);
    }
  return f;
};
const cut = k => scene(() => +(k >= 10)),
  fade = k => scene(() => Math.min(1, Math.max(0, (k - 5) / 12)));
const sweep = k =>
  scene(x => {
    const d = ((k - 5) / 16) * (W + 160) - x;
    return (
      d < 0 ? 0
      : d < 160 ? -1
      : 1
    );
  });
const circle = k => scene((x, y) => +(Math.hypot(x - W / 4, y - H / 2) < (k - 5) * 34));
before(async () => {
  dir = mkdtempSync(join(tmpdir(), "reference-test-"));
  const file = join(dir, "v.mp4"),
    parts = [letters, words, cut, fade, sweep, circle, room, narrow],
    L = 40;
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
      "-c:v",
      "libx264",
      "-crf",
      "10",
      "-pix_fmt",
      "yuv420p",
      file,
    ],
    { input: Buffer.concat(parts.flatMap(f => Array.from({ length: L }, (_, k) => f(k)))), maxBuffer: 1e9 },
  );
  assert.equal(r.status, 0, String(r.stderr));
  got = await study(file, [
    "S.reveal(0, 39)",
    "S.reveal(40, 79)",
    "S.join(80, 119)",
    "S.join(120, 159)",
    "S.join(160, 199)",
    "S.join(200, 239)",
    "S.reveal(240, 279)",
    "S.reveal(280, 319)",
    "S.sum(Array.from({ length: 21 }, (_, k) => [k, 0.3 * (1 - (1 - k / 20) ** 3), 0, 1, 1]))",
    "S.sum([[0, 0, 0, 1, 1], [1, 0, 0, 1, 1]])",
  ]);
});
after(() => rmSync(dir, { recursive: true, force: true }));
const near = (a, b, by, all) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}: ${JSON.stringify(all)}`);

test("reveal finds letters that rise one after another", () => {
  const r = got[0];
  assert.equal(r.unit, "letter", JSON.stringify(r));
  assert.equal(r.units, 8);
  assert.equal(r.order, "first to last");
  near(r["apart s"], 0.1, 0.02, r);
  near(r["each takes s"], 8 / 30, 0.1, r);
  assert.ok(r["rises, in line heights"] > 0.2 && r["rises, in line heights"] < 0.8, JSON.stringify(r));
});
test("reveal finds words that fall, last one first", () => {
  const r = got[1];
  assert.equal(r.unit, "word", JSON.stringify(r));
  assert.equal(r.units, 2);
  assert.equal(r.order, "last to first");
  near(r["apart s"], 8 / 30, 0.04, r);
  assert.ok(r["rises, in line heights"] < -0.1, JSON.stringify(r));
});
test("join knows a cut", () => {
  assert.equal(got[2].kind, "cut", JSON.stringify(got[2]));
  near(got[2].to, 90, 1, got[2]);
});
test("join knows a fade and its length", () => {
  assert.equal(got[3].kind, "fade", JSON.stringify(got[3]));
  near(got[3]["takes s"], 0.4, 0.12, got[3]);
});
test("join knows a sweep, its direction and what hides the change", () => {
  const r = got[4];
  assert.equal(r.kind, "sweep", JSON.stringify(r));
  near(r["direction, degrees"], 0, 10, r);
  near(r["takes s"], 16 / 30, 0.1, r);
  assert.ok(r["neither scene, at most"] > 0.1, JSON.stringify(r));
  assert.match(r["its colour"], /^#0/);
});
test("join knows a circle and its middle", () => {
  const r = got[5];
  assert.equal(r.kind, "opens from a point", JSON.stringify(r));
  near(r.point[0], 0.25, 0.1, r);
  near(r.point[1], 0.5, 0.15, r);
});
test("a bare I does not turn letters into a line that travels", () => {
  const r = got[7];
  assert.equal(r.unit, "letter", JSON.stringify(r));
  assert.equal(r.units, 9);
  assert.equal(r.order, "first to last");
});
/* Seen from the word that makes room, the second one comes from slightly left: it starts 130 px from its place and that word 140. */
test("reveal follows a word that travels and the one that makes room", () => {
  const r = got[6],
    [a, b] = r.words ?? [];
  assert.ok(b, JSON.stringify(r));
  near(b.starts, 248, 1, r);
  near(b.lands, 256, 3, r);
  near(b.side, -0.2, 0.15, r);
  assert.ok(b.rises > 0.2 && b.rises < 0.65, JSON.stringify(r));
  near(r["the line goes sideways, in line heights"], -1.5, 0.25, r);
  assert.equal(r["there from the first frame"], 1);
});
test("sum tells length, distance and where a move is fastest", () => {
  const s = got[8];
  near(s.x, 0.3, 0.001, s);
  assert.ok(s["fastest at"] < 0.1 && s["half way at"] < 0.35 && s["past its end"] === 0, JSON.stringify(s));
  assert.deepEqual(got[9], { "moves s": 0 });
});

const rise = {
    unit: "letter",
    order: "first to last",
    "apart s": 0.03,
    "each takes s": 0.6,
    "rises, in line heights": 0.9,
    "size at start": 1,
    "sharp at start": 1,
    colours: { "at rest": "#111111" },
    "whole s": 1,
  },
  names = l => l.map(q => q.what);
test("colours and the length of the line belong to the film, not to the move", () =>
  assert.deepEqual(unlike(rise, { ...rise, colours: { "at rest": "#fff3c4" }, "whole s": 1.8 }, "exact"), []));
test("paths and unsupported measurements cannot pass an exact match by comparing nothing", () => {
  const raw = [
    [0, 0, 0, 1, 1],
    [1, 0.9, 0, 1, 1],
  ];
  for (const [a, b] of [
    [raw, raw],
    [rise, raw],
    [{ colour: "red" }, { colour: "blue" }],
    [rise, {}],
  ])
    assert.match(unlike(a, b, "exact")[0].what, /no comparable measurements/);
  const move = { kind: "camera", scene: 1, was: raw, close: "exact" };
  assert.match(open({ for: "an app", take: ["camera"], moves: [move] })[0], /S\.sum/);
  assert.deepEqual(unlike({ "moves s": 0 }, { "moves s": 0 }, "exact"), []);
  assert.ok(unlike({ "there at start": 1 }, { "there at start": 1 }, "similar").length);
});
test("a slower move is similar but not exact", () => {
  const mine = { ...rise, "each takes s": 0.8 };
  assert.deepEqual(names(unlike(rise, mine, "exact")), ["each takes s"]);
  assert.deepEqual(unlike(rise, mine, "similar"), []);
});
test("similar may move words where the original moves letters, but keeps order and side", () => {
  assert.deepEqual(unlike(rise, { ...rise, unit: "word", "apart s": 0.1 }, "similar"), []);
  assert.deepEqual(names(unlike(rise, { ...rise, order: "scattered", "rises, in line heights": -0.9 }, "similar")), [
    "order",
    "rises, in line heights",
  ]);
});
test("another kind of transition is never like the original", () => {
  const a = { kind: "sweep", "takes s": 0.6, "direction, degrees": 180 };
  assert.deepEqual(names(unlike(a, { ...a, kind: "fade" }, "similar")), ["kind"]);
  assert.deepEqual(unlike(a, { ...a, "direction, degrees": -175 }, "exact"), []);
  assert.deepEqual(names(unlike(a, { ...a, "direction, degrees": 90 }, "exact")), ["direction, degrees"]);
  assert.deepEqual(unlike(a, { ...a, "direction, degrees": 140 }, "similar"), []);
  assert.deepEqual(names(unlike(a, { ...a, "direction, degrees": 0 }, "similar")), ["direction, degrees"]);
});
test("a sound keeps its pitch or its lack of one", () =>
  assert.deepEqual(
    names(
      unlike(
        { rises: 0.1, falls: 0.2, loudest: { pitch: "none" } },
        { rises: 0.1, falls: 0.2, loudest: { pitch: 440 } },
        "similar",
      ),
    ),
    ["has a pitch"],
  ));
test("nothing is borrowed without context, outside what was asked, or without a scene", () => {
  const move = { name: "a", kind: "text", close: "exact", scene: "1", was: rise };
  assert.deepEqual(open({ for: "an app", take: ["text"], moves: [move] }), []);
  assert.equal(open({ for: "", take: ["text"], moves: [move] }).length, 1);
  assert.equal(open({ for: "an app", take: ["text"], moves: [{ ...move, kind: "colours" }] }).length, 1);
  assert.equal(open({ for: "an app", take: ["text"], moves: [{ ...move, close: "near", scene: "" }] }).length, 2);
  const turn = { ...move, kind: "transitions" },
    list = m => open({ for: "an app", take: ["transitions"], moves: [m] });
  assert.equal(list(turn).length, 1);
  assert.deepEqual(list({ ...turn, layers: [{ theirs: "a pink edge", ours: "a green edge" }] }), []);
});
