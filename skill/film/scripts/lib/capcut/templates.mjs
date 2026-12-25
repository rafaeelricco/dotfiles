import { randomUUID } from "node:crypto";
import { compatible, local, read, timelinePath, version } from "./discover.mjs";

export const id = () => randomUUID().toUpperCase();
export function materials(d) {
  const byId = new Map();
  for (const [group, items] of Object.entries(d.materials)) {
    if (!Array.isArray(items)) continue;
    for (const m of items) {
      if (!m.id) continue;
      if (byId.has(m.id)) throw new Error("Duplicate material " + m.id);
      byId.set(m.id, { group, m });
    }
  }
  return byId;
}
export const refs = s => [s.material_id, ...(s.extra_material_refs ?? [])];

const primary = { video: "videos", audio: "audios", adjust: "placeholders", text: "texts" };
// Only use the explicit calibration project. Follow references, never import its whole material library.
export function extract(project) {
  const result = { version: version(project.d), samples: {} };
  for (const item of project.index.timelines) {
    if (item.is_marked_delete) continue;
    const d = read(local(project.dir, timelinePath(item.id)));
    compatible(d);
    if (version(d) !== result.version) throw new Error("Mixed template versions");
    const table = materials(d);
    for (const track of d.tracks) {
      const type = track.type,
        s = track.segments[0];
      if (!s || !Object.hasOwn(primary, type) || result.samples[type]) continue;
      const entries = structuredClone(refs(s).map(key => table.get(key)));
      if (
        entries.some(v => !v)
        || entries[0].group !== primary[type]
        || s.group_id
        || s.reverse
        || s.speed !== 1
        || s.keyframe_refs?.length
        || s.common_keyframes?.length
        || (type === "video" && entries[0].m.type !== "video")
      )
        throw new Error("Use a clean, unmodified " + type + " sample");
      const m = entries[0].m;
      if (type === "audio" || type === "video") {
        for (const key of ["path", "material_name", "name", "local_material_id", "unique_id", "music_id"])
          if (key in m) m[key] = "";
      }
      if (type === "text") {
        const body = JSON.parse(m.content);
        if (body.styles.length !== 1) throw new Error("Use default single-style text");
        body.text = "";
        m.content = JSON.stringify(body);
        m.base_content = "";
      }
      result.samples[type] = { segment: s, entries };
    }
  }
  if (!result.samples.video) throw new Error("Add a video clip to the template timeline");
  return result;
}

export function instantiate(d, templates, type, grade) {
  if (templates.version !== version(d)) throw new Error("CapCut version changed. Capture matching templates.");
  if (!Object.hasOwn(templates.samples, type)) throw new Error("Missing CapCut template for " + type);
  const { segment: s, entries } = structuredClone(templates.samples[type]);
  const ids = new Map();
  for (const { group, m } of entries) {
    if (group === "effects" && type === "adjust" && !Object.hasOwn(grade, m.type)) continue;
    if (!Array.isArray(d.materials[group])) throw new Error("Unknown material group " + group);
    ids.set(m.id, id());
    m.id = ids.get(m.id);
    d.materials[group].push(m);
  }
  s.id = id();
  s.material_id = entries[0].m.id;
  s.extra_material_refs = s.extra_material_refs.map(key => ids.get(key)).filter(Boolean);
  s.render_timerange = { start: 0, duration: 0 };
  return { s, m: entries[0].m };
}
