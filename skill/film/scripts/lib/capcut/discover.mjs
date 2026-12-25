import { createHash } from "node:crypto";
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

export const ROOT = join(homedir(), "Movies/CapCut/User Data/Projects/com.lveditor.draft");
export const hash = bytes => createHash("sha256").update(bytes).digest("hex");
export const metaFile = "draft_meta_info.json",
  indexFile = "Timelines/project.json";
export function json(bytes, name) {
  try {
    return JSON.parse(bytes, (key, value) => {
      if (Number.isInteger(value) && !Number.isSafeInteger(value)) throw new Error("Unsafe integer");
      return value;
    });
  } catch {
    throw new Error(name + " is not safely readable JSON. Unsupported CapCut format.");
  }
}
export const read = path => json(readFileSync(path, "utf8"), path);

export function find(name, root = ROOT) {
  root = realpathSync(root);
  const found = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const dir = join(root, entry.name),
      file = join(dir, metaFile);
    if (!existsSync(file) || lstatSync(file).isSymbolicLink()) continue;
    let meta;
    try {
      meta = read(file);
    } catch {
      continue;
    }
    if (meta.draft_name === name) found.push(dir);
  }
  if (found.length !== 1)
    throw new Error("Expected one local CapCut project named " + name + ", found " + found.length);
  return found[0];
}

export function local(dir, name) {
  const path = resolve(dir, name);
  if (!path.startsWith(dir + "/") || realpathSync(path) !== path || !statSync(path).isFile())
    throw new Error("Unsafe project path " + name);
  return path;
}
export function timelinePath(id) {
  if (typeof id !== "string" || !/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error("Invalid main timeline ID");
  return "Timelines/" + id + "/draft_info.json";
}
export const version = d =>
  [d.version, d.new_version, d.last_modified_platform?.app_version || d.platform?.app_version].join("/");
export function compatible(d) {
  if (
    d.version !== 360000
    || d.new_version !== "199.0.0"
    || !version(d).split("/")[2]
    || !Array.isArray(d.tracks)
    || !d.materials
    || !Number.isFinite(d.fps)
    || d.fps <= 0
    || !(d.canvas_config?.width > 0 && d.canvas_config.height > 0)
  )
    throw new Error("Unsupported CapCut timeline " + version(d));
}
export function inspect(dir) {
  dir = realpathSync(dir);
  const files = {};
  function capture(name) {
    return (files[name] = readFileSync(local(dir, name), "utf8"));
  }
  const meta = json(capture(metaFile), metaFile),
    index = json(capture(indexFile), indexFile),
    main = timelinePath(index.main_timeline_id);
  if (
    !meta.draft_id
    || !meta.draft_name
    || !index.timelines?.some(t => t.id === index.main_timeline_id && !t.is_marked_delete)
  )
    throw new Error("Missing project identity or main timeline");
  const copies = [];
  for (const name of ["draft_info.json", main]) {
    for (const f of [name, name + ".bak", name.replace("draft_info.json", "template-2.tmp")]) {
      if (f !== name && !existsSync(join(dir, f))) continue;
      capture(f);
      copies.push(f);
    }
  }
  const d = json(files[copies[0]], copies[0]);
  compatible(d);
  if (d.id !== index.main_timeline_id) throw new Error("Main timeline ID mismatch");
  const media = meta.draft_materials.flatMap(g => g.value).filter(v => v.file_Path);
  const digest = hash(JSON.stringify(files));
  return {
    dir,
    meta,
    index,
    d,
    media,
    copies,
    files,
    digest,
    diverged: copies.filter(f => files[f] !== files[copies[0]]),
  };
}

export function summary({ dir, d, meta, media, diverged, copies, digest }) {
  return {
    name: meta.draft_name,
    dir,
    version: version(d),
    fps: d.fps,
    canvas: d.canvas_config,
    seconds: d.duration / 1e6,
    copies: copies.length,
    diverged,
    digest,
    media: media.map(m => ({
      file: m.file_Path,
      kind: m.metetype,
      seconds: m.duration / 1e6,
      missing: !existsSync(m.file_Path),
    })),
    tracks: d.tracks.map((t, i) => ({
      track: i,
      type: t.type,
      name: t.name,
      clips: t.segments.map(s => ({
        id: s.id,
        at: s.target_timerange.start / 1e6,
        seconds: s.target_timerange.duration / 1e6,
        from: s.source_timerange?.start / 1e6 || 0,
        material: s.material_id,
        file: (t.type === "audio" ? d.materials.audios : d.materials.videos)?.find(m => m.id === s.material_id)?.path,
        text:
          t.type === "text" ? JSON.parse(d.materials.texts.find(m => m.id === s.material_id).content).text : undefined,
        volume: s.volume,
        scale: s.clip?.scale?.x,
        effects: (d.materials.effects ?? [])
          .filter(e => s.extra_material_refs?.includes(e.id))
          .map(e => [e.type, e.value]),
        keys: s.common_keyframes?.map(k => k.property_type),
      })),
    })),
  };
}
