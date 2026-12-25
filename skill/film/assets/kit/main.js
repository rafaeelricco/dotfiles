/* Opens a project in the page: loads what film.json names, builds the stage, and leaves window.film for the command line.
   film.json: { title, width, height, fps, duration,
     fonts: [{ family, file, weight, style }], pictures: { name: file }, data: { name: json file },
     clips: { name: file or { file, from, to } }   the user's footage, drawn with footage.js
     voice: [{ file, at, gain }], music: { file, at, gain, key, one }, loudness }   read by the mixer
       key: the song's key when effects must be in tune with it. one: a second that is surely the first beat of a bar, for film beats. loudness: LUFS of the whole mix
   src/film.js: export default (A) => a film (see stage.js). A holds all of film.json, and times (times.json), pictures, data and stage. */
import { createStage, image } from "./stage.js";
import { fetchWanted, useClips } from "./footage.js";
/* Text painted by the graphics card changes a little with what was painted before it. Painted by the processor it is the same every time, and so a frame is the same whenever it is drawn. */
for (const { prototype: p } of [HTMLCanvasElement, OffscreenCanvas]) {
  const get = p.getContext;
  p.getContext = function (kind, o) {
    return get.call(this, kind, kind === "2d" ? { willReadFrequently: true, ...o } : o);
  };
}
const json = async url => {
  const r = await fetch(url);
  return r.ok ? r.json() : undefined;
};

export async function open() {
  const info = await json("/film.json"),
    canvas = document.getElementById("scene");
  await Promise.all(
    (info.fonts ?? []).map(async ({ family, file, weight = "400", style = "normal" }) => {
      const f = new FontFace(family, `url("/${file}")`, { weight: String(weight), style });
      await f.load();
      document.fonts.add(f);
    }),
  );
  const stage = createStage(canvas, info),
    pictures = Object.fromEntries(
      await Promise.all(Object.entries(info.pictures ?? {}).map(async ([k, src]) => [k, await image("/" + src)])),
    );
  const data = Object.fromEntries(
    await Promise.all(Object.entries(info.data ?? {}).map(async ([k, src]) => [k, await json("/" + src)])),
  );
  useClips(info.clips ?? {});
  const { default: create } = await import("/src/film.js");
  if (typeof create !== "function")
    throw new Error("src/film.js has to export its film as: export default (A) => ({ draw(t, g) { ... } })");
  const film = await create({ ...info, times: await json("/times.json"), pictures, data, stage });
  if (typeof film?.draw !== "function") throw new Error("the film in src/film.js has no draw(t, g)");
  const frame = async (t, quality) => {
    await film.ready?.(t);
    if (info.clips)
      for (let i = 0; i < 4; i++) {
        stage.frame(t, film, { least: 2, most: 2 });
        if (!(await fetchWanted())) break;
      }
    /* The first two instants may not ask for every picture that the others need. */
    let used = stage.frame(t, film, quality);
    for (let i = 0; i < 4 && info.clips && (await fetchWanted()); i++) used = stage.frame(t, film, quality);
    return used;
  };
  const still = (type, q) => new Promise(ok => canvas.toBlob(ok, type, q)),
    sent = new Set();
  window.film = {
    ...info,
    frame,
    cues: () => (typeof film.cues === "function" ? film.cues() : (film.cues ?? [])),
    cuts: () => film.cuts ?? [],
    /* Several moments on one picture, each marked with its time and how many samples it took. */
    async sheet(times, { cols, w, quality }) {
      const h = Math.round((w * info.height) / info.width),
        c = document.createElement("canvas"),
        x = c.getContext("2d", { willReadFrequently: false }),
        rows = Math.ceil(times.length / cols),
        used = [];
      c.width = cols * (w + 4);
      c.height = rows * (h + 4);
      x.fillStyle = "#808080";
      x.fillRect(0, 0, c.width, c.height);
      x.imageSmoothingQuality = "high";
      x.font = `${Math.max(11, Math.round(w / 30))}px monospace`;
      x.textBaseline = "top";
      for (const [i, t] of times.entries()) {
        used.push(await frame(t, quality));
        const X = (i % cols) * (w + 4),
          Y = Math.floor(i / cols) * (h + 4),
          s = t.toFixed(3);
        x.drawImage(canvas, X, Y, w, h);
        if (w < info.width) {
          x.fillStyle = "rgba(0,0,0,.6)";
          x.fillRect(X, Y, x.measureText(s).width + 8, Math.round(w / 30) + 6);
          x.fillStyle = "#ff0";
          x.fillText(s, X + 4, Y + 3);
        }
      }
      const b = await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.92));
      await fetch("/@sheet", { method: "POST", body: b });
      return used;
    },
    /* Which of these seconds lie inside a transition. */
    async turning(times) {
      const { g } = stage,
        { transition } = g,
        out = [];
      let on;
      g.transition = (name, p, ...o) => {
        if (p > 0 && p < 1) on = true;
        return transition(name, p, ...o);
      };
      try {
        for (const t of times) {
          on = false;
          await frame(t, { least: 8, most: 8 });
          if (on) out.push(t);
        }
      } finally {
        g.transition = transition;
      }
      return out;
    },
    /* A fingerprint of frames a to b. Four frames are exposed as one picture, which shows what draw did in each of them. The shutter and the lens hold still within a picture, so their numbers are taken for every frame. */
    async print(a, b, fps) {
      const c = new OffscreenCanvas(info.width >> 1, info.height >> 1),
        x = c.getContext("2d", { willReadFrequently: true }),
        seen = [];
      for (let i = a; i < b; i += 4) {
        await frame((i + 1.5) / fps, { least: 8, most: 8, shutter: 4 });
        x.drawImage(canvas, 0, 0, c.width, c.height);
        seen.push(new Uint8Array(await crypto.subtle.digest("SHA-256", x.getImageData(0, 0, c.width, c.height).data)));
      }
      const set = Array.from({ length: b - a }, (_, i) => (a + i) / fps).map(t => [
        typeof film.shutter === "function" ? film.shutter(t) : film.shutter,
        film.grade?.(t),
      ]);
      const all = await crypto.subtle.digest(
        "SHA-256",
        await new Blob([...seen, JSON.stringify([film.most, film.cuts, set])]).arrayBuffer(),
      );
      return Array.from(new Uint8Array(all, 0, 10), v => v.toString(16).padStart(2, "0")).join("");
    },
    /* Frames a to b, sent to the command line as they are finished. */
    async run(a, b, fps, quality) {
      let used = 0;
      for (let i = a; i < b; i++) {
        used += await frame(i / fps, quality);
        const p = still("image/jpeg", 0.985)
          .then(body => fetch(`/@frame/${i}`, { method: "POST", body }))
          .then(() => sent.delete(p));
        sent.add(p);
        if (sent.size > 3) await Promise.race(sent);
      }
      await Promise.all(sent);
      return used / (b - a);
    },
  };
}
