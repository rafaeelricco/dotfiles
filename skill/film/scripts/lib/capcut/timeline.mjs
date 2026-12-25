import { basename, resolve } from "node:path";
import { plan } from "../cut.mjs";
import { probe } from "../ffmpeg.mjs";
import { caption, grade, number, zoom } from "./keyframes.mjs";
import { id, instantiate, materials, refs } from "./templates.mjs";

export const frame = (t, fps) => Math.round(number(t, "time") * fps);
export const micros = (f, fps) => Math.round((f * 1e6) / fps);
function span(at, length, fps) {
  const start = micros(at, fps);
  return { start, duration: micros(at + length, fps) - start };
}
const end = r => r.start + r.duration;

function options(obj, allowed) {
  for (const k of Object.keys(obj)) if (!allowed.includes(k)) throw new Error("Unexpected option " + k);
}
function setVolume(s, v) {
  s.volume = number(v, "volume", 0, 10);
  if (v) s.last_nonzero_volume = v;
}
function addTrack(d, type, name) {
  const track = {
    id: id(),
    type,
    flag: type === "video" && d.tracks.length ? 2 : 0,
    attribute: 0,
    name,
    is_default_name: false,
    track_color_tag: "",
    segments: [],
  };
  d.tracks.push(track);
  return track;
}

// Source frames and timeline frames are separate clocks. Round their absolute endpoints only once.
export function build(project, templates, edit, work) {
  const d = structuredClone(project.d),
    fps = d.fps;
  if (d.tracks.some(t => t.segments.length))
    throw new Error("Timeline already contains edits. Use revise or a blank project.");
  if (edit.fps !== undefined && edit.fps !== fps) throw new Error("Frame rate differs from CapCut");
  options(edit, ["file", "keep", "words", "fps", "zooms", "captions", "grade", "tracks", "volume"]);
  const cut = plan({ ...edit, fps });
  if (edit.zooms !== undefined && !Array.isArray(edit.zooms)) throw new Error("Expected an array of zooms");
  d.duration = micros(frame(cut.seconds, fps), fps);
  d.tracks = [];
  const sources = new Map();
  function add(track, spec) {
    const type = track.type,
      at = frame(spec.at, fps),
      length = frame(spec.at + number(spec.duration, "duration"), fps) - at;
    if (length < 1) throw new Error("Clip is shorter than a frame");
    const { s, m } = instantiate(d, templates, type, spec.grade);
    s.target_timerange = span(at, length, fps);
    s.track_render_index = d.tracks.indexOf(track);
    if (track.flag === 2) s.render_index = s.track_render_index;
    track.segments.push(s);
    if (type === "adjust") return grade(d, s, spec.grade);
    if (type === "text") {
      caption(m, spec.text);
      s.clip.transform.y = number(spec.y ?? -0.68, "caption y", -1, 1);
      return;
    }
    const path = resolve(work, spec.file),
      from = frame(spec.from ?? 0, fps);
    const matches = project.media.filter(v => v.file_Path === path);
    if (matches.length !== 1) throw new Error("Import this file exactly once into the project bin: " + path);
    const bin = matches[0];
    if (!sources.has(path)) sources.set(path, { ...probe(path), uid: id().replaceAll("-", "").toLowerCase() });
    const info = sources.get(path);
    if (type === "video" ? !info.width || bin.metetype !== "video" : !info.audio || info.width)
      throw new Error("Expected " + type + " source: " + path);
    Object.assign(m, { path, local_material_id: bin.id, unique_id: info.uid, duration: bin.duration });
    s.source_timerange = span(from, length, fps);
    if (end(s.source_timerange) > Math.round(info.duration * 1e6) + 1) throw new Error("Cut exceeds file " + path);
    setVolume(s, spec.volume ?? (type === "video" && s.track_render_index ? 0 : 1));
    if (type === "audio") {
      m.music_id = id().toLowerCase();
      m.name = basename(path);
    } else {
      Object.assign(m, {
        material_name: basename(path),
        width: info.width,
        height: info.height,
        has_audio: !!info.audio,
      });
      if (spec.zoom !== undefined) zoom(s, spec.zoom);
    }
  }
  const main = addTrack(d, "video", "Camera");
  if (edit.zooms && edit.zooms.length !== cut.parts.length) throw new Error("Supply one zoom per retained interval");
  cut.parts.forEach(({ from, to, at }, i) =>
    add(main, { file: edit.file, from, at, duration: to - from, volume: edit.volume, zoom: edit.zooms?.[i] }),
  );
  if (edit.grade) add(addTrack(d, "adjust", "Grade"), { at: 0, duration: cut.seconds, grade: edit.grade });
  const tracks = [...(edit.tracks ?? [])];
  if (edit.captions === true) {
    if (!cut.words.length) throw new Error("No timed words to caption");
    tracks.push({
      type: "text",
      name: "Captions",
      clips: cut.words.map(w => ({ text: w.word, at: w.start, duration: w.end - w.start })),
    });
  } else if (edit.captions) throw new Error("Use captions: true or a text track");
  for (const type of ["video", "text", "audio"])
    for (const t of tracks) {
      if (!["video", "text", "audio"].includes(t.type) || !t.clips?.length)
        throw new Error("Expected a populated video, text or audio track");
      if (t.type !== type) continue;
      options(t, ["type", "name", "clips"]);
      const track = addTrack(d, type, t.name ?? type);
      for (const c of t.clips) {
        options(c, [
          "at",
          "duration",
          ...(type === "text" ? ["text", "y"] : ["file", "from", "volume", ...(type === "video" ? ["zoom"] : [])]),
        ]);
        add(track, c);
      }
    }
  return { d, cut };
}

export function timecode(value) {
  if (!/^(?:\d+:){0,2}\d+(?:\.\d+)?$/.test(value)) throw new Error("Use --at seconds, mm:ss or hh:mm:ss");
  return String(value)
    .split(":")
    .reduce((v, n, i) => {
      if (i && +n >= 60) throw new Error("Invalid timecode");
      return v * 60 + Number(n);
    }, 0);
}

export function revise(project, track, at, patch) {
  const d = structuredClone(project.d),
    t = d.tracks[track],
    when = micros(frame(timecode(at), d.fps), d.fps);
  if (!t || !Number.isInteger(track) || t.attribute) throw new Error("Select an unlocked track by index");
  const hits = t.segments.filter(({ target_timerange: r }) => r.start <= when + 1 && when + 1 < end(r));
  if (hits.length !== 1) throw new Error("Expected one clip at " + at);
  const s = hits[0],
    table = materials(d),
    m = table.get(s.material_id)?.m;
  const allowed = { video: ["zoom", "volume", "from"], audio: ["volume", "from"], text: ["text"], adjust: ["grade"] };
  if (!m || !Object.hasOwn(allowed, t.type) || !Object.keys(patch).length)
    throw new Error("Unsupported or empty revision");
  options(patch, allowed[t.type]);
  if (patch.grade !== undefined || patch.text !== undefined) {
    const shared = d.tracks
      .flatMap(tr => tr.segments)
      .some(other => other !== s && refs(other).some(k => refs(s).includes(k)));
    if (shared) throw new Error("Cannot change shared material in place");
    if (t.type === "text") caption(m, patch.text);
    else grade(d, s, patch.grade);
  }
  if (patch.zoom !== undefined) zoom(s, patch.zoom);
  if (patch.volume !== undefined) setVolume(s, patch.volume);
  if (patch.from !== undefined) {
    if (s.speed !== 1 || s.reverse || !s.source_timerange) throw new Error("Cannot slip a retimed clip");
    s.source_timerange.start = micros(frame(patch.from, d.fps), d.fps);
  }
  return {
    d,
    change: { track, at, segment: s.id, span: [s.target_timerange.start / 1e6, end(s.target_timerange) / 1e6], patch },
  };
}
