/* What a film needs on this computer. Each check is { what, ok, fix }; fix is the one command that adds what is missing. */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { text } from "./ffmpeg.mjs";
import { BROWSER, FLAGS, SKILL } from "./page.mjs";

const by = (win, mac, linux) => ({ win32: win, darwin: mac })[process.platform] ?? linux;
const tool = (cmd, args) => {
  try {
    const r = text(cmd, args);
    return r.code ? null : r.out + r.err;
  } catch {
    return null;
  }
};
/* Graphics made by the processor give the same pictures, only some fifty times slower. */
export const software = name => /swiftshader|llvmpipe|softpipe|basic render|warp|software/i.test(name);

async function graphics() {
  const { chromium } = await import("playwright-core");
  if (
    !existsSync(chromium.executablePath())
    && !(await chromium
      .launch()
      .then(b => b.close().then(() => true))
      .catch(() => false))
  )
    return [{ what: "a browser that draws the frames", ok: false, fix: BROWSER }];
  const browser = await chromium.launch({ headless: true, args: FLAGS }),
    page = await browser.newPage(),
    name = await page.evaluate(() => {
      const g = document.createElement("canvas").getContext("webgl2"),
        e = g?.getExtension("WEBGL_debug_renderer_info");
      return g ? g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER) : "";
    });
  const version = browser.version();
  await browser.close();
  const card = /ANGLE \([^,]*, ([^,(]+)/.exec(name)?.[1].trim() ?? name;
  return [
    { what: `browser ${version}`, ok: true },
    name ?
      {
        what:
          software(name) ?
            `no graphics card in use, ${card} draws on the processor and is very slow`
          : `graphics card: ${card}`,
        ok: !software(name),
        fix: "update the driver of the graphics card, and do not work through a remote desktop",
      }
    : { what: "WebGL 2", ok: false, fix: "update the driver of the graphics card" },
  ];
}

export async function doctor() {
  const out = [],
    [major] = process.versions.node.split(".").map(Number),
    add = (what, ok, fix) => out.push({ what, ok, fix });
  add(
    `node ${process.versions.node}${major < 22 ? ", 22 or later is needed" : ""}`,
    major >= 22,
    by("winget install OpenJS.NodeJS.LTS", "brew install node", "use the installer of nodejs.org"),
  );
  const mpeg = tool("ffmpeg", ["-hide_banner", "-version"]),
    version = /ffmpeg version n?(\d+)\.(\d+)/.exec(mpeg ?? ""),
    old = version && +version[1] * 100 + +version[2] < 501,
    h264 = mpeg && /\blibx264\b/.test(tool("ffmpeg", ["-hide_banner", "-encoders"]) ?? "");
  add(
    mpeg ?
      `ffmpeg ${/ffmpeg version (\S+)/.exec(mpeg)[1]}${h264 ? " with libx264" : ", without libx264"}${old ? ", 5.1 or later is needed" : ""}`
    : "ffmpeg",
    Boolean(h264 && !old && tool("ffprobe", ["-version"])),
    by("winget install Gyan.FFmpeg", "brew install ffmpeg", "sudo apt install ffmpeg"),
  );
  const uv = tool("uv", ["--version"]);
  add(
    uv ? uv.trim() : "uv, which runs the sound",
    Boolean(uv),
    by("winget install astral-sh.uv", "brew install uv", "curl -LsSf https://astral.sh/uv/install.sh | sh"),
  );
  const parts = ["three", "playwright-core"].every(m => existsSync(join(SKILL, "scripts", "node_modules", m)));
  add("three and playwright-core", parts, `npm ci --prefix "${join(SKILL, "scripts")}"`);
  if (parts)
    out.push(
      ...(await graphics().catch(e => [
        { what: `the browser does not start: ${e.message.split("\n")[0]}`, ok: false, fix: BROWSER },
      ])),
    );
  const free = (process.availableMemory?.() ?? 0) / 2 ** 30;
  add(
    `${free.toFixed(1)} GB of memory free${free < 4 ? ", which is little: render with --parts 1" : ""}`,
    free >= 2,
    "close other programs",
  );
  return out;
}
