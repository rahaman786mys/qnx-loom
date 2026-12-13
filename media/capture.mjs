import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { join } from "node:path";

const out = join(process.cwd(), "media", "captures");
mkdirSync(out, { recursive: true });
const genOut = join(process.cwd(), "out");
rmSync(genOut, { recursive: true, force: true });

function run(args) {
  const result = spawnSync(process.execPath, [join(process.cwd(), "bin", "loom"), ...args], {
    encoding: "utf8",
  });
  return { code: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

function save(name, text) {
  writeFileSync(join(out, name), text, "utf8");
}

for (const [name, file] of [
  ["inversion-off", "examples/inversion.off.json"],
  ["inversion-on", "examples/inversion.on.json"],
  ["pump-broken", "examples/pump.broken.json"],
]) {
  const text = run(["simulate", file]);
  save(`${name}.txt`, text.stdout + text.stderr);
  const json = run(["simulate", file, "--json"]);
  save(`${name}.json`, json.stdout);
}

const fixed = run(["check", "examples/pump.fixed.json"]);
save("pump-fixed.txt", fixed.stdout + fixed.stderr);

const gen = run(["gen", "examples/pump.fixed.json", "--out", "out"]);
save("gen.txt", gen.stdout + gen.stderr);
copyFileSync(join(genOut, "src", "pump.c"), join(out, "pump.c.txt"));

console.log("captured", out);
