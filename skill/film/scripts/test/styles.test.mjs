/* The catalog of styles: one form for all, nothing half done, nothing of the product, and the nearest style first. */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ffmpeg, probe } from "../lib/ffmpeg.mjs";
import { learn } from "../lib/shots.mjs";
import { blanks, brief, coloursApart, distance, keep, like, movesApart, read, shelf, styles } from "../lib/styles.mjs";

let dir, at;
before(() => {
  dir = mkdtempSync(join(tmpdir(), "styles-test-"));
  at = join(dir, "catalog");
});
after(() => rmSync(dir, { recursive: true, force: true }));
const DONE = "# Style\n\nIs it cold? Always, ~35 mm.\n";
const look = (light, colour, o = {}) => ({
  videos: [{ file: "a.mp4", shape: 1.78 }],
  together: {
    light: { usual: light, from: light, to: light, shared: true },
    "shot length": { usual: 3, from: 3, to: 3, shared: true, ...o },
  },
  palette: [{ colour, share: 1, videos: 1 }],
  moves: [{ kind: "still", share: 1 }],
});
/* A folder as film study leaves it once every ? is filled. */
const made = (name, files) => {
  const d = join(dir, name);
  mkdirSync(d, { recursive: true });
  for (const [f, v] of Object.entries({ "style.md": DONE, ...files }))
    writeFileSync(join(d, f), typeof v === "string" ? v : JSON.stringify(v));
  return d;
};
const card = { is: "Blue and slow", tags: "Cold, slow,cold", at: undefined };

test("only a ? that waits for an answer counts as open", () => {
  assert.equal(blanks("? Five\n- Light: ? where\n| ~? mm | ~? |\nWhat? Yes."), 4);
  assert.equal(blanks(DONE), 0);
});
test("a style is kept in one form, without the product it was learned for", async () => {
  const d = made("one", { "look.json": look(0.2, "#102040"), "notes.txt": "mine" }),
    b = join(dir, "borrowed.json");
  writeFileSync(
    b,
    JSON.stringify({
      for: "secret",
      take: ["text"],
      moves: [
        { name: "in", scene: "secret", mine: "secret", was: { x: 1 }, layers: [{ theirs: "edge", ours: "secret" }] },
      ],
    }),
  );
  const { style, page } = await keep("cold-slow", [d, b], {
    ...card,
    from: "https://a.test/x?a=1,2 http://b.test",
    at,
  });
  assert.deepEqual(style.faults, []);
  assert.deepEqual(style.tags, ["cold", "slow"]);
  assert.deepEqual(style.from, ["https://a.test/x?a=1,2", "http://b.test"]);
  assert.deepEqual(readdirSync(style.dir).sort(), ["borrowed.json", "card.json", "look.json", "style.md"]);
  assert.ok(!readFileSync(join(style.dir, "borrowed.json"), "utf8").includes("secret"));
  assert.deepEqual(style.moves[0].layers, [{ theirs: "edge" }]);
  assert.ok(readFileSync(page, "utf8").includes("cold-slow"));
});
test("what is not finished is refused, and leaves nothing behind", async () => {
  const good = made("two", { "look.json": look(0.5, "#808080") }),
    no = (name, paths, o, why) => assert.rejects(keep(name, paths, { ...card, at, ...o }), why);
  await no("cold-slow", [good], {}, /already there/);
  await no("Cold Slow", [good], {}, /cannot be a name/);
  await no("../out", [good], {}, /cannot be a name/);
  await no("two", [good], { is: " " }, /"is" is empty/);
  await no("two", [good], { tags: "," }, /"tags" is empty/);
  await no("two", [good], { from: "file:///x" }, /takes links/);
  await no("two", [join(dir, "none")], {}, /no such file/);
  await no("two", [good, made("three", { "look.json": look(0.1, "#000000") })], {}, /two of style\.md/);
  await no(
    "two",
    [made("open", { "style.md": "- Light: ? where", "look.json": look(0.1, "#000000") })],
    {},
    /1 \? to fill in/,
  );
  await no("two", [made("bare", {})], {}, /holds no numbers/);
  await no("two", [made("broken", { "look.json": "{" })], {}, /look\.json cannot be read/);
  assert.deepEqual(readdirSync(at).sort(), ["cold-slow", "index.html"]);
});
test("a link can supply a handwritten guide and S.style numbers alone", async () => {
  const options = { ...card, at: join(dir, "links") };
  const d = made("link", { "style.json": { "turns in 10 s": 4 } });
  const { style, page } = await keep("from-link", [d], options);
  assert.deepEqual(style.faults, []);
  assert.match(readFileSync(page, "utf8"), /4.0 turns in 10 s/);
  await assert.rejects(keep("empty", [made("empty", { "style.json": {} })], options), /S.style/);
});
test("a folder that was damaged by hand is listed with what is wrong", () => {
  mkdirSync(join(at, "by-hand"));
  assert.deepEqual(read(join(at, "by-hand")).faults.length, 3);
  assert.deepEqual(
    styles(at).map(s => s.name),
    ["by-hand", "cold-slow"],
  );
  rmSync(join(at, "by-hand"), { recursive: true });
});
test("every word has to be found in the name, the line or the tags", () => {
  assert.equal(styles(at, ["BLUE", "cold"]).length, 1);
  assert.equal(styles(at, ["blue", "warm"]).length, 0);
  assert.deepEqual(styles(join(dir, "nowhere")), []);
});
test("the nearest style comes first, and one odd number does not decide", async () => {
  const L = (n, l) => ({ name: n, is: "", look: l }),
    list = [
      L("me", look(0.5, "#808080")),
      L("odd", look(0.5, "#828282", { usual: 90 })),
      L("far", look(0.05, "#ff0000")),
      L("same", look(0.52, "#848080")),
      { name: "moves only", is: "" },
    ],
    r = await like("me", list);
  assert.deepEqual(
    r.near.map(q => q.name),
    ["same", "odd", "far"],
  );
  assert.equal(r.near[0].within, r.near[0].of);
  assert.deepEqual(
    r.near[1].apart.map(q => q.what),
    ["shot length"],
  );
  assert.deepEqual(r.without, ["moves only"]);
  await assert.rejects(like("moves only", list), /no look\.json/);
  const loose = distance(look(0.5, "#808080"), look(0.5, "#808080", { usual: 90, shared: false }));
  assert.ok(loose.off < r.near[1].off, "what the videos do not share counts less");
});
test("the pace names turns and cuts, because the usual shot of a film that rarely cuts misleads", () => {
  const video = { seconds: 26, shots: Array(6).fill({}) },
    of = together => brief({ moves: [], look: { ...look(0.5, "#808080"), videos: [video], together } }).pace;
  assert.equal(
    of({ "shot length": { usual: 0.4 }, "turns in 10 s": { usual: 4.25 } }),
    "4.3 turns and 1.9 cuts in 10 s",
  );
  assert.equal(of({ "shot length": { usual: 2.5 } }), "shots of 2.5 s");
});
test("palettes and moves lie as far apart as they look", () => {
  const P = (...L) => L.map(([colour, share]) => ({ colour, share })),
    M = (...L) => L.map(([kind, share]) => ({ kind, share }));
  assert.equal(coloursApart(P(["#ff0000", 0.5], ["#0000ff", 0.5]), P(["#0000ff", 0.5], ["#ff0000", 0.5])), 0);
  assert.ok(Math.abs(coloursApart(P(["#000000", 1]), P(["#ffffff", 1])) - 1) < 1e-9);
  assert.ok(Math.abs(movesApart(M(["still", 1]), M(["still", 0.6], ["in", 0.4])) - 0.4) < 1e-9);
});
test("the page is safe from what stands in a card, and never replaces a page of somebody else", async () => {
  const f = join(at, "cold-slow", "card.json"),
    was = readFileSync(f, "utf8");
  writeFileSync(
    f,
    JSON.stringify({ is: "<script>bad()</script>", tags: ['"><b>x'], from: ["javascript:bad()", "https://ok.test/"] }),
  );
  const text = readFileSync(await shelf(at), "utf8");
  assert.ok(!text.includes("<script>bad") && !text.includes("<b>x") && !text.includes("javascript:bad"));
  assert.ok(text.includes('href="https://ok.test/"'));
  writeFileSync(f, was);
  const other = join(dir, "site");
  mkdirSync(other);
  writeFileSync(join(other, "index.html"), "<h1>mine</h1>");
  await assert.rejects(shelf(other), /stays as it is/);
  assert.equal(readFileSync(join(other, "index.html"), "utf8"), "<h1>mine</h1>");
});
test("from videos to the catalog and back: stills without bars, and a new video finds its look", async () => {
  const clip = async (name, colour, bars) => {
      const f = join(dir, `${name}.mp4`);
      await ffmpeg([
        ...["-f", "lavfi", "-i", `testsrc2=s=320x${bars ? 140 : 180}:r=24:d=2`],
        "-vf",
        `hue=s=0,colorchannelmixer=${colour}${bars ? ",pad=320:180:0:20:black" : ""},format=yuv420p`,
        f,
      ]).done;
      return f;
    },
    WARM = "1:0:0:0:0:.6:0:0:0:0:.3:0",
    COLD = "0.15:0:0:0:0:.25:0:0:0:0:.6:0",
    [a, b, c, d] = await Promise.all([clip("a", WARM, true), clip("b", WARM), clip("c", COLD), clip("d", COLD)]);
  const [warm] = await Promise.all([learn([a, b], join(dir, "warm")), learn([c], join(dir, "cold"))]);
  assert.ok(warm.sheets.every(existsSync));
  for (const n of ["warm", "cold"]) {
    writeFileSync(join(dir, n, "style.md"), DONE);
    await keep(n, [join(dir, n)], { is: n, tags: n, at });
  }
  const s = read(join(at, "warm"));
  assert.equal(s.stills.length, 4);
  const shape = f => {
    const v = probe(join(s.dir, "stills", f));
    return v.width / v.height;
  };
  assert.ok(Math.abs(shape(s.stills.find(f => f.startsWith("1 "))) - 320 / 140) < 0.08);
  assert.ok(Math.abs(shape(s.stills.find(f => f.startsWith("2 "))) - 320 / 180) < 0.02);
  assert.equal((await like(d, styles(at))).near[0].name, "cold");
  assert.equal((await like(b, styles(at))).near[0].name, "warm");
});
