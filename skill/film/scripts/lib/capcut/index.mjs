import { existsSync, mkdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { find, hash, inspect, local, read, ROOT, summary } from "./discover.mjs";
import { atomic, install, pending, stage } from "./install.mjs";
import { preview } from "./preview.mjs";
import { extract } from "./templates.mjs";
import { build, revise } from "./timeline.mjs";

const flags = {
  inspect: [],
  templates: [],
  plan: [],
  preview: ["at"],
  revise: ["at", "track", "set"],
  apply: [],
  restore: ["backup"],
};
export async function capcut([action, name, ...rest], o) {
  if (!Object.hasOwn(flags, action) || !name || rest.length)
    throw new Error("Specify one CapCut action and one exact project name");
  for (const flag of Object.keys(o))
    if (!["root", "work", ...flags[action]].includes(flag)) throw new Error("Unexpected --" + flag);
  const root = realpathSync(o.root ?? ROOT),
    project = inspect(find(name, root));
  if (project.meta.draft_name !== name) throw new Error("Project changed during discovery");
  if (action === "inspect") return summary(project);
  const work = realpathSync(o.work ?? ".");
  if (work === root || work.startsWith(root + "/")) throw new Error("Keep the work folder outside CapCut projects");
  const base = join(work, ".film-capcut"),
    dir = join(base, hash(project.meta.draft_id).slice(0, 24));
  for (const path of [base, dir]) {
    mkdirSync(path, { recursive: true, mode: 0o700 });
    if (realpathSync(path) !== path) throw new Error("Use a local work directory without symlinks");
  }
  switch (action) {
    case "templates": {
      const samples = extract(project);
      atomic(join(base, "templates.json"), JSON.stringify(samples));
      return {
        version: samples.version,
        templates: Object.keys(samples.samples),
        adjustments: samples.samples.adjust?.entries.filter(v => v.group === "effects").map(v => v.m.type),
      };
    }
    case "apply":
      return install(project, dir);
    case "restore":
      if (!o.backup) throw new Error("Use --backup with the backup ID printed by apply");
      return install(project, dir, o.backup);
    case "preview": {
      const plan = pending(project, dir);
      return preview(plan.d, dir, o.at ?? plan.change?.at);
    }
    case "plan":
    case "revise": {
      const result =
        action === "plan" ?
          build(project, read(local(base, "templates.json")), read(join(work, "edit.json")), work)
        : revise(project, Number(o.track), o.at, JSON.parse(o.set ?? "{}"));
      const plan = stage(project, dir, result),
        last = join(dir, "last.json");
      const prior = existsSync(last) ? read(local(dir, "last.json")) : undefined;
      return {
        plan: join(dir, "plan.json"),
        basedOn: plan.base,
        changedSinceApply: prior && prior.digest !== plan.base,
        seconds: plan.d.duration / 1e6,
        tracks: plan.d.tracks.map(t => [t.type, t.name, t.segments.length]),
        change: plan.change,
        words: plan.cut?.words,
        gone: plan.cut?.gone,
      };
    }
  }
}
