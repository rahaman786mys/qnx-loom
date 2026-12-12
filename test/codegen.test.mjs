import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseSpec } from "../core/spec.js";
import { generate } from "../core/codegen.js";
import { renderHtml } from "../core/report.js";
import { analyzeGraph } from "../core/graph.js";
import { simulate } from "../core/sim.js";

const spec = parseSpec(readFileSync(join("examples", "pump.fixed.json"), "utf8")).spec;

test("codegen writes resource managers, clients and QNX config", () => {
  const out = mkdtempSync(join(tmpdir(), "loom-gen-"));
  try {
    const files = generate(spec, { out });
    for (const file of ["src/pump.c", "src/control.c", "config/slm.cfg", "config/mkifs.startup", "config/aps.conf"]) {
      assert.ok(files.includes(file), file);
      assert.ok(existsSync(join(out, file)), file);
    }
    const pump = readFileSync(join(out, "src/pump.c"), "utf8");
    assert.match(pump, /resmgr_attach/);
    assert.match(pump, /\/dev\/pump/);
    const slm = readFileSync(join(out, "config/slm.cfg"), "utf8");
    assert.match(slm, /<SLM:component name="pump">/);
    const startup = readFileSync(join(out, "config/mkifs.startup"), "utf8");
    assert.match(startup, /\/usr\/bin\/pump &/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("HTML twin contains the graph, findings and timeline", () => {
  const graph = analyzeGraph(spec);
  const sim = simulate(spec);
  const html = renderHtml({ spec, graph, sim });
  assert.match(html, /infusion-pump-fixed/);
  assert.match(html, /Call graph/);
  assert.match(html, /Runtime timeline/);
  assert.match(html, /<svg/);
});
