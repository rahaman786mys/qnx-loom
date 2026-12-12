import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseSpec } from "./spec.js";
import { analyzeGraph } from "./graph.js";
import { simulate } from "./sim.js";
import { generate } from "./codegen.js";
import { renderHtml } from "./report.js";

const VERSION = "0.1.0";
const USAGE = `QNX Loom ${VERSION}

Usage:
  loom check <spec.json>
  loom simulate <spec.json> [--json]
  loom gen <spec.json> --out <dir>
  loom report <spec.json> --html <file>

Options:
  --json          machine-readable output (check/simulate)
  --html <file>   write the self-contained twin
  --out <dir>     output directory for generated QNX artifacts
  --max-ticks N   cap the simulation (default: hyperperiod)
  --version       print the version
  --help          print this help

Exit codes: 0 no errors/warnings, 1 errors/warnings, 2 tool/spec error.
`;

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const options = {};
  const positional = [];
  for (let index = 0; index < rest.length; index += 1) {
    const item = rest[index];
    if (item === "--json") options.json = true;
    else if (item === "--help" || item === "-h") options.help = true;
    else if (item === "--version") options.version = true;
    else if (item.startsWith("--")) {
      const key = item.slice(2);
      const value = rest[index + 1];
      if (value === undefined || value.startsWith("--")) throw new Error(`missing value for ${item}`);
      options[key] = value;
      index += 1;
    } else positional.push(item);
  }
  return { command, options, positional };
}

function readSpec(path) {
  const text = readFileSync(path, "utf8");
  const parsed = parseSpec(text);
  return { path, text, ...parsed };
}

function printFindings(findings) {
  if (findings.length === 0) {
    console.log("No findings.");
    return;
  }
  for (const severity of ["error", "warning", "info"]) {
    const group = findings.filter((item) => item.severity === severity);
    if (!group.length) continue;
    console.log(`\n${severity.toUpperCase()}S (${group.length})`);
    for (const item of group) {
      console.log(`  ${item.id}  ${item.subject}`);
      console.log(`    ${item.message}`);
      if (item.evidence?.path) console.log(`    at ${item.evidence.path}`);
    }
  }
}

function mergeFindings(graph, sim) {
  const order = { error: 0, warning: 1, info: 2 };
  const all = [...(graph?.findings ?? []), ...(sim?.findings ?? [])];
  const seen = new Set();
  return all
    .filter((item) => {
      const key = `${item.id}|${item.subject}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => {
      const severity = order[a.severity] - order[b.severity];
      if (severity !== 0) return severity;
      if (a.id !== b.id) return a.id.localeCompare(b.id);
      return a.subject.localeCompare(b.subject);
    });
}

export async function run(argv) {
  let parsedArgs;
  try {
    parsedArgs = parseArgs(argv);
  } catch (error) {
    console.error(`loom: ${error.message}`);
    console.error(USAGE);
    return 2;
  }
  const { command, options, positional } = parsedArgs;

  if (options.help || !command) {
    process.stdout.write(USAGE);
    return 0;
  }
  if (options.version) {
    process.stdout.write(`QNX Loom ${VERSION}\n`);
    return 0;
  }
  if (!["check", "simulate", "gen", "report"].includes(command)) {
    console.error(`loom: unknown command ${command}`);
    return 2;
  }

  const specPath = positional[0];
  if (!specPath) {
    console.error("loom: a spec path is required");
    return 2;
  }

  let parsed;
  try {
    parsed = readSpec(specPath);
  } catch (error) {
    console.error(`loom: ${error.message}`);
    return 2;
  }
  if (!parsed.ok) {
    console.error("loom: invalid spec");
    for (const error of parsed.errors) console.error(`  - ${error}`);
    return 2;
  }

  const spec = parsed.spec;
  const graph = analyzeGraph(spec);
  const sim =
    command === "check"
      ? null
      : simulate(spec, { maxTicks: options["max-ticks"] ? Number(options["max-ticks"]) : undefined });
  const findings = mergeFindings(graph, sim);
  const failed = findings.some((item) => item.severity === "error" || item.severity === "warning");

  if (command === "check" || command === "simulate") {
    if (options.json) {
      process.stdout.write(
        `${JSON.stringify({ spec, graph, sim, findings, ok: !failed }, null, 2)}\n`,
      );
    } else {
      console.log(`QNX Loom ${VERSION} — ${spec.name}`);
      console.log(
        `period ${spec.hyperperiod_ms}ms · tick ${spec.tick_ms}ms · PI ${spec.priority_inheritance ? "on" : "off"}`,
      );
      printFindings(findings);
      if (sim) {
        console.log(
          `\n${sim.metrics.completed_jobs} jobs, ${sim.metrics.deadline_misses} deadline misses, ${sim.metrics.overruns} overruns, ${sim.metrics.ticks} ticks`,
        );
      }
      console.log(
        `\n${findings.filter((item) => item.severity === "error").length} errors, ${findings.filter((item) => item.severity === "warning").length} warnings, ${findings.filter((item) => item.severity === "info").length} info`,
      );
    }
    return failed ? 1 : 0;
  }

  if (command === "gen") {
    if (!options.out) {
      console.error("loom: --out is required");
      return 2;
    }
    try {
      const files = generate(spec, { out: options.out });
      printFindings(findings);
      console.log(`\nwrote ${files.length} files to ${options.out}:`);
      for (const file of files) console.log(`  ${file}`);
    } catch (error) {
      console.error(`loom: ${error.message}`);
      return 2;
    }
    return failed ? 1 : 0;
  }

  if (command === "report") {
    if (!options.html) {
      console.error("loom: --html is required");
      return 2;
    }
    try {
      mkdirSync(dirname(resolve(options.html)), { recursive: true });
      writeFileSync(options.html, renderHtml({ spec, graph, sim }), "utf8");
      printFindings(findings);
      console.log(`\nwrote ${options.html}`);
    } catch (error) {
      console.error(`loom: ${error.message}`);
      return 2;
    }
    return failed ? 1 : 0;
  }

  return 2;
}
