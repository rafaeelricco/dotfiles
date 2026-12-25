import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { software } from "../lib/doctor.mjs";
import { font, unpack } from "../lib/font.mjs";
import { exported, list } from "../lib/list.mjs";
import { beats, create, fileName } from "../lib/make.mjs";
import { project, SKILL } from "../lib/page.mjs";
import { line, myTurn } from "../lib/queue.mjs";
import { grid, moments, pagesOf, stretch } from "../lib/render.mjs";
import { frameNumbers } from "../lib/sheet.mjs";
import { shaderFault, why } from "../lib/why.mjs";

const KIT = join(SKILL, "assets", "kit"),
  folder = t => {
    const d = mkdtempSync(join(tmpdir(), "film-test-"));
    t.after(() => rmSync(d, { recursive: true, force: true }));
    return d;
  };

test("moments: single times, a range at every frame, a range with a rate", () => {
  assert.deepEqual(moments("1.2,3"), [1.2, 3]);
  for (const fps of [24, 60, 120, 240]) assert.equal(moments("1:2", fps).length, fps);
  assert.deepEqual(moments("0:1:4"), [0, 0.25, 0.5, 0.75]);
  for (const bad of ["", "a", "2:1", "1:2:0", "1,,2", undefined]) assert.throws(() => moments(bad), /is not a time/);
});
test("review ranges align to rendered frames and keep every variable-rate picture", () => {
  assert.deepEqual(moments("0.01:0.1", 24), [1 / 24, 2 / 24]);
  const T = [0, 0.01, 0.02, 0.09, 0.11, 0.14];
  assert.deepEqual(frameNumbers("0:0.11", T, 40), [0, 1, 2, 3]);
  assert.deepEqual(frameNumbers("0.11:0.2", T, 40), [4, 5]);
  assert.deepEqual(frameNumbers("0:0.2:10", T, 40), [0, 3]);
  assert.deepEqual(frameNumbers("0.02,0.11", T, 40), [2, 4]);
  assert.throws(() => frameNumbers("0:", T, 40), /is not a time/);
});
test("a part of a film lies inside it and has at least one frame", () => {
  const f = { duration: 6, fps: 60 };
  assert.deepEqual(stretch(f, 1, 2), [60, 120]);
  assert.deepEqual(stretch(f, 1, 1.001), [60, 61]);
  assert.deepEqual(stretch(f), [0, 360]);
  for (const [a, b] of [
    [5, 2],
    [90, 95],
    [-1, 2],
    [0, 7],
  ])
    assert.throws(() => stretch(f, a, b), /is no part of a film of 6 s/);
});
test("a bpm without a song is the tempo of the song in film.json", async t => {
  const root = folder(t),
    rate = 22050,
    pcm = Buffer.alloc(rate * 12 * 2);
  /* a click on each beat at 100 a minute, a softer one between them */
  for (let k = 0; k < 40; k++)
    for (let i = 0; i < 400; i++)
      pcm.writeInt16LE(
        Math.round((k % 2 ? 9000 : 26000) * Math.sin(i * 0.5) * Math.exp(-i / 90)),
        2 * (Math.round(k * 0.3 * rate) + i),
      );
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + pcm.length, 4);
  head.write("WAVEfmt ", 8);
  [
    [16, 4],
    [1, 2],
    [1, 2],
    [rate, 4],
    [rate * 2, 4],
    [2, 2],
    [16, 2],
  ].reduce((at, [v, n]) => head.writeUIntLE(v, at, n), 16);
  head.write("data", 36);
  head.writeUInt32LE(pcm.length, 40);
  mkdirSync(join(root, "sound"));
  writeFileSync(join(root, "sound", "song.wav"), Buffer.concat([head, pcm]));
  writeFileSync(join(root, "film.json"), JSON.stringify({ duration: 12, music: { file: "sound/song.wav" } }));
  /* The clicks alone read as 100, so 200 comes out only when the number arrives. */
  beats({ root }, undefined, 200);
  assert.ok(Math.abs(JSON.parse(readFileSync(join(root, "out", "beats.json"))).bpm - 200) < 2);
  /* A kit that came with the project is not run here. */
  mkdirSync(join(root, "kit", "sound"), { recursive: true });
  writeFileSync(join(root, "kit", "stage.js"), "");
  writeFileSync(
    join(root, "kit", "sound", "beats.py"),
    `import pathlib\npathlib.Path(${JSON.stringify(join(root, "ran"))}).touch()\n`,
  );
  beats({ root }, undefined, 200);
  assert.ok(!existsSync(join(root, "ran")));
});
test("a sheet page holds at most `per` pictures and loses none", () => {
  assert.deepEqual(pagesOf([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.equal(grid(1, 1920).W, 1920);
});
test("the queue lets in as many as there are places, in the order they came", () => {
  const q = line(["3_30_2", "1_10_2", "2_20_2"], () => true);
  assert.deepEqual(
    q.map(k => k.pid),
    [10, 20, 30],
  );
  assert.deepEqual(
    q.map(k => myTurn(q, k.n, 4)),
    [true, true, false],
  );
});
test("the queue forgets programs that have ended, and one that asks for too much still gets its turn", () => {
  const q = line(["1_10_4", "2_20_9"], pid => pid === 20);
  assert.deepEqual(
    q.map(k => k.pid),
    [20],
  );
  assert.ok(myTurn(q, "2_20_9", 4));
});
test("programs that come at the same time share the places", async t => {
  const d = folder(t),
    js = `import { queue } from ${JSON.stringify(new URL("../lib/queue.mjs", import.meta.url).href)}; import { appendFileSync } from 'node:fs'; const say = (s) => appendFileSync(${JSON.stringify(join(d, "log"))}, s + '\\n'); await queue(2, async () => { say('2'); await new Promise((r) => setTimeout(r, 300)); say('-2') })`;
  await Promise.all(
    Array.from(
      { length: 5 },
      () =>
        new Promise((ok, no) =>
          spawn(process.execPath, ["--input-type=module", "-e", js], {
            env: { ...process.env, TEMP: d, TMP: d, TMPDIR: d, FILM_PLACES: "4" },
            stdio: "inherit",
          }).on("close", c => (c ? no(new Error(`exit ${c}`)) : ok())),
        ),
    ),
  );
  let used = 0,
    most = 0;
  const seen = readFileSync(join(d, "log"), "utf8").trim().split("\n");
  for (const n of seen) most = Math.max(most, (used += Number(n)));
  assert.equal(seen.length, 10);
  assert.equal(used, 0);
  assert.equal(most, 4);
});
test("a title becomes a file name every system takes", () => {
  assert.equal(fileName("A: b/c?"), "A b c");
  assert.equal(fileName("con"), "con film");
  assert.equal(fileName("picture"), "picture film");
  assert.equal(fileName("Cut"), "Cut film", "out/cut.mp4 is the edited recording");
  assert.equal(fileName("..."), "film");
});
test("the list holds every entry the kit really has", async () => {
  const { kinds } = list(KIT),
    names = k =>
      kinds
        .find(q => q.kind === k)
        .entries.map(e => e.name)
        .sort(),
    real = (file, table) => import(pathToFileURL(join(KIT, file))).then(m => Object.keys(m[table]).sort());
  for (const [kind, file, table] of [
    ["surfaces", "paint.js", "PAINTS"],
    ["clouds", "paint.js", "DUST"],
    ["effects", "fx.js", "FX"],
    ["transitions", "transitions.js", "TRANSITIONS"],
  ])
    assert.deepEqual(names(kind), await real(file, table), kind);
  for (const k of kinds) assert.ok(k.entries.length, k.kind);
});
test("a call with one name and no brackets is listed with that name", () => {
  const src = "/* a */\nexport const one = f => {\n  go(f);\n};\n/* b */\nexport const TWO = { x: 1 };\n";
  assert.deepEqual(
    exported(src).map(e => e.takes),
    ["(f)", ": x"],
  );
});
test("every entry of the kit has a comment", () => assert.deepEqual(list(KIT).missing, []));
test("an error names the line of the film and what was not found", () => {
  assert.match(
    why(
      `TypeError: x is not a function\n    at a (http://127.0.0.1:5/kit/stage.js:9:1)\n    at b (http://127.0.0.1:5/src/film.js:4:2)`,
      { src: folderless, kit: KIT, lost: [] },
    ),
    /src\/film\.js:4: x is not a function \(inside kit\/stage\.js:9\)/,
  );
});
const folderless = join(SKILL, "assets", "starter", "src");
test("software graphics are told from a graphics card", () => {
  assert.ok(software("ANGLE (Google, Vulkan 1.3 (SwiftShader Device))"));
  assert.ok(!software("ANGLE (NVIDIA, NVIDIA GeForce RTX 3060)"));
});
test("a new film never overwrites one that exists", async t => {
  const d = join(folder(t), "a");
  await create(d, { size: "1080x1920" });
  assert.equal((await project(d)).height, 1920);
  await assert.rejects(create(d), /already holds a film/);
  await assert.rejects(create(join(d, "b"), { size: "11x10" }), /not a size/);
});

/* A registry on this computer with one variable and one static package, so nothing is fetched from the network. */
const tar = files =>
  gzipSync(
    Buffer.concat([
      ...Object.entries(files).flatMap(([name, body]) => {
        const b = Buffer.from(body),
          h = Buffer.alloc(512);
        h.write(`package/${name}`);
        h.write("0000644\0", 100);
        h.write(b.length.toString(8).padStart(11, "0") + "\0", 124);
        h.write("00000000000\0", 136);
        h.write("        0", 148);
        h.write("ustar\u000000", 257);
        h.write(
          h
            .reduce((s, v) => s + v, 0)
            .toString(8)
            .padStart(6, "0") + "\0 ",
          148,
        );
        return [h, b, Buffer.alloc((512 - (b.length % 512)) % 512)];
      }),
      Buffer.alloc(1024),
    ]),
  );
const meta = {
  id: "test-sans",
  family: "Test Sans",
  subsets: ["latin", "greek"],
  weights: [400, 700],
  styles: ["normal", "italic"],
  license: { type: "OFL-1.1" },
};
const shelf = {
  "@fontsource-variable/test-sans": tar({
    "package.json": '{"name":"@fontsource-variable/test-sans","version":"1.0.0"}',
    "metadata.json": JSON.stringify({ ...meta, variable: { wght: { min: "300", max: "800" } } }),
    LICENSE: "open",
    "files/test-sans-latin-wght-normal.woff2": "wOF2v",
  }),
  "@fontsource/test-sans": tar({
    "package.json": '{"name":"@fontsource/test-sans","version":"1.0.0"}',
    "metadata.json": JSON.stringify(meta),
    LICENSE: "open",
    ...Object.fromEntries(
      ["400-normal", "700-normal", "400-italic"].flatMap(s =>
        ["woff2", "woff"].map(k => [`files/test-sans-latin-${s}.${k}`, `wOF2${s}`]),
      ),
    ),
  }),
};
test("a tar file is unpacked to its bytes", () =>
  assert.equal(
    unpack(shelf["@fontsource/test-sans"])["files/test-sans-latin-400-italic.woff"].toString(),
    "wOF2400-italic",
  ));
test("font fetches the files, the licence and names them in film.json, also for two callers at once", async t => {
  const server = createServer((q, r) => {
    const name = decodeURIComponent(q.url.slice(1)).replace(/\.tgz$/, ""),
      b = shelf[name],
      base = `http://127.0.0.1:${server.address().port}`;
    if (!b) return r.writeHead(404).end("{}");
    if (q.url.endsWith(".tgz")) return r.end(b);
    r.setHeader("content-type", "application/json");
    r.end(
      JSON.stringify({
        name,
        "dist-tags": { latest: "1.0.0" },
        versions: {
          "1.0.0": {
            name,
            version: "1.0.0",
            dist: {
              tarball: `${base}/${encodeURIComponent(name)}.tgz`,
              integrity: `sha512-${createHash("sha512").update(b).digest("base64")}`,
            },
          },
        },
      }),
    );
  });
  await new Promise(ok => server.listen(0, "127.0.0.1", ok));
  const cache = folder(t),
    was = { ...process.env };
  t.after(() => {
    server.close();
    server.closeAllConnections();
    process.env = was;
  });
  Object.assign(process.env, {
    npm_config_registry: `http://127.0.0.1:${server.address().port}/`,
    npm_config_cache: cache,
    npm_config_update_notifier: "false",
  });
  const make = async n => {
      const d = join(folder(t), n);
      await create(d);
      return project(d);
    },
    [a, b] = [await make("a"), await make("b")];
  await Promise.all([font(a, "Test Sans"), font(b, "Test Sans", "400i,700")]);
  const fonts = f =>
    JSON.parse(readFileSync(join(f.root, "film.json"), "utf8")).fonts.filter(q => q.family === "Test Sans");
  assert.deepEqual(fonts(a), [
    { family: "Test Sans", file: "assets/fonts/test-sans-latin-wght-normal.woff2", weight: "300 800" },
  ]);
  assert.deepEqual(
    fonts(b).map(q => [q.weight, q.style]),
    [
      ["400", "italic"],
      ["700", undefined],
    ],
  );
  for (const f of ["test-sans-latin-700-normal.woff", "test-sans-LICENSE.txt"])
    assert.ok(existsSync(join(b.root, "assets", "fonts", f)), f);
  await font(a, "Test Sans");
  assert.equal(fonts(a).length, 1);
  const c = await make("c");
  await Promise.all(["400", "700", "400i"].map(w => font(c, "Test Sans", w)));
  assert.equal(fonts(c).length, 3);
  await assert.rejects(font(a, "No Such Face"), /has no "No Such Face"/);
  await assert.rejects(font(a, "Test Sans", "900"), /no weight 900; it has 400, 700/);
});
