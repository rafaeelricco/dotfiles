/* Real footage. film.json names the clips; the command turns each into numbered pictures, so any moment can be shown in any order and at any speed.
   A picture that is not in memory yet is noted and shown black; main.js then loads what was noted and draws the frame again. */
import * as THREE from "three";
import { image } from "./stage.js";

const KEEP = 48,
  held = new Map(),
  wanted = new Map(),
  empty = Object.assign(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1), { needsUpdate: true });
let CLIPS = {};
/* Called once by main.js with the clips of film.json. */
export const useClips = list => {
  CLIPS = list;
};
/* The picture of a clip at a second of that clip. Past its ends it holds the first or last picture. */
export function clip(name, second) {
  const c = CLIPS[name];
  if (!c) throw new Error(`film.json has no clip "${name}"; it has: ${Object.keys(CLIPS).join(", ") || "none"}`);
  const i = Math.min(c.frames, Math.max(1, Math.floor(second * c.fps + 1e-6) + 1)),
    url = `/${c.dir}/${String(i).padStart(5, "0")}.jpg`,
    t = held.get(url);
  if (!t) {
    wanted.set(url, true);
    return empty;
  }
  held.delete(url);
  held.set(url, t);
  return t;
}
/* [width, height] of a clip in pixels. */
export const size = name => [CLIPS[name].width, CLIPS[name].height];
/* Loads what was asked for and missing. True when the frame has to be drawn again. */
export async function fetchWanted() {
  if (!wanted.size) return false;
  const urls = [...wanted.keys()];
  wanted.clear();
  for (const [i, t] of (await Promise.all(urls.map(image))).entries()) held.set(urls[i], t);
  while (held.size > Math.max(KEEP, urls.length)) {
    const [url, t] = held.entries().next().value;
    t.dispose();
    held.delete(url);
  }
  return true;
}
/* The part of a w by h picture that fills a box of the other shape: a crop for g.box. at: which part to keep, 0 to 1 each way; zoom closer than 1 shows more detail. */
export function cover(w, h, boxW, boxH, { at = [0.5, 0.5], zoom = 1 } = {}) {
  const k = Math.max(boxW / w, boxH / h) * zoom,
    cw = boxW / (w * k),
    ch = boxH / (h * k);
  return [(1 - cw) * at[0], (1 - ch) * at[1], cw, ch];
}
