import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { hash, inspect, local, metaFile, read } from "./discover.mjs";
import { id } from "./templates.mjs";
import { validate } from "./validate.mjs";

export function closed() {
  const r = spawnSync("/usr/bin/pgrep", ["-x", "CapCut"], { encoding: "utf8" });
  if (r.status === 0) throw new Error("Quit CapCut completely before writing a project");
  if (r.status !== 1 || r.stderr)
    throw new Error("Could not verify CapCut is closed: " + (r.error?.message ?? r.stderr));
}
export function atomic(file, contents) {
  const tmp = file + "." + id() + ".tmp";
  try {
    writeFileSync(tmp, contents, {
      flag: "wx",
      mode: existsSync(file) ? statSync(file).mode & 0o777 : 0o600,
      flush: true,
    });
    renameSync(tmp, file);
  } finally {
    rmSync(tmp, { force: true });
  }
}

export function stage(project, dir, result) {
  if (project.diverged.length) throw new Error("Timeline copies disagree. Reopen and save in CapCut first.");
  const media = validate(project, result.d);
  const plan = { dir: project.dir, base: project.digest, media, ...result };
  plan.checksum = hash(JSON.stringify(plan));
  atomic(join(dir, "plan.json"), JSON.stringify(plan));
  return plan;
}
export function pending(project, dir) {
  const { checksum, ...plan } = read(local(dir, "plan.json"));
  if (hash(JSON.stringify(plan)) !== checksum) throw new Error("Staged plan changed. Plan again.");
  if (project.diverged.length || plan.dir !== project.dir || plan.base !== project.digest)
    throw new Error("Project changed since planning. Inspect and plan again.");
  if (JSON.stringify(validate(project, plan.d)) !== JSON.stringify(plan.media))
    throw new Error("Media changed since planning");
  return plan;
}

// Only the fixed paths discovered in the current project can be written, including on restore.
export function install(project, dir, backup, { check = closed, write = atomic } = {}) {
  check();
  const lock = join(project.dir, ".film-lock");
  mkdirSync(lock);
  try {
    const names = [...project.copies, metaFile];
    const original = Object.fromEntries(names.map(n => [n, project.files[n]]));
    let next;
    if (backup !== undefined) {
      if (!/^[0-9]+-[0-9A-F-]{36}$/.test(backup)) throw new Error("Invalid backup ID");
      const saved = read(local(dir, backup + ".json"));
      if (
        saved.dir !== project.dir
        || saved.project !== project.meta.draft_id
        || saved.timeline !== project.d.id
        || hash(JSON.stringify(saved.files)) !== saved.checksum
        || Object.keys(saved.files).join() !== names.join()
      )
        throw new Error("Backup does not match this project");
      next = saved.files;
    } else {
      const { d } = pending(project, dir);
      next = Object.fromEntries(project.copies.map(n => [n, JSON.stringify(d)]));
      next[metaFile] = JSON.stringify({ ...project.meta, tm_duration: d.duration });
    }
    const token = Date.now() + "-" + id(),
      file = join(dir, token + ".json");
    const snapshot = {
      dir: project.dir,
      project: project.meta.draft_id,
      timeline: project.d.id,
      files: original,
      checksum: hash(JSON.stringify(original)),
    };
    writeFileSync(file, JSON.stringify(snapshot), { flag: "wx", mode: 0o600, flush: true });
    if (hash(JSON.stringify(read(file).files)) !== snapshot.checksum) throw new Error("Backup verification failed");
    const paths = names.map(n => local(project.dir, n)),
      changed = [];
    check();
    if (inspect(project.dir).digest !== project.digest) throw new Error("Project changed before writing");
    try {
      for (const [i, path] of paths.entries()) {
        if (readFileSync(path, "utf8") !== original[names[i]]) throw new Error("Concurrent project edit");
        write(path, next[names[i]]);
        changed.push(i);
      }
      const after = inspect(project.dir);
      if (names.some(n => after.files[n] !== next[n])) throw new Error("Write verification failed");
      atomic(join(dir, "last.json"), JSON.stringify({ digest: after.digest, backup: token }));
      return {
        project: after.meta.draft_name,
        seconds: after.d.duration / 1e6,
        backup: token,
        file,
        digest: after.digest,
      };
    } catch (e) {
      const failed = [];
      for (const i of changed.reverse()) {
        try {
          const path = paths[i],
            name = names[i];
          if (readFileSync(path, "utf8") !== next[name]) throw new Error("Concurrent edit");
          atomic(path, original[name]);
          if (readFileSync(path, "utf8") !== original[name]) throw new Error("Rollback failed");
        } catch {
          failed.push(names[i]);
        }
      }
      throw new Error(
        e.message + (failed.length ? " — check " + failed.join(", ") : " — rolled back") + ". Backup " + file,
      );
    }
  } finally {
    rmdirSync(lock);
  }
}
