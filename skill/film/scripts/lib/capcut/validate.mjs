import { existsSync, statSync } from "node:fs";
import { isAbsolute } from "node:path";
import { compatible, version } from "./discover.mjs";
import { materials, refs } from "./templates.mjs";

export function validate(project, d) {
  compatible(d);
  if (
    d.id !== project.d.id
    || version(d) !== version(project.d)
    || d.fps !== project.d.fps
    || !Number.isSafeInteger(d.duration)
    || d.duration <= 0
  )
    throw new Error("Invalid timeline identity, version, rate or duration");
  const table = materials(d),
    seen = new Set(table.keys()),
    files = new Map();
  function unique(key) {
    if (!key || seen.has(key)) throw new Error("Missing or duplicate ID " + key);
    seen.add(key);
  }
  function range(r, limit) {
    if (
      !Number.isSafeInteger(r?.start)
      || r.start < 0
      || !Number.isSafeInteger(r.duration)
      || r.duration <= 0
      || !Number.isFinite(limit)
      || r.start + r.duration > limit + 1
    )
      throw new Error("Invalid range or cut outside media duration");
  }
  for (const t of d.tracks) {
    unique(t.id);
    let last = 0;
    for (const s of t.segments) {
      unique(s.id);
      const r = s.target_timerange;
      range(r, d.duration);
      if (r.start < last - 1) throw new Error("Overlapping clips on " + t.name);
      last = r.start + r.duration;
      for (const key of refs(s)) {
        const item = table.get(key);
        if (!item) throw new Error("Dangling material " + key);
        const { group, m } = item;
        if (["videos", "audios"].includes(group)) {
          if (!isAbsolute(m.path) || !existsSync(m.path) || !statSync(m.path).isFile())
            throw new Error("Missing media " + m.path);
          if (!files.has(m.path)) {
            const st = statSync(m.path);
            files.set(m.path, [st.size, st.mtimeMs]);
          }
          if (m.type !== "photo") range(s.source_timerange, m.duration);
        }
        if (["effects", "hsl"].includes(group) && m.path && !existsSync(m.path))
          throw new Error("Missing local effect " + m.type);
      }
      for (const k of s.common_keyframes ?? []) {
        unique(k.id);
        let prev = -1;
        for (const p of k.keyframe_list) {
          unique(p.id);
          if (
            !Number.isSafeInteger(p.time_offset)
            || p.time_offset <= prev
            || p.time_offset > r.duration + 1
            || !p.values.every(Number.isFinite)
          )
            throw new Error("Invalid keyframe");
          prev = p.time_offset;
        }
      }
    }
  }
  return [...files];
}
