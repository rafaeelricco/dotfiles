import test from "node:test";
import assert from "node:assert/strict";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { find, inspect, metaFile, read, summary, timelinePath } from "../lib/capcut/discover.mjs";
import { atomic, install, pending, stage } from "../lib/capcut/install.mjs";
import { build, revise, timecode } from "../lib/capcut/timeline.mjs";
import { validate } from "../lib/capcut/validate.mjs";
import { extract } from "../lib/capcut/templates.mjs";
import { probe } from "../lib/ffmpeg.mjs";

const save = (path, data) => writeFileSync(path, JSON.stringify(data));
const closed = { check: () => {} };
function fixture(t, fps = 30) {
  const work = realpathSync(mkdtempSync(join(tmpdir(), "film-capcut-")));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const root = join(work, "drafts"),
    dir = join(root, "folder"),
    ref = join(root, "other");
  const file = join(work, "sample.mp4"),
    sound = join(work, "sound.wav");
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=s=160x90:r=30:d=4",
    "-c:v",
    "libx264",
    file,
  ]);
  execFileSync("ffmpeg", ["-loglevel", "error", "-f", "lavfi", "-i", "anullsrc=d=3", sound]);
  const meta = {
    draft_id: "project",
    draft_name: "Edit",
    tm_duration: 0,
    draft_materials: [
      {
        value: [
          { id: "bin1", file_Path: file, metetype: "video", duration: 4000000 },
          { id: "bin2", file_Path: sound, metetype: "music", duration: 3000000 },
        ],
      },
    ],
  };
  const d = {
    version: 360000,
    new_version: "199.0.0",
    platform: { app_version: "test" },
    fps,
    canvas_config: { width: 1080, height: 1920 },
    duration: 0,
    id: "main",
    tracks: [],
    materials: { videos: [], audios: [], texts: [], placeholders: [], effects: [], speeds: [] },
  };
  const sample = structuredClone(d);
  for (const [type, group] of Object.entries({
    video: "videos",
    audio: "audios",
    text: "texts",
    adjust: "placeholders",
  })) {
    const material = { id: type, type, path: file };
    if (type === "text") material.content = JSON.stringify({ text: "Sample", styles: [{ range: [0, 6] }] });
    sample.materials[group].push(material);
    sample.tracks.push({
      id: "track" + type,
      type,
      segments: [
        {
          id: "segment" + type,
          speed: 1,
          material_id: type,
          volume: 1,
          clip: { scale: { x: 1, y: 1 }, transform: { x: 0, y: 0 } },
          uniform_scale: { on: true, value: 1 },
          extra_material_refs:
            type === "adjust" ? ["effect"]
            : type === "video" ? ["speed"]
            : [],
        },
      ],
    });
  }
  sample.materials.effects.push({ id: "effect", type: "vignetting", value: 0.1 });
  sample.materials.speeds.push({ id: "speed", speed: 1 });
  for (const folder of [dir, ref]) {
    mkdirSync(join(folder, "Timelines/main"), { recursive: true });
    save(join(folder, metaFile), folder === dir ? meta : { ...meta, draft_id: "ref", draft_name: "Sample" });
    save(join(folder, "Timelines/project.json"), { main_timeline_id: "main", timelines: [{ id: "main" }] });
    for (const base of [folder, join(folder, "Timelines/main")])
      for (const name of ["draft_info.json", "draft_info.json.bak", "template-2.tmp"])
        save(join(base, name), folder === dir ? d : sample);
    writeFileSync(join(folder, "template.tmp"), "leave alone");
  }
  const edit = {
    file,
    keep: [
      [0, 1],
      [2, 3],
    ],
    zooms: [[1, 1.2], 1.08],
    grade: { vignetting: 0.3 },
    captions: true,
    words: [
      { word: "one", start: 0.1, end: 0.6 },
      { word: "lost", start: 1.2, end: 1.6 },
      { word: "two", start: 2.1, end: 2.6 },
    ],
    tracks: [
      { type: "video", clips: [{ file, from: 1, at: 0.5, duration: 0.5 }] },
      { type: "audio", clips: [{ file: sound, at: 0, duration: 1.2, volume: 0.45 }] },
    ],
  };
  const p = inspect(dir),
    templates = extract(inspect(ref));
  return { dir, root, work, file, edit, p, templates, result: build(p, templates, edit, work) };
}

test("discovery matches the displayed name, rejects ambiguity, links and unsupported formats", t => {
  const { root, dir, p } = fixture(t);
  assert.equal(find("Edit", root), dir);
  assert.equal(p.copies.length, 6);
  assert.equal(summary(p).media.length, 2);
  assert.throws(() => find("folder", root), /found 0/);
  cpSync(dir, join(root, "duplicate"), { recursive: true });
  assert.throws(() => find("Edit", root), /found 2/);
  assert.throws(() => timelinePath("../other"), /Invalid/);
  const path = join(dir, "draft_info.json");
  writeFileSync(path, "unsupported");
  assert.throws(() => inspect(dir), /Unsupported/);
  rmSync(path);
  symlinkSync(join(dir, "template-2.tmp"), path);
  assert.throws(() => inspect(dir), /Unsafe/);
});

for (const fps of [24, 30, 30000 / 1001, 60])
  test("frame-accurate native tracks at " + fps, t => {
    const {
      result: { d, cut },
      p,
      templates,
    } = fixture(t, fps);
    validate(p, d);
    const [camera, grade, overlay, text, sound] = d.tracks;
    assert.deepEqual(cut.gone, ["lost"]);
    assert.equal(camera.segments.length, 2);
    const [first, second] = camera.segments;
    assert.equal(first.target_timerange.duration, second.target_timerange.start);
    assert.equal(first.common_keyframes[0].keyframe_list[1].time_offset, first.target_timerange.duration);
    assert.equal(second.source_timerange.start, Math.round((Math.round(2 * fps) * 1e6) / fps));
    assert.equal(grade.type, "adjust");
    assert.equal(overlay.flag, 2);
    assert.equal(d.materials.effects[0].value, 0.3);
    assert.equal(text.segments.length, 2);
    assert.equal(sound.segments[0].volume, 0.45);
    assert.equal(d.materials.videos[0].local_material_id, "bin1");
    assert.equal(templates.samples.video.entries[0].m.path, "");
    assert.equal(p.d.tracks.length, 0);
  });

test("invalid edits never reach the draft", t => {
  const { p, templates, edit, work, result } = fixture(t);
  const attempt = patch => build(p, templates, { ...edit, ...patch }, work);
  assert.throws(() => attempt({ keep: [[0, 0.4]] }), /through/);
  assert.throws(() => attempt({ keep: [[0, 6]], zooms: undefined }), /exceeds/);
  assert.throws(() => attempt({ grade: { absent: 1 } }), /adjustment/);
  assert.throws(() => attempt({ file: "missing" }), /Import/);
  assert.throws(() => attempt({ fps: 60 }), /rate/);
  assert.throws(() => attempt({ zooms: [[1, -2], 1] }), /scale/);
  assert.throws(() => build(p, { ...templates, version: "old" }, edit, work), /version/);
  assert.throws(() => build({ ...p, d: result.d }, templates, edit, work), /already/);
  result.d.tracks[0].segments[0].extra_material_refs.push("absent");
  assert.throws(() => stage(p, work, result), /Dangling/);
  assert.equal(inspect(p.dir).digest, p.digest);
});

test("a clip revision preserves manual edits and changes only the named property", t => {
  const {
    p,
    result: { d },
  } = fixture(t);
  d.tracks[0].name = "manual name";
  const current = { ...p, d };
  const patched = revise(current, 1, "00:01", { grade: { vignetting: 0 } });
  const expected = structuredClone(d);
  expected.materials.effects[0].value = 0;
  assert.deepEqual(patched.d, expected);
  assert.equal(revise(current, 0, "1", { from: 1.5 }).d.tracks[0].segments[1].source_timerange.start, 1500000);
  assert.equal(revise(current, 0, "0.3", { zoom: 1.04 }).d.tracks[0].segments[0].common_keyframes.length, 0);
  assert.equal(JSON.parse(revise(current, 3, "0.3", { text: "Revised" }).d.materials.texts[0].content).text, "Revised");
  assert.equal(revise(current, 4, "0.2", { volume: 0 }).d.tracks[4].segments[0].volume, 0);
  assert.equal(timecode("01:01:02.5"), 3662.5);
  assert.throws(() => timecode("1:60"), /Invalid/);
  assert.throws(() => revise(current, 3, "1.9", { text: "no" }), /one clip/);
  assert.throws(() => revise(current, 0, "0", { duration: 7 }), /Unexpected/);
});

test("apply and restore synchronize copies, preserve unrelated files and reject reapplying", t => {
  const { p, dir, work, result, file } = fixture(t);
  const bytes = readFileSync(file);
  stage(p, work, result);
  const { backup } = install(p, work, undefined, closed),
    updated = inspect(dir);
  assert.deepEqual(updated.diverged, []);
  assert.equal(updated.meta.tm_duration, 2000000);
  assert.deepEqual(updated.d, result.d);
  assert.throws(() => install(updated, work, undefined, closed), /changed/);
  assert.throws(() => install(updated, work, "../x", closed), /Invalid/);
  install(updated, work, backup, closed);
  assert.equal(inspect(dir).digest, p.digest);
  assert.equal(readFileSync(join(dir, "template.tmp"), "utf8"), "leave alone");
  assert.deepEqual(readFileSync(file), bytes);
});

test("closed-app guard, interrupted writes and concurrent edits", t => {
  const { p, dir, work, result } = fixture(t);
  stage(p, work, result);
  assert.throws(
    () =>
      install(p, work, undefined, {
        check() {
          throw new Error("open");
        },
      }),
    /open/,
  );
  let writes = 0;
  assert.throws(
    () =>
      install(p, work, undefined, {
        ...closed,
        write(path, bytes) {
          if (++writes === 4) throw new Error("disk full");
          atomic(path, bytes);
        },
      }),
    /rolled back/,
  );
  assert.equal(inspect(dir).digest, p.digest);
  assert.ok(!existsSync(join(dir, ".film-lock")));
  save(join(dir, metaFile), { ...p.meta, manual: true });
  assert.throws(() => install(p, work, undefined, closed), /changed/);
  assert.ok(read(join(dir, metaFile)).manual);
  save(join(dir, "template-2.tmp"), {});
  assert.throws(() => stage(inspect(dir), work, result), /disagree/);
});

test("detect edits to staged instructions and missing media", t => {
  const { p, work, result, file } = fixture(t);
  const plan = stage(p, work, result);
  save(join(work, "plan.json"), { ...plan, base: "changed" });
  assert.throws(() => pending(p, work), /plan changed/);
  stage(p, work, result);
  rmSync(file);
  assert.throws(() => pending(p, work), /Missing media/);
});

test("CLI stages an edit and renders a window with sound and captions without touching the project", t => {
  const { p, work, root, edit } = fixture(t);
  save(join(work, "edit.json"), edit);
  const cli = (...args) =>
    JSON.parse(
      execFileSync(process.execPath, [
        fileURLToPath(new URL("../film.mjs", import.meta.url)),
        "capcut",
        ...args,
        "--work",
        work,
        "--root",
        root,
      ]),
    );
  assert.equal(cli("inspect", "Edit").seconds, 0);
  assert.ok(cli("templates", "Sample").templates.includes("video"));
  assert.equal(cli("plan", "Edit").seconds, 2);
  const { file } = cli("preview", "Edit", "--at", "00:01");
  const info = probe(file);
  assert.ok(info.audio && info.width < info.height && Math.abs(info.duration - 2) < 0.05);
  assert.match(
    execFileSync("ffprobe", ["-v", "error", "-select_streams", "s", "-show_streams", file], { encoding: "utf8" }),
    /mov_text/,
  );
  assert.equal(inspect(p.dir).digest, p.digest);
});
