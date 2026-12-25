/* Serves a project to a headless browser that draws on the real graphics card. */
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readFile, realpath } from "node:fs/promises";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { clips } from "./clips.mjs";
import { queue } from "./queue.mjs";
import { why } from "./why.mjs";

export const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const MODULES = join(SKILL, "scripts", "node_modules");
export const BROWSER = `node "${join(MODULES, "playwright-core", "cli.js")}" install chromium-headless-shell`;
const MIME = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".wav": "audio/wav",
};
export const FLAGS = [
  "--enable-gpu",
  "--ignore-gpu-blocklist",
  "--disable-renderer-backgrounding",
  "--disable-background-timer-throttling",
  "--disable-backgrounding-occluded-windows",
  ...(process.platform === "win32" ? ["--use-angle=d3d11"]
  : process.platform === "darwin" ? ["--use-angle=metal"]
  : ["--use-angle=gl"]),
];
/* Runs before the film does. It times every frame, ends the work when a shader does not compile, and refuses a font that the browser would silently replace. */
const EYES = `const took = window.took = [], G = WebGL2RenderingContext.prototype, C = CanvasRenderingContext2D.prototype, O = OffscreenCanvasRenderingContext2D.prototype, { clear, finish } = G, { drawImage } = C, { toBlob } = HTMLCanvasElement.prototype, font = Object.getOwnPropertyDescriptor(C, 'font'), fine = new Set(), say = console.error
let from = 0, ms = 0; const done = (c) => { if (c.id === 'scene' && ms) { took.push(ms / 1000); ms = 0 } }
G.clear = function (m) { from ||= performance.now(); clear.call(this, m) }
G.finish = function () { finish.call(this); ms += performance.now() - from; from = 0 }
C.drawImage = function (c, ...o) { done(c); drawImage.call(this, c, ...o) }
const copy = O.drawImage; O.drawImage = function (c, ...o) { done(c); copy.call(this, c, ...o) }
HTMLCanvasElement.prototype.toBlob = function (...o) { done(this); toBlob.apply(this, o) }
Object.defineProperty(C, 'font', { ...font, set(v) { if (!fine.has(v)) { const name = /(?:px|em|pt|%)(?:\\/\\S+)?\\s+(?:"([^"]+)"|'([^']+)'|([^,]+))/.exec(v)?.slice(1).find(Boolean)?.trim(); if (name === 'sans-serif') console.log('words are set in the font of this computer; choose one with useFont'); if (name && !/^(serif|sans-serif|monospace|system-ui|ui-[a-z-]+|cursive|fantasy|emoji|math)$/.test(name) && ![...document.fonts].some((f) => f.family.replace(/["']/g, '') === name)) throw new Error('the font "' + name + '" is not loaded; add it with: film font <dir> "' + name + '"'); fine.add(v) } font.set.call(this, v) } })
console.error = (...o) => { const s = o.join(' '); if (s.includes('Shader Error')) throw new Error(s); say(...o) }
window.ask = async (name, o) => { took.length = ms = from = 0; try { return { value: await (typeof film[name] === 'function' ? film[name](...o) : film[name]), took: [...took] } } catch (e) { return { error: e?.stack ?? String(e), took: [...took] } } }`;
const html = ({
  width,
  height,
  title,
}) => `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>${String(title ?? "film").replace(/[<&]/g, " ")}</title><style>*{margin:0}body{background:#000}canvas{display:block}</style><canvas id="scene" width="${width}" height="${height}"></canvas><script>{${EYES}}</script>
<script type="importmap">{"imports":{"three":"/@three/build/three.module.js","three/addons/":"/@three/examples/jsm/","kit/":"/kit/"}}</script>
<script type="module">import { open } from 'kit/main.js'; open().catch((e) => { window.filmError = e?.stack ?? String(e) })</script></html>`;
const inside = (root, path) => {
  const p = normalize(join(root, path));
  return p === root || p.startsWith(root + sep) ? p : null;
};
/* The file behind a path, when it still lies in this folder after every link is followed. */
export const reach = async (root, path) => {
  const [home, file] = await Promise.all([root, path].map(p => realpath(p)));
  if (!file.startsWith(home + sep))
    throw new Error(`${path} lies outside the project; copy it into the folder of the film`);
  return file;
};
/* A film that was frozen carries its own kit; any other uses the skill's. */
export const kitOf = dir =>
  existsSync(join(dir, "kit", "stage.js")) ? join(dir, "kit") : join(SKILL, "assets", "kit");

export async function project(dir) {
  if (!dir) throw new Error("name the folder of the film");
  const root = resolve(dir),
    text = await readFile(join(root, "film.json"), "utf8").catch(() => {
      throw new Error(`${root} has no film.json; make a project with: film new <dir>`);
    });
  let info;
  try {
    info = JSON.parse(text);
  } catch (e) {
    throw new Error(`film.json is not valid JSON: ${e.message}`);
  }
  if (!(info.duration > 0)) throw new Error("film.json needs a duration in seconds");
  const odd = Object.values(info.palette ?? {}).find(c => !/^#[\da-f]{6}$/i.test(c));
  if (odd !== undefined)
    throw new Error(`film.json has the palette colour ${JSON.stringify(odd)}; write it with six digits, as "#1b1230"`);
  const files = [
    ...(info.fonts ?? []).map(f => ["font", f.file]),
    ...Object.values(info.pictures ?? {}).map(f => ["picture", f]),
    ...Object.values(info.data ?? {}).map(f => ["data", f]),
    ...[info.music ?? [], info.voice ?? []].flat().map(f => ["sound", f.file ?? f]),
  ];
  for (const [kind, f] of files)
    if (!existsSync(join(root, String(f)))) throw new Error(`film.json names the ${kind} ${f}, but it is not there`);
  /* What a film names can end up in out/, which its own code can read. */
  for (const f of [...files.map(([, f]) => f), ...Object.values(info.clips ?? {}).map(c => c.file ?? c)])
    if (existsSync(join(root, String(f)))) await reach(root, join(root, String(f)));
  for (const { file } of info.fonts ?? [])
    if (!/^(wOF2|wOFF|OTTO|true|\0\x01\0\0)/.test((await readFile(join(root, file))).toString("latin1", 0, 4)))
      throw new Error(`${file} is not a font a browser can read; it takes woff2, woff, ttf and otf`);
  return { ...info, root, width: info.width ?? 1920, height: info.height ?? 1080, fps: info.fps ?? 60 };
}
/* The moment each frame of a call to the page shows. */
const every = ([a, b, fps], step = 1) =>
  Array.from({ length: Math.ceil((b - a) / step) }, (_, i) => (a + i * step + (step - 1) / 2) / fps);
const MOMENTS = { sheet: ([t]) => t, run: o => every(o), print: o => every(o, 4) };
/* The usual time a frame takes and the frames that took over two seconds, in words. pace: [{ t, s, first }], first marks the frame in which a page also builds its shaders. */
export function paceOf(pace) {
  const list = pace.map(p => p.s).sort((a, b) => a - b),
    slow = pace.filter(p => p.s > 2).sort((a, b) => b.s - a.s),
    far = pace.filter(p => !p.first).reduce((m, p) => (p.s > m.s ? p : m), { s: 0 });
  return {
    usual: list[list.length >> 1] ?? 0,
    text:
      list.length ?
        `${list[list.length >> 1].toFixed(2)} s a frame${far.s > 0.5 ? `, slowest ${far.s.toFixed(1)} s at ${far.t.toFixed(3)}` : ""}`
      : "",
    slow: slow
      .slice(0, 5)
      .map(
        p =>
          `the frame at ${p.t.toFixed(3)} s took ${p.s.toFixed(1)} s${p.first ? ", with the time to build its shaders" : ""}`,
      ),
  };
}

/* Opens `pages` copies of the project and hands them to job. on receives what the pages send: on.frame(i, bytes), on.sheet(bytes).
   page.ask(name, ...) calls a part of window.film; how long its frames took is added to pace, which job gets second. */
export async function withPages(film, pages, on, job) {
  if (!existsSync(join(MODULES, "three")))
    throw new Error(`run this once: npm ci --prefix "${join(SKILL, "scripts")}"`);
  const { chromium } = await import("playwright-core"),
    lost = new Set(),
    pace = [];
  let broken;
  const told = stack => new Error(why(stack, { src: join(film.root, "src"), kit: kitOf(film.root), lost: [...lost] }));
  const footage = film.clips && (await clips(film));
  return queue(pages, async () => {
    const server = createServer(async (q, r) => {
      const path = decodeURIComponent(q.url.split("?")[0]);
      if (q.method === "POST") {
        const parts = [];
        for await (const c of q) parts.push(c);
        const body = Buffer.concat(parts);
        await Promise.resolve(
          path.startsWith("/@frame/") ? on.frame(Number(path.slice(8)), body) : on.sheet(body),
        ).catch(e => {
          broken ??= e;
        });
        return r.end();
      }
      try {
        if (path === "/") {
          r.setHeader("content-type", "text/html");
          return r.end(html(film));
        }
        if (path === "/film.json") {
          r.setHeader("content-type", MIME[".json"]);
          return r.end(JSON.stringify({ ...film, root: undefined, clips: footage }));
        }
        const kit = kitOf(film.root),
          own = kit === join(film.root, "kit"),
          [root, file] =
            path.startsWith("/@three/") ? [join(MODULES, "three"), inside(join(MODULES, "three"), path.slice(8))]
            : path.startsWith("/kit/") ? [own ? film.root : kit, inside(kit, path.slice(5))]
            : [film.root, inside(film.root, path.slice(1))];
        const body = await readFile(await reach(root, file));
        r.setHeader("content-type", MIME[extname(file)] ?? "application/octet-stream");
        r.end(body);
      } catch {
        if (!/^\/(favicon\.ico|times\.json)$/.test(path)) lost.add(path.slice(1));
        r.statusCode = 404;
        r.end();
      }
    }).listen(0, "127.0.0.1");
    await new Promise(ok => server.once("listening", ok));
    const browser = await chromium.launch({ headless: true, args: FLAGS }).catch(e => {
        server.close();
        throw /Executable doesn't exist/.test(e.message) ?
            new Error(`the browser that draws is not installed; run: ${BROWSER}`)
          : e;
      }),
      seen = new Set();
    const say = (kind, text) => {
      const s = `${kind}: ${text}`.slice(0, 1800);
      if (!seen.has(s)) {
        seen.add(s);
        console.error(s);
      }
    };
    try {
      const open = await Promise.all(
        Array.from({ length: pages }, async () => {
          const p = await browser.newPage({ viewport: { width: 800, height: 450 } });
          p.setDefaultTimeout(0);
          p.on("console", m => {
            if (m.type() === "error" && !/favicon|times\.json|404/.test(m.text())) say("page", m.text());
            else if (m.type() === "log") say("log", m.text());
          });
          p.on("pageerror", e => say("page", e.stack ?? e.message));
          await p.goto(`http://127.0.0.1:${server.address().port}/`);
          await p.waitForFunction(() => window.film || window.filmError, null, { timeout: 90000 });
          const bad = await p.evaluate(() => window.filmError);
          if (bad) throw told(bad);
          let first = true;
          p.ask = async (name, ...o) => {
            const r = await p.evaluate(([n, a]) => window.ask(n, a), [name, o]),
              at = MOMENTS[name]?.(o) ?? [],
              t = at[r.took.length];
            if (name !== "print")
              r.took.slice(0, at.length).forEach((s, i) => pace.push({ t: at[i], s, first: first && !i }));
            if (at.length) first = false;
            if (!r.error) return r.value;
            const e = told(r.error);
            if (t !== undefined) e.message += `\n    while drawing ${t.toFixed(3)} s`;
            throw e;
          };
          return p;
        }),
      );
      const made = await job(open, pace);
      if (broken) throw broken;
      return made;
    } finally {
      await browser.close();
      server.close();
    }
  });
}
