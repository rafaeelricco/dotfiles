import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ffmpeg, probe } from "../ffmpeg.mjs";
import { srt } from "../cut.mjs";
import { materials } from "./templates.mjs";
import { timecode } from "./timeline.mjs";

// A review proxy of the proposed draft. Each input is trimmed to the requested review window.
export async function preview(d, dir, at) {
  const cursor = at === undefined ? undefined : timecode(at),
    duration = d.duration / 1e6;
  if (cursor >= duration) throw new Error("Time outside the edit");
  const start = cursor === undefined ? 0 : Math.max(0, cursor - 2),
    stop = cursor === undefined ? duration : Math.min(duration, cursor + 2);
  const { width, height } = d.canvas_config,
    ratio = 640 / Math.max(width, height),
    w = 2 * Math.max(1, Math.round((width * ratio) / 2)),
    h = 2 * Math.max(1, Math.round((height * ratio) / 2)),
    fps = d.fps;
  const folder = mkdtempSync(join(dir, "preview-")),
    file = join(folder, "review.mp4");
  const inputs = [],
    graph = [`color=black:s=${w}x${h}:r=${fps}:d=${stop - start}[v0]`],
    audio = [],
    words = [],
    table = materials(d),
    sources = new Map(),
    warnings = new Set();
  let n = 0,
    layer = 0;
  for (const t of d.tracks)
    for (const s of t.segments) {
      const target = s.target_timerange,
        pos = target.start / 1e6,
        len = target.duration / 1e6;
      const a = Math.max(start, pos),
        b = Math.min(stop, pos + len),
        delay = a - start;
      if (b <= a || s.visible === false) continue;
      const m = table.get(s.material_id).m;
      if (t.type === "text") {
        words.push({ word: JSON.parse(m.content).text, start: delay, end: b - start });
        continue;
      }
      if (t.type === "adjust") {
        const values = Object.fromEntries(
          d.materials.effects.filter(e => s.extra_material_refs.includes(e.id)).map(e => [e.type, e.value]),
        );
        const when = `enable='between(t,${delay},${b - start})'`;
        let filters = [];
        if (values.vignetting)
          filters.push(
            "vignette=angle="
              + Math.abs(values.vignetting) * 1.4
              + ":mode="
              + (values.vignetting > 0 ? "forward" : "backward")
              + ":"
              + when,
          );
        if (values.saturation || values.contrast || values.light_sensation)
          filters.push(
            `eq=saturation=${1 + (values.saturation ?? 0)}:contrast=${1 + (values.contrast ?? 0)}:brightness=${(values.light_sensation ?? 0) * 0.3}:${when}`,
          );
        if (filters.length) graph.push(`[v${layer}]${filters.join(",")}[v${++layer}]`);
        warnings.add("Approximate grade. Check the native adjustment in CapCut.");
        continue;
      }
      if (!["video", "audio"].includes(t.type) || !m.path || s.speed !== 1 || s.reverse) {
        warnings.add("Unsupported track or speed omitted: " + t.type);
        continue;
      }
      if (!sources.has(m.path)) sources.set(m.path, probe(m.path));
      const info = sources.get(m.path),
        i = n++;
      inputs.push(
        "-ss",
        String(Math.max(0, (s.source_timerange?.start ?? 0) / 1e6 + a - pos)),
        "-t",
        String(b - a),
        "-i",
        m.path,
      );
      if (t.type === "video") {
        const k = s.common_keyframes?.find(k => k.property_type === "KFTypeScaleX")?.keyframe_list;
        const first = k?.[0]?.values[0] ?? s.clip?.scale?.x ?? 1,
          last = k?.at(-1)?.values[0] ?? first;
        const scale = `${first}+(${last - first})*(${a - pos}+on/${fps})/${len}`;
        const filters = [
          `fps=${fps}`,
          `scale=${w}:${h}:force_original_aspect_ratio=decrease:force_divisible_by=2`,
          "setsar=1",
        ];
        if (first !== 1 || last !== 1) {
          filters.push(
            `pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2`,
            `zoompan=z='${scale}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=${w}x${h}:fps=${fps}`,
          );
          if (Math.min(first, last) < 1) warnings.add("Reduced scales are shown at 100%.");
        }
        graph.push(`[${i}:v]${filters.join(",")},setpts=PTS-STARTPTS+${delay}/TB[p${i}]`);
        graph.push(`[v${layer}][p${i}]overlay=(W-w)/2:(H-h)/2:eof_action=pass:repeatlast=0[v${++layer}]`);
      }
      if (info.audio && s.volume > 0) {
        graph.push(`[${i}:a]asetpts=PTS-STARTPTS,volume=${s.volume},adelay=${Math.round(delay * 1000)}:all=1[a${i}]`);
        audio.push("[a" + i + "]");
      }
    }
  if (audio.length) graph.push(audio.join("") + "amix=inputs=" + audio.length + ":normalize=0,apad[mix]");
  if (words.length) {
    const subs = join(folder, "captions.srt");
    writeFileSync(subs, srt(words.sort((a, b) => a.start - b.start)));
    inputs.push("-i", subs);
    warnings.add("Captions are a selectable subtitle track. Check styling in CapCut.");
  }
  await ffmpeg([
    ...inputs,
    "-filter_complex",
    graph.join(";\n"),
    "-map",
    "[v" + layer + "]",
    ...(audio.length ? ["-map", "[mix]", "-c:a", "aac"] : []),
    ...(words.length ? ["-map", n + ":s", "-c:s", "mov_text", "-disposition:s:0", "default"] : []),
    "-t",
    String(stop - start),
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    file,
  ]).done;
  return { file, start, stop, warnings: [...warnings] };
}
