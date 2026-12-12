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

test("broken pump deadlocks and misses both jobs", () => {
  const sim = simulate(load("pump.broken.json"));
  assert.ok(sim.findings.some((item) => item.id === "deadlock"));
  assert.ok(sim.deadlock.includes("pump"));
  assert.equal(sim.metrics.deadline_misses, 2);
  assert.equal(sim.metrics.completed_jobs, 0);
});

test("fixed pump completes every job inside its period", () => {
  const sim = simulate(load("pump.fixed.json"));
  assert.deepEqual(sim.findings, []);
  assert.equal(sim.metrics.completed_jobs, 15);
  assert.equal(sim.metrics.deadline_misses, 0);
  assert.equal(sim.metrics.service_requests, 25);
});

test("timeline records a running thread for every tick", () => {
  const sim = simulate(load("pump.fixed.json"));
  assert.equal(sim.timeline.length, 100);
  assert.ok(sim.timeline.every((row) => typeof row.running === "string"));
});
