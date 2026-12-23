/* One graphics card, many callers. Each asks for as many places as it opens pages and waits in line until that many are free. */
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const DIR = join(tmpdir(), "film-queue"),
  PLACES = Number(process.env.FILM_PLACES ?? 4);
export const alive = pid => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
};
/* A ticket is an empty file named order_pid_places. A ticket whose program has ended does not count, nor one that was not touched for five minutes: its number may belong to another program by now. */
const fresh = n => {
  try {
    return Date.now() - statSync(join(DIR, n)).mtimeMs < 3e5;
  } catch {
    return false;
  }
};
export const line = (names, isAlive = alive) =>
  names
    .map(n => {
      const [order, pid, places] = n.split("_").map(Number);
      return { n, order, pid, places };
    })
    .filter(k => isAlive(k.pid))
    .sort((a, b) => a.order - b.order || a.pid - b.pid);
export const myTurn = (tickets, name, places = PLACES) => {
  let used = 0;
  for (const k of tickets) {
    used += Math.min(k.places, places);
    if (k.n === name) return used <= places;
    if (used > places) return false;
  }
  return false;
};

export async function queue(places, job) {
  mkdirSync(DIR, { recursive: true });
  const name = `${Date.now()}_${process.pid}_${places}`,
    file = join(DIR, name),
    drop = () => rmSync(file, { force: true }),
    stop = () => process.exit(1),
    SIGNS = ["SIGINT", "SIGTERM"];
  writeFileSync(file, "");
  const beat = setInterval(() => {
    try {
      utimesSync(file, new Date(), new Date());
    } catch {
      writeFileSync(file, "");
    }
  }, 10000);
  beat.unref();
  process.once("exit", drop);
  for (const s of SIGNS) process.once(s, stop);
  try {
    await new Promise(r => setTimeout(r, 30)); /* someone who came a moment earlier may still be writing a ticket */
    for (let i = 0; ; i++) {
      const all = readdirSync(DIR),
        tickets = line(all.filter(fresh));
      if (i % 40 === 0) for (const n of all) if (!tickets.some(k => k.n === n)) rmSync(join(DIR, n), { force: true });
      if (myTurn(tickets, name)) break;
      if (i === 20) console.error("waiting for the graphics card");
      await new Promise(r => setTimeout(r, 250));
    }
    return await job();
  } finally {
    clearInterval(beat);
    drop();
    process.off("exit", drop);
    for (const s of SIGNS) process.off(s, stop);
  }
}

/* Runs job while no other program holds `file`. Waits up to `patience` ms for its turn, then says `busy`. */
export async function alone(file, busy, job, patience = 0) {
  const drop = () => rmSync(file, { force: true }),
    until = Date.now() + patience;
  for (;;) {
    try {
      writeFileSync(file, String(process.pid), { flag: "wx" });
      break;
    } catch (e) {
      if (e.code !== "EEXIST" && e.code !== "EPERM") throw e;
    }
    let pid;
    try {
      pid = Number(readFileSync(file, "utf8"));
    } catch {
      continue;
    }
    if (pid && !alive(pid)) drop();
    else if (Date.now() > until) throw new Error(busy);
    else await new Promise(r => setTimeout(r, 50));
  }
  process.once("exit", drop);
  try {
    return await job();
  } finally {
    process.off("exit", drop);
    drop();
  }
}
