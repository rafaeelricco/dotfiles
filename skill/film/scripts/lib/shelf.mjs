/* The page of the style catalog. It stands beside the folders of the styles, opens without a server and loads nothing from elsewhere. Its ground is a plain grey, because any other tint would change how the colours of a style look. */
const safe = s =>
    String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]),
  path = (...parts) => safe(parts.map(encodeURIComponent).join("/"));

/* A still keeps its own shape, because framing is part of a style: two wide ones or four tall ones to a row, all of a row equally high. */
const stills = s => {
  const L = s.stills.map(f => ({ f, wide: Number(s.look?.videos[Number.parseInt(f, 10) - 1]?.shape) || 16 / 9 })),
    rows = Math.max(1, Math.round(L.length / (L[0]?.wide < 1 ? 4 : 2))),
    cut = r => Math.round((r * L.length) / rows);
  return Array.from({ length: L.length && rows }, (_, r) => {
    const row = L.slice(cut(r), cut(r + 1)).map(
      q => `<img src="${path(s.name, "stills", q.f)}" alt="" loading="lazy" style="--wide:${q.wide}">`,
    );
    return `<div>${row.join("")}</div>`;
  }).join("");
};
const host = link => {
  try {
    const u = new URL(link);
    return /^https?:$/.test(u.protocol) ? u.host.replace(/^www\./, "") : "";
  } catch {
    return "";
  }
};
const card = s => {
  const b = s.brief,
    facts = [b.pace, b.camera, b.moves].filter(Boolean),
    links = [
      ...s.from.filter(host).map(l => `<a href="${safe(l)}" rel="noreferrer">${safe(host(l))}</a>`),
      ...s.sheets.map((f, i) => `<a href="${path(s.name, "sheets", f)}">sheet ${i + 1}</a>`),
      `<a href="${path(s.name, "style.md")}">style.md</a>`,
    ];
  return `<article data-text="${safe([s.name, s.is, ...s.tags].join(" ").toLowerCase())}" data-tags="${safe(JSON.stringify(s.tags))}">
<div class="stills">${stills(s) || "<p>No pictures: this style holds moves only.</p>"}</div>
${b.colours.length ? `<div class="colours">${b.colours.map(q => `<i style="background:${safe(q.colour)};flex-grow:${Math.max(2, 100 * q.share || 0)}" title="${safe(q.colour)}, ${Math.round(q.share * 100)}%"></i>`).join("")}</div>` : ""}
<header><h2>${safe(s.name)}</h2><button type="button" data-copy="${safe(s.name)}">Copy request</button></header>
<p>${safe(s.is)}</p>
${facts.length ? `<p class="facts">${facts.map(safe).join(" · ")}</p>` : ""}
${s.faults.length ? `<p class="fault">To fix: ${s.faults.map(safe).join("; ")}</p>` : ""}
<footer><span>${s.tags.map(safe).join(", ")}</span><span>${links.join(" ")}</span></footer>
</article>`;
};

export function page(list, mark) {
  const count = new Map();
  for (const s of list) for (const t of s.tags) count.set(t, (count.get(t) ?? 0) + 1);
  const tags = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
${mark}
<title>Film styles</title>
<style>
:root { --ground: #262626; --card: #303030; --ink: #f2f2f2; --soft: #b8b8b8; --line: #4a4a4a; --bad: #ffb39c }
@media (prefers-color-scheme: light) {
  :root { --ground: #dedede; --card: #ececec; --ink: #1a1a1a; --soft: #555; --line: #bdbdbd; --bad: #8f2a0c }
}
* { box-sizing: border-box; margin: 0 }
body { background: var(--ground); color: var(--ink); font: 15px/1.45 system-ui, sans-serif; padding: 28px clamp(16px, 3vw, 48px) 64px }
h1 { font-size: 22px; font-weight: 600 }
.bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 14px 0 24px }
input { flex: 0 1 260px; min-width: 0 }
input, button { font: inherit; font-size: 14px; color: inherit; background: none; border: 1px solid var(--line); border-radius: 6px; padding: 6px 11px; min-height: 36px }
button { cursor: pointer }
button:hover { border-color: var(--soft) }
button[aria-pressed="true"] { background: var(--ink); color: var(--ground); border-color: var(--ink) }
:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px }
main { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 440px), 1fr)); gap: 28px 24px; align-items: start }
article { background: var(--card); border-radius: 8px; overflow: hidden }
article[hidden] { display: none }
article > :not(.stills, .colours) { margin: 0 16px }
.stills, .stills div { display: flex; gap: 2px }
.stills { flex-direction: column }
.stills img { flex: var(--wide) 1 0; min-width: 0; aspect-ratio: var(--wide); object-fit: cover; display: block; background: var(--line) }
.stills p { padding: 40px 16px; color: var(--soft) }
.colours { display: flex; height: 26px; margin-top: 2px }
.colours i { flex: 1 1 0 }
article header { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding-top: 14px }
h2 { font-size: 17px; font-weight: 600; overflow-wrap: anywhere }
header button { flex: none }
article p { padding-top: 6px; max-width: 62ch }
.facts, footer { color: var(--soft); font-size: 14px }
.facts { font-variant-numeric: tabular-nums }
.fault { color: var(--bad) }
footer { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 20px; padding: 10px 0 16px }
footer a { color: inherit; margin-right: 10px }
footer a:last-child { margin-right: 0 }
#none { color: var(--soft) }
</style>
</head>
<body>
<h1>Film styles</h1>
<div class="bar">
<input type="search" id="find" placeholder="Search styles" aria-label="Search styles">
${tags.map(([t, n]) => `<button type="button" aria-pressed="false" data-tag="${safe(t)}">${safe(t)} ${n}</button>`).join("\n")}
</div>
<main>
${list.map(card).join("\n")}
</main>
<p id="none" role="status"${list.length ? " hidden" : ""}>${list.length ? "No style fits. Clear the search or a tag." : "No styles yet. Keep one with film keep."}</p>
<script>
const all = [...document.querySelectorAll("article")], find = document.getElementById("find"), none = document.getElementById("none"), on = new Set();
const show = () => {
  const words = find.value.toLowerCase().split(/\\s+/).filter(Boolean);
  let n = 0;
  for (const a of all) {
    const tags = JSON.parse(a.dataset.tags);
    a.hidden = !(words.every(w => a.dataset.text.includes(w)) && [...on].every(t => tags.includes(t)));
    n += !a.hidden;
  }
  none.hidden = n > 0;
};
find.addEventListener("input", show);
document.addEventListener("click", async e => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.tag !== undefined) {
    on.has(b.dataset.tag) ? on.delete(b.dataset.tag) : on.add(b.dataset.tag);
    b.setAttribute("aria-pressed", on.has(b.dataset.tag));
    return show();
  }
  const text = "/film Make a film in the style " + b.dataset.copy + ": ", was = "Copy request";
  try { await navigator.clipboard.writeText(text); b.textContent = "Copied" }
  catch { prompt("Copy this", text) }
  setTimeout(() => { b.textContent = was }, 1500);
});
</script>
</body>
</html>
`;
}
