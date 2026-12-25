import test from "node:test";
import assert from "node:assert/strict";
import { cutUp, stale } from "../lib/pieces.mjs";

test("pieces cover every frame once and the last one may be short", () => {
  assert.deepEqual(cutUp(150, 60), [
    [0, 60],
    [60, 120],
    [120, 150],
  ]);
  assert.deepEqual(cutUp(120, 60).at(-1), [60, 120]);
});
test("without a range only pieces that are missing or look different are drawn", () => {
  const list = cutUp(240, 60),
    now = { 0: "a", 1: "b", 2: "c", 3: "d" };
  assert.deepEqual(stale(list, { have: [true, true, false, true], was: { 0: "a", 1: "x", 3: "d" }, now }), [1, 2]);
  assert.deepEqual(stale(list, { have: [false, false, false, false], was: {}, now }), [0, 1, 2, 3]);
});
test("a range draws every piece it touches, changed or not", () => {
  const list = cutUp(240, 60),
    all = { have: [true, true, true, true], was: { 0: "a" }, now: { 0: "a" } };
  assert.deepEqual(stale(list, { ...all, range: [0, 60] }), [0]);
  assert.deepEqual(stale(list, { ...all, range: [59, 121] }), [0, 1, 2]);
});
