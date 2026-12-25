/* Turns the plan of an animatic into what a video model is given: one text for each part and the pictures it refers to. No model is called here. */
import { existsSync, readFileSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import * as say from "../../assets/kit/shots.js";

/* The pictures of a thing and how each is described. The face and the body are apart, because a model that sees a small second face in a body picture mixes the two. */
const PLAIN =
    "Even soft light, plain flat mid-grey background, natural colour. One subject, centred. No text, no logo, no frame, no collage.",
  VIEWS = {
    "face front":
      "Reference photograph of the head only, straight from the front, filling the picture, mouth closed, looking into the lens. 100 mm lens.",
    "face side": "Reference photograph of the head only, exact left profile, mouth closed. 100 mm lens.",
    "body front":
      "Reference photograph of the clothed body, straight from the front, standing, arms hanging. The picture ends at the base of the neck: the head is outside its upper edge, everything down to the feet is visible. 50 mm lens.",
    "body side":
      "Reference photograph of the clothed body, exact side view, standing. The picture ends at the base of the neck: the head is outside its upper edge, everything down to the feet is visible. 50 mm lens.",
    "three-quarter":
      "Reference photograph of the whole object, three-quarter view, one clean corner towards the camera. 70 mm lens.",
    front: "Reference photograph of the whole object, straight from the front. 70 mm lens.",
    side: "Reference photograph of the whole object, exact side view. 70 mm lens.",
    back: "Reference photograph, seen straight from behind. 70 mm lens.",
    wide: "Location photograph, wide view from eye height, nobody in it. 28 mm lens.",
  };
const stop = s => (/[.!?…"”]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`),
  big = s => s[0].toUpperCase() + s.slice(1);
const slug = s =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
/* Every picture the plan needs: { of, view, file, prompt, after: the file it has to resemble }. */
export function sheetsOf(plan) {
  const one = (of, o, views) =>
    views.map((view, i) => ({
      of,
      view,
      file: `assets/sheets/${slug(of)}-${slug(view)}.png`,
      ...(i && { after: `assets/sheets/${slug(of)}-${slug(views[0])}.png` }),
      prompt: `${i ? `The same subject as in the reference picture, unchanged: ${o.is}` : big(o.is)}. ${VIEWS[view] ?? `Reference photograph, ${view}.`} ${
        of === "place" ?
          `${o.light ? `Light: ${o.light}. ` : ""}Natural colour. No text, no logo, no famous landmark.`
        : PLAIN
      }`,
    }));
  return [
    ...Object.entries(plan.things ?? {})
      .filter(([, o]) => !o.scenery)
      .flatMap(([name, o]) =>
        one(
          name,
          o,
          o.sheets
            ?? (o.shape === "person" ? ["face front", "face side", "body front", "body side"] : ["three-quarter"]),
        ),
      ),
    ...(plan.place?.is ? one("place", plan.place, plan.place.sheets ?? ["wide"]) : []),
  ];
}
/* What a plan has to say before a model can be asked, beyond what the boxes need. */
export function gaps(plan) {
  const out = [];
  for (const k of ["story", "look", "sound"]) if (!plan[k]?.trim()) out.push(`"${k}" is empty`);
  if (!plan.place?.is?.trim()) out.push('"place" does not say what it is');
  for (const [name, o] of Object.entries(plan.things ?? {}))
    if (!o.is?.trim()) out.push(`${name}: "is" does not say what it looks like`);
  plan.shots.forEach((s, i) => {
    for (const k of ["frame", "ends", "light", "sound"]) if (!s[k]?.trim()) out.push(`shot ${i + 1}: "${k}" is empty`);
    if (!s.does?.length) out.push(`shot ${i + 1}: "does" says nothing that happens`);
    for (const [t] of s.does ?? [])
      if (!(t >= s.from && t <= s.to)) out.push(`shot ${i + 1}: something happens at ${t}, outside the shot`);
    for (const q of s.says ?? []) {
      if (!(q.from >= s.from && q.to <= s.to && q.to > q.from))
        out.push(`shot ${i + 1}: "${q.line}" needs from and to inside the shot`);
      const pace = q.line.trim().split(/\s+/).length / (q.to - q.from);
      if (pace > 3.5) out.push(`shot ${i + 1}: "${q.line}" would need ${pace.toFixed(1)} words a second`);
    }
  });
  return out;
}
/* Shots in groups of at most `most` seconds, so that a part never ends inside a shot. */
export function partsOf(shots, most = Infinity) {
  const out = [];
  for (const s of shots) {
    if (s.to - s.from > most + 1e-6)
      throw new Error(`the shot from ${s.from} to ${s.to} is longer than the ${most} s the model can make; divide it`);
    const now = out.at(-1);
    if (now && s.to - now[0].from <= most + 1e-6) now.push(s);
    else out.push([s]);
  }
  return out;
}
/* At most `most` pictures: first one of each subject, then the second of each, and so on, in the order of the plan. */
export function choose(sheets, most = Infinity) {
  const nth = new Map(),
    ranked = sheets.map((s, i) => {
      const n = nth.get(s.of) ?? 0;
      nth.set(s.of, n + 1);
      return { s, n, i };
    }),
    kept = new Set(
      [...ranked]
        .sort((a, b) => a.n - b.n || a.i - b.i)
        .slice(0, most)
        .map(q => q.s),
    );
  return sheets.filter(s => kept.has(s));
}

/* Use the same projected positions for the text and the list of reference pictures. */
function positions(plan, part, { W, H, fps }, say) {
  const visible = new Map();
  for (const [name, o] of Object.entries(plan.things ?? {})) {
    if (o.scenery) continue;
    const words = part.map(s => say.placeWords(plan, s, name, W, H, fps));
    if (words.some(Boolean)) visible.set(name, words);
  }
  return visible;
}
/* The text for one part. Its times start at 0. */
export function promptOf(plan, part, pictures, size, say, visible = positions(plan, part, size, say)) {
  const t0 = part[0].from,
    at = t => (t - t0).toFixed(1),
    counted = Object.entries(plan.things ?? {}).filter(([name]) => visible.has(name)),
    sizes = counted.filter(([, o]) => o.size).map(([name, o]) => `${say.called(name)} is ${o.size[1]} m high`),
    long = part.at(-1).to - t0;
  const blocks = [
    `${part.length} ${part.length > 1 ? "shots" : "shot"}, ${+long.toFixed(2)} seconds${part.length > 1 ? ", hard cuts between them" : ", without a cut"}. ${stop(plan.story)}`,
    pictures.length
      && `REFERENCES. ${pictures.map((p, i) => `Image ${i + 1} is ${say.called(p.of)}, ${p.view}.`).join(" ")} Use them only for identity, clothing, objects and place. Never show a reference sheet or its grey background; light everything anew with the light of the scene.`,
    counted.length && `SUBJECTS. ${counted.map(([name, o]) => `${big(say.called(name))}: ${stop(o.is)}`).join(" ")}`,
    `PLACE. ${stop(big(plan.place.is))}${plan.place.light ? ` Light: ${stop(plan.place.light)}` : ""}`,
    (plan.place.size || sizes.length)
      && `SCALE. ${[plan.place.size && stop(plan.place.size), sizes.length && stop(big(sizes.join(", ")))].filter(Boolean).join(" ")}`,
    ...part.map((s, i) => {
      const where = counted.map(([name]) => visible.get(name)[i]).filter(Boolean);
      return [
        `SHOT ${i + 1}, ${at(s.from)} to ${at(s.to)} s.`,
        `Camera: ${stop(say.cameraWords(plan, s))}`,
        `Frame: ${[...where.map(w => stop(big(w))), stop(s.frame)].join(" ")}`,
        `Action: ${s.does.map(([t, what]) => `at ${at(t)} s: ${stop(what)}`).join(" ")}`,
        ...(s.says ?? []).map(
          q =>
            `Speech: from ${at(q.from)} to ${at(q.to)} s ${say.called(q.who)} says${q.how ? `, ${q.how}` : ""}: "${q.line}"`,
        ),
        `End: ${stop(s.ends)}`,
        `Light: ${stop(s.light)}`,
        `Sound: ${stop(s.sound)}`,
      ].join("\n");
    }),
    plan.movement && `MOVEMENT. ${stop(plan.movement)}`,
    counted.length
      && `COUNT. Exactly ${counted.map(([name, o]) => `${o.count ?? (o.copies?.length ?? 0) + 1} ${name}`).join(", ")}. Nothing appears twice.`,
    `LOOK. ${stop(plan.look)}`,
    `SOUND. ${stop(plan.sound)}`,
    plan.never?.length && `NEVER. ${big(plan.never.join(", "))}.`,
  ];
  return blocks.filter(Boolean).join("\n\n") + "\n";
}

export async function planOf(film) {
  const file = film.data?.shots && join(film.root, film.data.shots);
  if (!file) throw new Error('this film has no plan; film.json names it as "data": { "shots": "shots.json" }');
  /* This runs in node, not in the browser, so it never takes the code of a kit that came with the project. */
  const plan = JSON.parse(readFileSync(file, "utf8"));
  /* Shapes the film adds are its own business; the page checks them. */
  const bad = say.faults(plan, {
    duration: film.duration,
    shapes: Object.values(plan.things ?? {}).map(o => o.shape ?? "box"),
  });
  if (bad.length) throw new Error(`shots.json: ${bad.join("\n")}`);
  return { plan, say };
}
/* Writes out/handoff: part-1.txt and so on, sheets.md, and handoff.json, which names for each part its text and pictures. */
export async function handoff(film, { seconds, images } = {}) {
  const { plan, say } = await planOf(film),
    open = gaps(plan);
  if (open.length) throw new Error(open.join("\n"));
  const dir = join(film.root, "out", "handoff"),
    sheets = sheetsOf(plan),
    size = { W: film.width, H: film.height, fps: film.fps };
  const parts = partsOf(plan.shots, seconds).map((part, i) => {
    const visible = positions(plan, part, size, say),
      inIt = sheets.filter(p => p.of === "place" || visible.has(p.of)),
      use = choose(inIt, images);
    return {
      n: i + 1,
      from: part[0].from,
      to: part.at(-1).to,
      cuts: part.slice(1).map(s => s.from),
      text: `out/handoff/part-${i + 1}.txt`,
      images: use.map(p => p.file),
      missing: use.map(p => p.file).filter(f => !existsSync(join(film.root, f))),
      "left out": inIt.filter(p => !use.includes(p)).map(p => p.file),
      prompt: promptOf(plan, part, use, size, say, visible),
    };
  });
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  for (const p of parts) await writeFile(join(film.root, p.text), p.prompt);
  await writeFile(
    join(dir, "sheets.md"),
    `# Reference pictures\n\nMake each one, look at it, and save it under its name. The first of a subject comes first; the others are made with it as reference.\n\n${sheets
      .map(p => `## ${p.file}\n\n${p.after ? `Reference: ${p.after}\n\n` : ""}${p.prompt}`)
      .join("\n\n")}\n`,
  );
  const list = {
    size: `${film.width}x${film.height}`,
    "never send": ["the animatic", "out/picture.mp4", "out/look"],
    parts: parts.map(({ prompt, ...p }) => p),
  };
  await writeFile(join(dir, "handoff.json"), JSON.stringify(list, null, 1) + "\n");
  return { dir, parts, sheets };
}
