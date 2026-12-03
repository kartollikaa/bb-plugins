import { test } from "node:test";
import assert from "node:assert/strict";
import { diffSegments } from "../lib/diff-stat.ts";

test("the diff bar splits five blocks by share of changed lines", () => {
  assert.deepEqual(diffSegments(42, 8), { added: 4, deleted: 1 });
  assert.deepEqual(diffSegments(10, 10), { added: 3, deleted: 2 });
  assert.deepEqual(diffSegments(0, 30), { added: 0, deleted: 5 });
});

test("a small side of the diff keeps one block", () => {
  assert.deepEqual(diffSegments(1, 999), { added: 1, deleted: 4 });
  assert.deepEqual(diffSegments(999, 1), { added: 4, deleted: 1 });
});

test("an empty diff has no coloured blocks", () => {
  assert.deepEqual(diffSegments(0, 0), { added: 0, deleted: 0 });
});
