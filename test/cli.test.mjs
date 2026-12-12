import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CLI = join(process.cwd(), "bin", "loom");
const run = (args) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });

test("check exits 1 for the broken model and 0 for the fixed one", () => {
  assert.equal(run(["check", "examples/pump.broken.json"]).status, 1);
  assert.equal(run(["check", "examples/pump.fixed.json"]).status, 0);
});

test("simulate --json exposes the deadlock and metrics", () => {
  const result = run(["simulate", "examples/pump.broken.json", "--json"]);
  assert.equal(result.status, 1);
  const data = JSON.parse(result.stdout);
  assert.ok(data.sim.deadlock.length > 0);
  assert.equal(data.sim.metrics.deadline_misses, 2);
});

test("gen writes the QNX artifacts", () => {
  const out = mkdtempSync(join(tmpdir(), "loom-cli-gen-"));
  try {
    const result = run(["gen", "examples/pump.fixed.json", "--out", out]);
    assert.equal(result.status, 0);
    assert.ok(existsSync(join(out, "src", "pump.c")));
    assert.ok(existsSync(join(out, "config", "slm.cfg")));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("report writes a self-contained HTML file", () => {
  const dir = mkdtempSync(join(tmpdir(), "loom-cli-report-"));
  try {
    const file = join(dir, "twin.html");
    const result = run(["report", "examples/pump.fixed.json", "--html", file]);
    assert.equal(result.status, 0);
    assert.ok(existsSync(file));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
