import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseSpec } from "../core/spec.js";
import { simulate } from "../core/sim.js";

function load(name) {
  const parsed = parseSpec(readFileSync(join("examples", name), "utf8"));
  assert.equal(parsed.ok, true);
  return parsed.spec;
}

test("without priority inheritance, the high-priority client misses its deadline", () => {
  const sim = simulate(load("inversion.off.json"));
  assert.ok(sim.findings.some((item) => item.id === "deadline-miss"));
  assert.ok(sim.metrics.deadline_misses > 0);
});

test("with priority inheritance, the same system meets every deadline", () => {
  const sim = simulate(load("inversion.on.json"));
  assert.equal(sim.metrics.deadline_misses, 0);
  assert.equal(sim.findings.filter((item) => item.id === "deadline-miss").length, 0);
});
