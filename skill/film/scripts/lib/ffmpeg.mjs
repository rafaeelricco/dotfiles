import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";

const gone = (cmd, e) =>
  e.code === "ENOENT" ? new Error(`${cmd} is not installed or not on the PATH; run: film doctor`) : e;
/* Starts ffmpeg. `done` settles when it ends and carries its own words when it fails. */
export const ffmpeg = (args, { input = "inherit" } = {}) => {
  const p = spawn("ffmpeg", ["-v", "error", "-y", ...args], { stdio: [input, "inherit", "pipe"] });
  let err = "";
  p.stderr.on("data", d => {
    err += d;
  });
  p.stdin?.on("error", () => {});
  const done = new Promise((ok, no) => {
    p.once("error", e => no(gone("ffmpeg", e)));
    p.once("close", c => (c ? no(new Error(`ffmpeg failed: ${err.trim().slice(0, 1500)}`)) : ok()));
  });
  done.catch(() => {});
  return { p, done };
};
/* An ffmpeg that takes frames in any order and writes them in theirs, from `first` on. */
export const encoder = (args, first) => {
  const { p, done } = ffmpeg(args, { input: "pipe" }),
    held = new Map();
  let next = first;
  return {
    done,
    async put(i, bytes) {
      held.set(i, bytes);
      while (held.has(next)) {
        const d = held.get(next);
        held.delete(next++);
        if (!p.stdin.write(d)) await Promise.race([once(p.stdin, "drain"), done]);
      }
    },
    end() {
      p.stdin.end();
      return done;
    },
  };
};
export const text = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.error) throw gone(cmd, r.error);
  return { out: r.stdout, err: r.stderr, code: r.status };
};

export const probe = file => {
  const r = text("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration,size:stream=codec_type,codec_name,width,height,avg_frame_rate,nb_frames,duration,pix_fmt,color_space,sample_rate,channels,sample_aspect_ratio:stream_side_data=rotation",
    "-of",
    "json",
    file,
  ]);
  if (r.code) throw new Error(r.err.trim());
  const j = JSON.parse(r.out),
    v = j.streams.find(s => s.codec_type === "video"),
    a = j.streams.find(s => s.codec_type === "audio"),
    [n, d] = (v?.avg_frame_rate ?? "0/1").split("/").map(Number);
  /* The size as it is shown: phones store a turned picture, and some cameras pixels that are not square. ffmpeg turns the picture by itself when it reads it. */
  const [px, py] = (v?.sample_aspect_ratio ?? "1:1").split(":").map(Number),
    wide = v && Math.round((v.width * (px && py ? px / py : 1)) / 2) * 2,
    turned = v?.side_data_list?.some(s => Math.abs(s.rotation ?? 0) % 180 === 90),
    [width, height] =
      !v ? []
      : px === py || !px ?
        turned ? [v.height, v.width]
        : [v.width, v.height]
      : turned ? [v.height, wide]
      : [wide, v.height];
  return {
    duration: Number(j.format.duration),
    size: Number(j.format.size),
    width,
    height,
    fps: n / d,
    frames: Number(v?.nb_frames ?? 0),
    format: v?.pix_fmt,
    audio: a ? { codec: a.codec_name, rate: Number(a.sample_rate), channels: a.channels } : null,
    /* Players read an unmarked HD file as bt709; ffmpeg would take it for bt601 and shift every colour. */
    matrix:
      v?.color_space && v.color_space !== "unknown" ? "auto"
      : v?.height >= 720 ? "bt709"
      : "bt601",
  };
};
/* The browser hands over full-range JPEG pictures; video wants limited-range bt709. */
export const TO709 =
  "scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=tv:flags=bicubic+accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p";
export const TAGS = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv"];
