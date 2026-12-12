import test from "node:test";
import assert from "node:assert/strict";
import { parseSpec } from "../core/spec.js";

const VALID = {
  schema: "qnx-loom/0",
  name: "demo",
  tick_ms: 1,
  priority_inheritance: true,
  partitions: [{ name: "control", budget_percent: 50 }],
  services: [
    { name: "sensor", channel: "/dev/sensor", priority: 10, partition: "control", wcet_ms: 1, calls: [] },
  ],
  clients: [
    { name: "control", priority: 20, partition: "control", period_ms: 10, wcet_ms: 1, calls: ["sensor"] },
  ],
};

test("accepts a valid spec and computes the hyperperiod", () => {
  const parsed = parseSpec(JSON.stringify(VALID));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.spec.hyperperiod_ms, 10);
  assert.equal(parsed.spec.priority_inheritance, true);
});

test("rejects a missing schema and unknown call", () => {
  const missing = parseSpec(JSON.stringify({ ...VALID, schema: undefined }));
  assert.equal(missing.ok, false);
  const unknown = parseSpec(
    JSON.stringify({
      ...VALID,
      clients: [{ ...VALID.clients[0], calls: ["nope"] }],
    }),
  );
  assert.equal(unknown.ok, false);
  assert.ok(unknown.errors.some((error) => error.includes("nope")));
});

test("rejects a partition budget over 100%", () => {
  const parsed = parseSpec(
    JSON.stringify({
      ...VALID,
      partitions: [
        { name: "a", budget_percent: 60 },
        { name: "b", budget_percent: 60 },
      ],
    }),
  );
  assert.equal(parsed.ok, false);
  assert.ok(parsed.errors.some((error) => error.includes("more than 100")));
});
