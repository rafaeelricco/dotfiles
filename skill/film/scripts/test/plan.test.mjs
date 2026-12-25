/* The plan of an animatic: what is said about it has to be what is drawn. The last tests draw real frames. */
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as say from "../../assets/kit/shots.js";
import { ffmpeg, probe } from "../lib/ffmpeg.mjs";
import { choose, gaps, handoff, partsOf, sheetsOf } from "../lib/handoff.mjs";
import { create } from "../lib/make.mjs";
import { project, withPages } from "../lib/page.mjs";
import { render } from "../lib/render.mjs";
import { boundaries, match, rangeOf, takes, takesSound } from "../lib/takes.mjs";

const { body, cameraAt, cameraWords, faults, fovOf, placeWords, POSES, seenAt, thingAt } = say,
  TMP = process.env.KEEP ?? mkdtempSync(join(tmpdir(), "plan-test-"));
after(() => process.env.KEEP || rmSync(TMP, { recursive: true, force: true }));
const near = (a, b, by, what = "") => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
const shot = (o = {}) => ({ from: 0, to: 2, lens: 50, camera: { at: [0, 1, 10], look: [0, 1, 0] }, ...o }),
  plan = (shots, things = { box: { size: [1, 2, 1] } }) => ({ things, shots });

test("a lens has the angle of a full-frame camera, on the longer side", () => {
  near(fovOf(50, 1800, 1200), 27, 0.1);
  near(fovOf(50, 1200, 1800), 39.6, 0.1);
});
test("a camera keeps its speed through a cut, and two equal keys are a rest", () => {
  const p = plan([
    shot({
      camera: [
        [0, { at: [0, 1, 10], look: [0, 1, 0] }],
        [2, { at: [0, 1, 6] }],
      ],
    }),
  ]);
  near(cameraAt(p, 0.5).at[2], 9, 1e-6);
  const q = plan([
    shot({
      move: {
        box: [
          [0, { at: [0, 0, 0] }],
          [1, { at: [0, 0, 0] }],
          [2, { at: [3, 0, 0] }],
        ],
      },
    }),
  ]);
  near(thingAt(q, 0.9, "box").at[0], 0, 1e-9);
  assert.ok(thingAt(q, 1.1, "box").at[0] < 0.1);
});
test("a thing stays where the last shot left it and looks where it went", () => {
  const p = plan([
    shot({
      move: {
        box: [
          [0, { at: [0, 0, 0] }],
          [2, { at: [4, 0, 0], pose: "sit" }],
        ],
      },
    }),
    shot({ from: 2, to: 3 }),
  ]);
  assert.deepEqual(thingAt(p, 2.5, "box").at, [4, 0, 0]);
  near(thingAt(p, 1, "box").turn, 90, 1e-6);
  near(thingAt(p, 2.5, "box").turn, 90, 1e-6);
  assert.equal(thingAt(p, 2.5, "box").pose.hip, POSES.sit.hip);
});
test("what is carried goes and turns with its carrier, until a shot lets it go", () => {
  const things = { cart: { size: [1, 1, 1] }, box: { size: [1, 1, 1], on: "cart", at: [0, 1, 2] } },
    p = plan(
      [
        shot({
          move: {
            cart: [
              [0, { at: [0, 0, 0] }],
              [2, { at: [4, 0, 0] }],
            ],
          },
        }),
        shot({ from: 2, to: 3, on: { box: null }, move: { box: [[2, { at: [9, 0, 9] }]] } }),
      ],
      things,
    );
  thingAt(p, 1, "box").at.forEach((v, i) => near(v, [4, 1, 0][i], 1e-6));
  assert.deepEqual(thingAt(p, 2.5, "box").at, [9, 0, 9]);
});
test("a body stands on the ground in every pose and is as tall as it says", () => {
  for (const [name, pose] of Object.entries(POSES)) {
    const b = body(1.8, pose),
      low = Math.min(...[...b.legs, ...b.arms].flat().map(p => p[1]), b.hips[1]);
    assert.ok(low > -0.05 && low < 0.2, `${name} ${low}`);
  }
  near(body(1.8, POSES.stand).head[1] + 0.065 * 1.8, 1.8, 0.02);
});
test("words name side, size, cut edges and the way of the camera", () => {
  const p = plan([
    shot({
      camera: [
        [0, { at: [2, 1, 10], look: [2, 1, 0] }],
        [2, { at: [2, 1.8, 5], look: [2, 1.8, 0] }],
      ],
    }),
  ]);
  assert.match(placeWords(p, p.shots[0], "box", 1920, 1080), /^the box stays LEFT, growing from/);
  assert.match(
    cameraWords(p, p.shots[0]),
    /50 mm lens, 1 m above the ground, level, .*moves forward 5 m, rises from 1 m to 1.8 m$/,
  );
  const q = plan([
    shot({ camera: { at: [0, 30, 0], look: "box" } }),
    shot({
      from: 2,
      to: 4,
      with: "box",
      move: {
        box: [
          [2, { at: [0, 0, 0] }],
          [4, { at: [6, 0, 0] }],
        ],
      },
    }),
  ]);
  assert.match(cameraWords(q, q.shots[0]), /looking straight down, .*does not move/);
  assert.match(cameraWords(q, q.shots[1]), /travels with the box at 3 m a second$/);
  const c = plan([
    shot({
      camera: [
        [0, { at: [0, 1, 5], look: "box" }],
        [1, { at: [3.54, 1, 3.54] }],
        [2, { at: [5, 1, 0] }],
      ],
    }),
  ]);
  assert.match(cameraWords(c, c.shots[0]), /circles the box by 90 degrees, to its own right/);
  assert.equal(seenAt(plan([shot({ camera: { at: [0, 1, 10], look: [0, 1, 20] } })]), 1, "box", 1920, 1080), null);
});
test("a camera that returns to its start describes both legs", () => {
  const s = shot({
    camera: [
      [0, shot().camera],
      [1, { at: [0, 1, 8] }],
      [2, { at: [0, 1, 10] }],
    ],
  });
  assert.match(cameraWords(plan([s]), s), /moves forward 2 m, then moves back 2 m/);
});
test("handoff includes a subject visible only between the ends, even away from the middle", async () => {
  const d = join(TMP, "crossing");
  await create(d, { animatic: true, fps: 120 });
  const film = await project(d),
    p = JSON.parse(readFileSync(join(d, "shots.json"), "utf8"));
  p.things = { ball: { is: "a yellow ball", shape: "ball", size: [1, 1, 1] } };
  p.shots = [
    shot({
      ...p.shots[0],
      to: film.duration,
      camera: shot().camera,
      move: {
        ball: [
          [0, { at: [-10, 0, 0] }],
          [0.5, { at: [10, 0, 0] }],
        ],
      },
    }),
  ];
  const save = () => writeFileSync(join(d, "shots.json"), JSON.stringify(p));
  save();
  const [part] = (await handoff(film)).parts;
  assert.match(part.prompt, /a yellow ball/);
  assert.match(part.prompt, /appears from LEFT to RIGHT/);
  assert.match(part.prompt, /Exactly 1 ball/);
  assert.ok(part.images.includes("assets/sheets/ball-three-quarter.png"));
  p.shots[0].hide = ["ball"];
  save();
  const [empty] = (await handoff(film)).parts;
  assert.doesNotMatch(empty.prompt, /COUNT\.|SUBJECTS\.|a yellow ball/);
  assert.deepEqual(empty.images, ["assets/sheets/place-wide.png"]);
});
test("a pan has the side it goes to", () => {
  const p = plan([
    shot({
      camera: [
        [0, { at: [0, 1, 10], look: [0, 1, 0] }],
        [2, { look: [5, 1, 0] }],
      ],
    }),
  ]);
  assert.match(cameraWords(p, p.shots[0]), /pans right 27 degrees$/);
});
test("faults are named, all of them", () => {
  assert.deepEqual(faults(plan([shot()]), { duration: 2 }), []);
  assert.match(faults({}).join(), /no shots/);
  const bad = plan(
    [shot({ camera: { at: [0, 1], look: "tree" }, move: { box: [[5, { pose: "fly" }]] } }), shot({ from: 3, to: 4 })],
    { box: { shape: "blob" } },
  );
  const text = faults(bad, { duration: 9 }).join("\n");
  for (const r of [
    /needs at and look|at is/,
    /no thing "tree"/,
    /no pose/,
    /outside the shot/,
    /starts at 3/,
    /no shape/,
    /duration of 9/,
  ])
    assert.match(text, r);
});
test("parts end between shots, and a shot that is too long is refused", () => {
  const S = [0, 3, 5, 9].map((from, i, a) => ({ from, to: a[i + 1] ?? 12 }));
  assert.deepEqual(
    partsOf(S, 6).map(p => p.length),
    [2, 1, 1],
  );
  assert.equal(partsOf(S).length, 1);
  assert.throws(() => partsOf(S, 3.5), /longer than the 3.5 s/);
});
test("with few places every subject gets a picture before any gets two", () => {
  const all = sheetsOf({
    things: { Rin: { is: "a", shape: "person" }, box: { is: "b" }, wall: { is: "c", scenery: true } },
    place: { is: "d" },
  });
  assert.equal(all.length, 6);
  assert.deepEqual(
    choose(all, 4).map(s => `${s.of} ${s.view}`),
    ["Rin face front", "Rin face side", "box three-quarter", "place wide"],
  );
  assert.equal(all[1].after, all[0].file);
});
test("a take is matched to its part, and a stray cut is told", () => {
  const p = plan([shot(), shot({ from: 2, to: 4 })]);
  assert.deepEqual(rangeOf("shot-2 a.mp4", p), { from: 2, to: 4 });
  assert.equal(rangeOf("holiday.mp4", p), null);
  assert.throws(() => rangeOf("shot-7.mp4", p), /no shot 7/);
  assert.throws(() => rangeOf("part-1.mp4", p), /no part 1/);
  assert.deepEqual(match([2, 5], [2.2, 3.4]), { cuts: [{ want: 2, got: 2.2, late: 0.2 }, { want: 5 }], extra: [3.4] });
});

test("nearby cuts keep their order and missing cuts leave no negative lengths", () => {
  const pair = match([1, 1.2], [0.7, 1.1]);
  assert.deepEqual(
    pair.cuts.map(c => c.got),
    [0.7, 1.1],
  );
  assert.deepEqual(pair.extra, []);
  assert.deepEqual(match([1, 1.2], [1.15]).cuts, [{ want: 1 }, { want: 1.2, got: 1.15, late: -0.05 }]);
  const times = boundaries([{ want: 1, got: 1.3 }, { want: 1.2 }, { want: 2 }], 1.6);
  assert.equal(times.length, 5);
  assert.ok(times.every((t, i) => !i || t > times[i - 1]));
  assert.equal(times.at(-1), 1.6);
});

test("the starter says everything a model needs, and its text starts each part at 0", async () => {
  const d = join(TMP, "start");
  await create(d, { animatic: true, size: "640x360" });
  const film = await project(d),
    r = await handoff(film, { seconds: 6, images: 5 }),
    [a, b] = r.parts;
  assert.deepEqual(gaps(JSON.parse(readFileSync(join(d, "shots.json"), "utf8"))), []);
  assert.equal(r.parts.length, 2);
  assert.equal(a.images.length, 5);
  assert.ok(a["left out"].length > 0);
  assert.match(b.prompt, /SHOT 1, 0\.0 to 3\.0 s/);
  assert.match(b.prompt, /from 1\.6 to 2\.6 s the old man says, very softly/);
  assert.ok(!/courier/.test(b.prompt.split("SUBJECTS")[1].split("PLACE")[0]), "a part names only who is in it");
  assert.ok(!/undefined|NaN|null/.test(a.prompt + b.prompt + readFileSync(join(r.dir, "sheets.md"), "utf8")));
  const p = JSON.parse(readFileSync(join(d, "shots.json"), "utf8"));
  delete p.shots[1].light;
  p.shots[2].says[0].to = 7.7;
  writeFileSync(join(d, "shots.json"), JSON.stringify(p));
  await assert.rejects(handoff(film), /shot 2: "light" is empty\nshot 3: .* words a second/);
});
test("a thing is drawn where the plan says it is, also carried, turned and in a tall frame", async () => {
  for (const [w, h] of [
    [640, 360],
    [360, 640],
  ]) {
    const d = join(TMP, `drawn-${w}`),
      p = {
        sky: "#000000",
        things: {
          cart: { size: [0.5, 0.2, 0.5], colour: "#000000" },
          box: { size: [0.8, 1.2, 0.5], colour: "#ff0000", on: "cart", at: [0, 0.4, 0.6] },
          who: { shape: "person", size: [0.5, 1.7, 0.4], colour: "#0000ff" },
        },
        shots: [
          {
            from: 0,
            to: 2,
            lens: 24,
            camera: [
              [0, { at: [2, 2, 8], look: [0, 1, 0] }],
              [2, { at: [-1, 1, 6] }],
            ],
            move: {
              cart: [
                [0, { at: [-1.2, 0, 0], turn: 20 }],
                [2, { at: [0.5, 0, 0.5], turn: 70 }],
              ],
              who: [
                [0, { at: [-2.6, 0, -1], turn: 200, pose: "sit" }],
                [2, { at: [-2.4, 0, -1], pose: "reach", lean: 20, roll: 30 }],
              ],
            },
          },
        ],
      };
    mkdirSync(join(d, "src"), { recursive: true });
    writeFileSync(join(d, "shots.json"), JSON.stringify(p));
    writeFileSync(
      join(d, "film.json"),
      JSON.stringify({ title: "drawn", width: w, height: h, fps: 24, duration: 2, data: { shots: "shots.json" } }),
    );
    writeFileSync(join(d, "src", "film.js"), 'export { animatic as default } from "kit/animatic.js";');
    const seen = await withPages(await project(d), 1, {}, ([page]) =>
      page.evaluate(async () => {
        const c = document.createElement("canvas"),
          scene = document.getElementById("scene"),
          x = c.getContext("2d"),
          out = [];
        c.width = scene.width;
        c.height = scene.height;
        for (const t of [0.2, 1, 1.8]) {
          await window.film.frame(t, { least: 16, most: 16, shutter: 0 });
          x.drawImage(scene, 0, 0);
          const { data: d } = x.getImageData(0, 0, c.width, c.height);
          for (const [name, i] of [
            ["box", 0],
            ["who", 2],
          ]) {
            const B = [1e9, 1e9, -1, -1];
            for (let y = 0; y < c.height; y++)
              for (let q = 0; q < c.width; q++) {
                const k = (y * c.width + q) * 4;
                if (d[k + i] > 25 && d[k + i] > 2.5 * Math.max(d[k + ((i + 2) % 4 === 3 ? 0 : (i + 2) % 4)], d[k + 1]))
                  ((B[0] = Math.min(B[0], q)),
                    (B[1] = Math.min(B[1], y)),
                    (B[2] = Math.max(B[2], q + 1)),
                    (B[3] = Math.max(B[3], y + 1)));
              }
            out.push([t, name, B[0] / c.width, B[1] / c.height, B[2] / c.width, B[3] / c.height]);
          }
        }
        return out;
      }),
    );
    for (const [t, name, x0, y0, x1, y1] of seen) {
      const s = seenAt(p, t, name, w, h),
        what = `${w}x${h} ${name} at ${t}: ${JSON.stringify(s)} drawn ${[x0, y0, x1, y1].map(v => v.toFixed(3))}`;
      near((x0 + x1) / 2, s.x, 0.02, what);
      near((y0 + y1) / 2, s.y, 0.02, what);
      near(x1 - x0, s.wide, 0.035, what);
      near(y1 - y0, s.tall, 0.035, what);
    }
  }
});
test("a take that came back is measured, laid beside the boxes, and then stands in the film with its sound", async () => {
  const d = join(TMP, "back");
  await create(d, { animatic: true, size: "640x360", fps: 24 });
  const film = await project(d),
    { file } = await render(film, { to: 6 }),
    take = join(d, "assets", "takes", "part-1 a.mp4");
  await handoff(film, { seconds: 6 });
  mkdirSync(join(d, "assets", "takes"), { recursive: true });
  /* The model held the first shot for five frames more and tinted everything green. */
  await ffmpeg([
    "-i",
    file,
    "-f",
    "lavfi",
    "-i",
    "sine=f=300:r=48000",
    "-vf",
    "setpts='PTS+if(gte(T,3.49),5/24/TB,0)',fps=24,colorchannelmixer=.5:0:0:0:0:1:0:0:0:0:.5:0",
    "-t",
    "6.2",
    "-shortest",
    take,
  ]).done;
  const [r] = await takes(film);
  assert.equal(r.cuts.length, 1);
  near(r.cuts[0].late, 5 / 24, 0.05, JSON.stringify(r.cuts));
  assert.deepEqual(r.extra, []);
  assert.equal(r.rows.length, 2);
  assert.equal(r.rows[0].camera.kind, "still", JSON.stringify(r.rows));
  const [side] = r.sheets.map(probe);
  assert.ok(side.width > 2000 && existsSync(r.sheets[0]));
  const info = JSON.parse(readFileSync(join(d, "film.json"), "utf8")),
    p = JSON.parse(readFileSync(join(d, "shots.json"), "utf8"));
  info.clips = { a: "assets/takes/part-1 a.mp4" };
  p.shots[1].take = { clip: "a", from: r.rows[1].from };
  writeFileSync(join(d, "film.json"), JSON.stringify(info));
  writeFileSync(join(d, "shots.json"), JSON.stringify(p));
  const now = await project(d),
    tint = await withPages(now, 1, {}, ([page]) =>
      page.evaluate(async () => {
        const x = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d"),
          out = [];
        for (const t of [3.3, 3.6, 5.8, 6.2]) {
          await window.film.frame(t);
          x.drawImage(document.getElementById("scene"), 0, 0, 640, 360, 0, 0, 1, 1);
          const [r, g, b] = x.getImageData(0, 0, 1, 1).data;
          out.push(g > 1.3 * Math.max(r, b));
        }
        return out;
      }),
    );
  assert.deepEqual(tint, [false, true, true, false], "only the second shot is footage");
  const wav = await takesSound(now);
  near(probe(wav).duration, 9, 0.01);
});
