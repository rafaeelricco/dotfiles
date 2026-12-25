/* These draw real frames, so they need the browser and take about a minute. */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readdirSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check } from "../lib/check.mjs";
import { clips } from "../lib/clips.mjs";
import { ffmpeg, probe } from "../lib/ffmpeg.mjs";
import { planOf } from "../lib/handoff.mjs";
import { combine, create, cues, deliver, sound, squeeze } from "../lib/make.mjs";
import { project, withPages } from "../lib/page.mjs";
import { pieces } from "../lib/pieces.mjs";
import { look, render } from "../lib/render.mjs";
import { pixels } from "../lib/video.mjs";

const TMP = mkdtempSync(join(tmpdir(), "film-test-"));
after(() => rmSync(TMP, { recursive: true, force: true }));
const film = async (name, js, info = {}) => {
  const d = join(TMP, name);
  mkdirSync(join(d, "src"), { recursive: true });
  writeFileSync(
    join(d, "film.json"),
    JSON.stringify({ title: name, width: 320, height: 180, fps: 60, duration: 1, ...info }),
  );
  writeFileSync(join(d, "src", "film.js"), js);
  return project(d);
};

test("a frame drawn twice, and drawn after other frames, gives the same bytes", async () => {
  const d = join(TMP, "same");
  await create(d, { size: "640x360" });
  const [a, b, c] = await withPages(await project(d), 1, {}, ([p]) =>
    p.evaluate(async () => {
      const shot = async t => {
        await window.film.frame(t);
        const c = document.getElementById("scene").toDataURL("image/png");
        return c;
      };
      const a = await shot(2.8),
        b = await shot(2.8);
      for (const t of [5, 0.1, 3.3]) await shot(t);
      return [a, b, await shot(2.8)];
    }),
  );
  assert.ok(a.length > 20000);
  assert.ok(a === b, "drawn twice");
  assert.ok(a === c, "drawn after others");
});
test("a frame of footage has every picture it needs the first time, and prints the same after other frames", async () => {
  const f = await film(
      "footage",
      `import { clip } from 'kit/footage.js'\nexport default () => ({ draw(t, g) { g.box({ x: 0, y: 0, w: 320, h: 180, tex: clip('raw', t + globalThis.late / 60) }) } })`,
      { duration: 2, clips: { raw: "raw.mp4" } },
    ),
    raw = join(f.root, "raw.mp4");
  await ffmpeg(["-f", "lavfi", "-i", "color=c=white:s=320x180:r=60:d=2", "-pix_fmt", "yuv420p", raw]).done;
  const [first, again, print, later] = await withPages(f, 1, {}, ([p]) =>
    p.evaluate(async () => {
      const shot = async t => {
        await window.film.frame(t);
        return document.getElementById("scene").toDataURL("image/png");
      };
      globalThis.late = 0.9;
      const pair = [await shot(10 / 60), await shot(10 / 60)];
      globalThis.late = 0;
      const print = await window.film.print(60, 120, 60);
      for (let i = 0; i < 30; i++) await shot(i / 60);
      return [...pair, print, await window.film.print(60, 120, 60)];
    }),
  );
  assert.ok(first === again, "a picture of the clip was missing in the first drawing");
  assert.equal(later, print);
});
test("footage is taken again from its file when the film becomes taller", async () => {
  const root = join(TMP, "taller"),
    size = async height => {
      const { a } = await clips({ root, height, fps: 5, clips: { a: "raw.mp4" } }),
        p = probe(join(root, a.dir, "00001.jpg"));
      return [p.width, p.height, a.width, a.height];
    };
  mkdirSync(root);
  await ffmpeg(["-f", "lavfi", "-i", "testsrc=s=320x480:r=5:d=1", "-pix_fmt", "yuv420p", join(root, "raw.mp4")]).done;
  assert.deepEqual(await size(120), [120, 180, 120, 180]);
  assert.deepEqual(await size(240), [240, 360, 240, 360]);
});
test("a clip never clears a folder outside out/clips, by its name or through a link", async () => {
  const root = join(TMP, "escape", "film"),
    kept = join(TMP, "escape", "kept"),
    take = name => clips({ root, height: 120, fps: 5, clips: { [name]: "raw.mp4" } });
  mkdirSync(root, { recursive: true });
  mkdirSync(join(kept, "a"), { recursive: true });
  const files = [join(kept, "note.txt"), join(kept, "a", "note.txt")];
  for (const f of files) writeFileSync(f, "mine");
  await ffmpeg(["-f", "lavfi", "-i", "testsrc=s=160x120:r=5:d=1", "-pix_fmt", "yuv420p", join(root, "raw.mp4")]).done;
  for (const name of ["../../../kept", "..\\kept", "a/b", "..", ".", ""])
    await assert.rejects(take(name), /name of a clip/, name);
  mkdirSync(join(root, "out"));
  symlinkSync(kept, join(root, "out", "clips"), "junction");
  await assert.rejects(take("a"), /leads out of/);
  for (const f of files) assert.ok(existsSync(f), f);
});
test("film.json cannot move the root of its project", async () => {
  const f = await film("rooted", "export default () => ({ draw() {} })", { root: TMP });
  assert.equal(f.root, join(TMP, "rooted"));
});
test("the page reads no file through a link that leads out of the project", async () => {
  const f = await film("links", "export default () => ({ draw() {} })"),
    secret = join(TMP, "secret");
  mkdirSync(secret);
  mkdirSync(join(f.root, "real"));
  for (const d of [secret, join(f.root, "real")]) writeFileSync(join(d, "note.json"), "{}");
  symlinkSync(secret, join(f.root, "away"), "junction");
  symlinkSync(join(f.root, "real"), join(f.root, "near"), "junction");
  const got = await withPages(f, 1, {}, ([p]) =>
    p.evaluate(() => Promise.all(["away", "near", "real"].map(async d => (await fetch(`/${d}/note.json`)).status))),
  );
  assert.deepEqual(got, [404, 200, 200]);
});
test("film.json names no file outside its project, also through a link", async () => {
  const js = "export default () => ({ draw() {} })",
    away = join(TMP, "away");
  mkdirSync(join(away, "in"), { recursive: true });
  for (const f of ["a.mp4", "in/a.mp4"]) writeFileSync(join(away, f), "");
  mkdirSync(join(TMP, "named"));
  symlinkSync(away, join(TMP, "named", "link"), "junction");
  for (const file of ["../away/a.mp4", "link/in/a.mp4"])
    for (const info of [
      { clips: { a: file } },
      { clips: { a: { file } } },
      { pictures: { a: file } },
      { data: { a: file } },
      { fonts: [{ file }] },
      { voice: { file } },
      { music: file },
    ])
      await assert.rejects(film("named", js, info), /outside the project/, JSON.stringify(info));
});
test("a plan is read with the kit of the skill, not with code a project brings", async () => {
  const d = join(TMP, "brought"),
    mark = join(TMP, "ran");
  await create(d, { animatic: true });
  mkdirSync(join(d, "kit"));
  writeFileSync(join(d, "kit", "stage.js"), "");
  writeFileSync(
    join(d, "kit", "shots.js"),
    `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(mark)}, ""); export const faults = () => ["brought"];`,
  );
  const said = await planOf(await project(d)).catch(e => e);
  assert.ok(!existsSync(mark));
  assert.ok(said.plan, String(said));
});
test("footage that does not name its colours keeps them", async () => {
  const root = join(TMP, "unmarked"),
    marked = join(root, "marked.mp4"),
    raw = join(root, "raw.mp4"),
    want = [32, 192, 64];
  mkdirSync(root);
  const tags = v => `h264_metadata=matrix_coefficients=${v}:colour_primaries=${v}:transfer_characteristics=${v}`;
  await ffmpeg([
    "-f",
    "lavfi",
    "-i",
    "color=0x20c040:s=1280x720:r=5:d=1,format=rgb24",
    "-vf",
    "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
    "-c:v",
    "libx264",
    marked,
  ]).done;
  await ffmpeg(["-i", marked, "-c", "copy", "-bsf:v", tags(2), raw]).done;
  assert.equal(probe(raw).matrix, "bt709");
  const { a } = await clips({ root, height: 720, fps: 5, clips: { a: "raw.mp4" } });
  for await (const b of pixels(join(root, a.dir, "00001.jpg"), "scale=1:1,format=rgb24", 3))
    assert.ok(
      [...b].every((v, i) => Math.abs(v - want[i]) < 5),
      `${[...b]}, wanted ${want}`,
    );
});
test("parts join without a gap or a double frame", async () => {
  /* Every frame shows its number as eight squares, black or white. */
  const f = await film(
    "parts",
    `export default () => ({ bg: '#000000', shutter: 0, draw(t, g) { const n = Math.round(t * 60); for (let i = 0; i < 8; i++) if ((n >> i) & 1) g.box({ x: i * 40 - 140, y: 0, w: 40, h: 180, fill: '#ffffff' }) } })`,
    { duration: 1.5 },
  );
  const { file } = await render(f, { parts: 3 }),
    seen = [];
  for await (const b of pixels(file, "scale=8:1:flags=area,format=gray", 8))
    seen.push([...b].reduce((n, v, i) => n | (v > 128 ? 1 << i : 0), 0));
  assert.deepEqual(
    seen,
    Array.from({ length: 90 }, (_, i) => i),
  );
});
test("a broken film says where and why", async () => {
  await assert.rejects(
    look(await film("throws", `export default () => ({\n  draw(t, g) { g.box({ w: none.w }) },\n})`), "0.5"),
    /src\/film\.js:2: none is not defined\n    while drawing 0\.500 s/,
  );
  await assert.rejects(
    look(
      await film(
        "shader",
        `import { PAINTS } from 'kit/paint.js'\nPAINTS.mine = \`vec4 paint(vec2 p, vec2 q) {\n  return vec4(wrong);\n}\`\nexport default () => ({ draw(t, g) { g.paint('mine', { c: ['#ffffff'] }) } })`,
      ),
      "0.5",
    ),
    /src\/film\.js:3: the surface "mine" does not compile/,
  );
  await assert.rejects(
    pieces(await film("second", `export default () => ({ draw(t, g) { if (t > 0.5) none() } })`)),
    /src\/film\.js:1: none is not defined\n    while drawing 0\.[45]\d\d s/,
  );
  await assert.rejects(
    look(await film("empty", "export const a = 1"), "0.5"),
    /^Error: src\/film\.js has to export its film/,
  );
  await assert.rejects(cues(await film("nolist", `export default () => ({ draw() {}, cues: 5 })`)), /cues is a list/);
  await assert.rejects(
    cues(await film("mine", `export default () => ({ draw() {}, cues: () => { throw new Error('mine') } })`)),
    /^Error: src\/film\.js:1: mine$/,
  );
  await assert.rejects(film("palette", "", { palette: ["#fff"] }), /palette colour "#fff"/);
  await assert.rejects(
    film("font", "", { fonts: [{ family: "A", file: "none.woff2" }] }),
    /names the font none\.woff2, but it is not there/,
  );
  await assert.rejects(
    film("picture", "", { pictures: { a: "none.png" } }),
    /names the picture none\.png, but it is not there/,
  );
});

test("only seconds that look different are drawn again, also when the shutter or one frame of the grade changes", async () => {
  const js = (shutter, flash) =>
    `export default () => ({ shutter: ${shutter}, draw(t, g) { g.box({ x: 200 * t - 200, y: 0, w: 40, h: 40, fill: '#ffffff' }) }, grade: (t) => ({ flash: Math.abs(t - 1.05) < 0.005 ? ${flash} : 0 }) })`;
  const drawn = async (s, f) => (await pieces(await film("again", js(s, f), { duration: 2 }))).drawn;
  assert.deepEqual(
    [await drawn(0.5, 0), await drawn(0.5, 0), await drawn(0.5, 1), await drawn(0, 1), await drawn(0, 1)],
    [2, 0, 1, 2, 0],
  );
});
test("a range never joins old seconds with new ones", async () => {
  const colour = c =>
      film(
        "range",
        `export default () => ({ draw(t, g) { g.box({ x: 60 * t, y: 0, w: 200, h: 180, fill: '${c}' }) } })`,
        { duration: 3 },
      ),
    range = { from: 1, to: 2 };
  assert.ok((await pieces(await colour("#c00000"))).file);
  assert.ok((await pieces(await colour("#c00000"), range)).file, "nothing changed, so the picture is whole");
  const changed = await colour("#0000c0");
  await assert.rejects(deliver(changed), /changed after the picture was drawn/);
  const part = await pieces(changed, range);
  assert.deepEqual([part.file, part.drawn, part.missing], [undefined, 1, 2]);
  await assert.rejects(combine(changed), /incomplete/);
  await assert.rejects(deliver(changed), /incomplete/);
  assert.ok(!existsSync(join(changed.root, "out", "range.mp4")));
  const whole = await pieces(changed);
  assert.ok((await deliver(changed)).full.file);
  assert.ok(whole.file);
  assert.equal(whole.drawn, 2);
});
test("a film is drawn by one program at a time, and one that was stopped leaves nothing behind", async () => {
  const f = await film(
      "two",
      `export default () => ({ draw(t, g) { g.box({ x: 100 * t, y: 0, w: 40, h: 40, fill: '#ffffff' }) } })`,
    ),
    run = (...more) =>
      new Promise(ok => {
        let words = "";
        const p = spawn(
          process.execPath,
          [fileURLToPath(new URL("../film.mjs", import.meta.url)), "render", f.root, ...more],
          { env: { ...process.env, FILM_PLACES: "20" } },
        );
        p.stderr.on("data", d => {
          words += d;
        });
        p.on("close", code => ok({ code, words }));
      });
  const both = await Promise.all([run("--all"), run("--all")]);
  assert.deepEqual(both.map(r => r.code).sort(), [0, 1]);
  assert.match(both.find(r => r.code).words, /drawn by another program/);
  const dir = join(f.root, "out", "picture");
  writeFileSync(join(dir, "busy"), "999999");
  writeFileSync(join(dir, "0000.mp4.part.mp4"), "");
  mkdirSync(join(f.root, "out", ".parts-999999"));
  assert.equal((await run()).code, 0);
  assert.equal((await run("--draft")).code, 0);
  assert.deepEqual(
    [...readdirSync(dir), ...readdirSync(join(f.root, "out"))].filter(n => /busy|part/.test(n)),
    [],
  );
});
test("a silent film is joined and handed over, and check tells what changed after it was drawn", async () => {
  const f = await film(
      "silent",
      `export default () => ({ draw(t, g) { g.box({ x: 100 * t, y: 0, w: 40, h: 40, fill: '#ffffff' }) } })`,
      { title: 2025, pictures: {} },
    ),
    out = join(f.root, "out");
  await pieces(f);
  assert.equal(await sound(f), false);
  writeFileSync(join(out, "2025 10 MB.mp4"), "");
  const r = await deliver(f);
  assert.equal(probe(r.full.file).audio, null);
  assert.ok(!existsSync(join(out, "2025 10 MB.mp4")));
  const says = async () => (await check(f.root)).findings.map(x => x.what);
  assert.deepEqual(await says(), ["it has no sound"]);
  utimesSync(join(f.root, "kit", "paint.js"), new Date(), new Date(Date.now() + 5000));
  assert.match((await says()).join(), /kit.paint\.js was changed after the picture was drawn/);
});

/* A calm moving picture with a click every second over a soft chord: nothing in it is wrong. */
const CLICKS = "0.14*sin(2*PI*220*t)+0.12*sin(2*PI*330*t)+0.5*exp(-60*mod(t\\,1))*sin(2*PI*900*t)*gte(t\\,0.5)";
const clean = join(TMP, "clean.mp4"),
  video = (vf, af, out, ...rest) =>
    ffmpeg([
      "-i",
      clean,
      ...(vf ? ["-vf", vf] : []),
      ...(af ? ["-af", af] : []),
      "-c:v",
      "libx264",
      "-crf",
      "14",
      "-preset",
      "veryfast",
      "-pix_fmt",
      "yuv420p",
      "-colorspace",
      "bt709",
      "-color_primaries",
      "bt709",
      "-color_trc",
      "bt709",
      "-color_range",
      "tv",
      "-c:a",
      "aac",
      "-b:a",
      "256k",
      ...rest,
      out,
    ]).done;
const says = async (name, vf, af, want, ...rest) => {
  const f = join(TMP, `${name}.mp4`);
  await video(vf, af, f, ...rest);
  const { findings } = await check(f),
    hit = findings.find(x => want.test(x.what));
  assert.ok(hit, `${name}: ${findings.map(x => x.what).join("; ") || "nothing found"}`);
  return hit;
};

before(
  () =>
    ffmpeg([
      "-f",
      "lavfi",
      "-i",
      "testsrc2=s=640x360:r=60:d=6,hue=s=0.6,drawbox=x=0:y=0:w=640:h=200:color=0x202040:t=fill",
      "-f",
      "lavfi",
      "-i",
      `aevalsrc=${CLICKS}:s=48000:d=6,afade=t=out:st=5.85:d=0.1`,
      "-shortest",
      "-c:v",
      "libx264",
      "-crf",
      "12",
      "-pix_fmt",
      "yuv420p",
      "-colorspace",
      "bt709",
      "-color_primaries",
      "bt709",
      "-color_trc",
      "bt709",
      "-color_range",
      "tv",
      "-c:a",
      "aac",
      "-b:a",
      "256k",
      clean,
    ]).done,
);

test("check stays quiet on a clean film", async () => {
  assert.deepEqual(
    (await check(clean)).findings.map(f => `${f.at} ${f.what}`),
    [],
  );
});
const near = (f, t) => assert.ok(Math.abs(f.at - t) < 0.08, `${f.what} at ${f.at}, planted at ${t}`);
test("check finds a black frame, a white frame and an odd frame", async () => {
  near(await says("black", "drawbox=t=fill:color=black:enable='between(n,130,130)'", null, /empty frame/), 130 / 60);
  near(await says("white", "drawbox=t=fill:color=white:enable='between(n,130,130)'", null, /empty frame/), 130 / 60);
  const letters = [0, 1, 2, 3, 4, 5]
    .map(i => `drawbox=x=${200 + i * 24}:y=${60 + (i % 2) * 14}:w=11:h=40:t=fill:color=white:enable='eq(n,200)'`)
    .join(",");
  near(await says("odd", letters, null, /one frame shows/), 200 / 60);
});
test("check finds a thing that comes at once, also when an open shutter shows half of it first", async () => {
  const box = (a, n) => `drawbox=x=90:y=60:w=130:h=90:t=fill:color=white@${a}:enable='${n}'`;
  near(await says("pop", box(1, "gte(n,200)"), null, /in a single frame/), 200 / 60);
  near(await says("halfpop", `${box(0.5, "eq(n,200)")},${box(1, "gte(n,201)")}`, null, /within two frames/), 200 / 60);
});
test("check takes no slow move under grain for repeated frames, and no transition of the kit for a mistake", async () => {
  const slow = await film(
    "slow",
    `export default () => ({ bg: '#282438', draw(t, g) { g.box({ x: 60 * Math.sin(3 * t), y: 0, w: 60, h: 60, r: 60, fill: '#ffffff' }) }, grade: () => ({ grain: 0.03 }) })`,
    { width: 640, height: 360, duration: 3 },
  );
  await pieces(slow);
  assert.deepEqual(
    (await check(slow.root)).findings.map(x => x.what),
    [],
  );
  const turn = await film(
    "turn",
    `export default () => ({ draw(t, g) { const s = (c, d) => () => { g.box({ x: 0, y: 0, w: 900, h: 600, fill: c }); g.box({ x: 60, y: 40, w: 200, h: 60, fill: d }) }; g.transition('roll', (t - 0.5) / 0.6, s('#0b0b12', '#ffffff'), s('#ff5a36', '#140a06')) } })`,
    { width: 640, height: 360, duration: 1.5 },
  );
  await pieces(turn);
  assert.deepEqual(
    (await check(turn.root)).findings.filter(x => /scene|cut|goes/.test(x.what)).map(x => x.what),
    [],
  );
});
test("check finds a hard cut, and a repeated frame", async () => {
  near(await says("cut", "negate=enable='gte(n,180)',hflip=enable='gte(n,180)'", null, /hard cut/), 3);
  near(
    await says("twice", "select='not(eq(n,150))',setpts='(N+gte(N,150))/60/TB',fps=60", null, /shown twice/),
    150 / 60,
  );
});
test("check finds a picture that stops", async () =>
  near(
    await says(
      "stop",
      "loop=loop=120:size=1:start=120,setpts=N/60/TB,trim=end_frame=360",
      null,
      /nothing moves for (1\.9|2\.0)/,
    ),
    2,
  ));
test("check finds brightness that strobes, and not three flashes a second", async () => {
  await says("strobe", "eq=brightness='-0.5*lt(mod(t*6,1),0.5)':eval=frame", null, /flashes/);
  await assert.rejects(says("slow", "eq=brightness='-0.5*lt(mod(t*2,1),0.5)':eval=frame", null, /flashes/), /slow:/);
});
test("check finds bands in a slow gradient", async () => {
  await says("bands", "geq=lum='16+floor(X/640*6)*3':cb=128:cr=128", null, /band/);
});
test("check finds clipped, quiet, silent and broken sound", async () => {
  await says("clipped", null, "volume=12,alimiter=limit=1:level=0,volume=1", /clipped|peaks/);
  await says("quiet", null, "volume=-20dB", /quiet/);
  await says("abrupt", null, "atrim=end_sample=264192", /cut off at the end/);
  near(await says("silent", null, "volume=0:enable='between(t,2.2,4.2)'", /silent for/), 2.2);
  near(await says("hole", null, "volume=0:enable='between(t,2.5,2.53)'", /a hole of/), 2.5);
});

test("check holds a film against film.json: size, length, cuts, and hits that miss their cue", async () => {
  const js = cuts =>
      `export default () => ({ cuts: ${cuts}, cues: [[1, 'click'], [2, 'click'], [3, 'click']], draw() {} })`,
    info = { width: 640, height: 360, duration: 6 },
    use = async (name, js, info, src) => {
      const f = await film(name, js, info);
      mkdirSync(join(f.root, "out"));
      await ffmpeg(["-i", src, "-c", "copy", join(f.root, "out", `${name}.mp4`)]).done;
      return (await check(f.root)).findings.filter(x => x.stop).map(x => x.what);
    };
  assert.deepEqual(await use("fits", js("[]"), info, clean), []);
  assert.deepEqual(await use("declared", js("[3]"), info, join(TMP, "cut.mp4")), []);
  const wrong = await use("wrong", js("[]"), { ...info, width: 320, height: 180, duration: 5 }, clean);
  assert.ok(wrong.some(w => /640x360/.test(w)) && wrong.some(w => /6\.000 s long/.test(w)), wrong.join("; "));
  const f = await film("late", js("[]"), info);
  mkdirSync(join(f.root, "out", "stems"), { recursive: true });
  await ffmpeg(["-i", clean, "-c", "copy", join(f.root, "out", "late.mp4")]).done;
  await ffmpeg([
    "-f",
    "lavfi",
    "-i",
    "aevalsrc='0.5*exp(-60*mod(t-0.06\\,1))*sin(2*PI*900*t)*gte(t\\,0.5)':s=48000:d=6",
    join(f.root, "out", "stems", "effects.wav"),
  ]).done;
  assert.match(
    (await check(f.root)).findings
      .filter(x => x.stop)
      .map(x => x.what)
      .join("; "),
    /click is heard \d+ ms after its cue/,
  );
});
test("check tells when film.json changed after the sound was made", async () => {
  const f = await film("mixed", `export default () => ({ draw() {} })`, { width: 640, height: 360, duration: 6 }),
    out = n => join(f.root, "out", n),
    at = (file, s) => utimesSync(file, new Date(), new Date(Date.now() + s * 1000)),
    says = async () => (await check(f.root)).findings.map(x => x.what).filter(w => /sound was made/.test(w));
  mkdirSync(join(f.root, "out"));
  await ffmpeg(["-i", clean, "-vn", out("sound.wav")]).done;
  await ffmpeg(["-i", clean, "-an", "-c", "copy", out("picture.mp4")]).done;
  await ffmpeg(["-i", clean, "-c", "copy", out("mixed.mp4")]).done;
  at(out("sound.wav"), 10);
  at(out("picture.mp4"), 30);
  at(out("mixed.mp4"), 40);
  assert.deepEqual(await says(), []);
  at(join(f.root, "film.json"), 20);
  assert.deepEqual(await says(), ["film.json was changed after the sound was made; run sound"]);
});
test("the size of a video is the size people see", async () => {
  const stored = join(TMP, "stored.mp4"),
    turned = join(TMP, "turned.mp4"),
    wide = join(TMP, "wide.mp4");
  await ffmpeg(["-i", clean, "-t", "0.5", "-an", "-c", "copy", stored]).done;
  await ffmpeg(["-display_rotation", "90", "-i", stored, "-c", "copy", turned]).done;
  await ffmpeg(["-i", stored, "-vf", "scale=320:360,setsar=2", "-pix_fmt", "yuv420p", wide]).done;
  assert.deepEqual(
    [turned, wide].map(f => (p => [p.width, p.height])(probe(f))),
    [
      [360, 640],
      [640, 360],
    ],
  );
  await check(turned);
  await check(wide);
});
test("a smaller copy stays under the size asked for and keeps every frame", async () => {
  const out = join(TMP, "small.mp4"),
    { size } = await squeeze(clean, out, 900e3);
  assert.ok(size <= 900e3 && size > 500e3, String(size));
  assert.equal(probe(out).frames, probe(clean).frames);
});
