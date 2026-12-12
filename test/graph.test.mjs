import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseSpec } from "../core/spec.js";
import { analyzeGraph } from "../core/graph.js";

function load(name) {
  const parsed = parseSpec(readFileSync(join("examples", name), "utf8"));
  assert.equal(parsed.ok, true);
  return parsed.spec;
}

test("broken pump has a call cycle, inversion risk and an over-budget partition", () => {
  const graph = analyzeGraph(load("pump.broken.json"));
  const ids = graph.findings.map((item) => item.id);
  assert.ok(ids.includes("call-cycle"));
  assert.ok(ids.includes("priority-inversion"));
  assert.ok(ids.includes("partition-over-budget"));
});

test("fixed pump is clean", () => {
  const graph = analyzeGraph(load("pump.fixed.json"));
  assert.deepEqual(graph.findings, []);
});

test("aps example exceeds its partition budget", () => {
  const graph = analyzeGraph(load("aps-overrun.json"));
  assert.ok(graph.findings.some((item) => item.id === "partition-over-budget"));
});
