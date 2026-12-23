import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const scripts = fileURLToPath(new URL("../lib", import.meta.url));
/* Findings for what should be said against what was heard, one word each half second. No model is needed. */
const compare = (asked, heard, late = 0, sure = 0.9) => {
  const code = `import sys,json;sys.dont_write_bytecode=True;sys.path.insert(0,sys.argv[1]);import heard;a,b=json.loads(sys.argv[2]);print(json.dumps(heard.compare(a,b)))`;
  const words = (s, by, ...more) =>
    s
      .split(" ")
      .filter(Boolean)
      .map((w, i) => [w, i / 2 + by, i / 2 + by + 0.4, ...more]);
  const r = spawnSync(
    "uv",
    ["run", "--no-project", "python", "-c", code, scripts, JSON.stringify([words(asked, 0), words(heard, late, sure)])],
    { encoding: "utf8" },
  );
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};
const kinds = list => list.map(q => q[1]);

test("the same words pass, whatever their marks, case and numbers", () =>
  assert.deepEqual(compare("Not one answer, but three.", "not 1 answer but Three"), []));
test("a word that is missing, changed or added stops", () => {
  assert.match(compare("it is not ready", "it is ready")[0][2], /"not" is not heard/);
  assert.match(compare("it is not ready", "it is now ready")[0][2], /heard as "now"/);
  assert.match(compare("it is ready", "it is ready um")[0][2], /not in the script/);
  assert.deepEqual(kinds(compare("it is not ready", "it is now ready")), ["stop"]);
});
test("an invented name spelled another way asks for a look", () =>
  assert.deepEqual(kinds(compare("meet Lumora today", "meet Lumorah today")), ["look"]));
test("a late or doubtful word asks for a look", () => {
  assert.deepEqual(kinds(compare("ready now", "ready now", 0.6)), ["look", "look"]);
  assert.deepEqual(kinds(compare("ready", "ready", 0, 0.2)), ["look"]);
});
