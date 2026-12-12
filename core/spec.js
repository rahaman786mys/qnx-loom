// Parse and validate a qnx-loom/0 JSON model.

const NAME = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}

function lcm(a, b) {
  return (a / gcd(a, b)) * b;
}

export function parseSpec(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { ok: false, errors: [`invalid JSON: ${error.message}`] };
  }
  return validateSpec(data);
}

export function validateSpec(data) {
  const errors = [];
  const warnings = [];
  const fail = (message) => errors.push(message);

  if (!isObject(data)) return { ok: false, errors: ["spec must be a JSON object"] };
  if (data.schema !== "qnx-loom/0") fail('schema must be "qnx-loom/0"');
  if (typeof data.name !== "string" || !NAME.test(data.name)) fail("name must be a simple identifier");

  const tick = data.tick_ms ?? 1;
  if (!isNumber(tick) || tick <= 0) fail("tick_ms must be a positive number");

  const priorityInheritance = data.priority_inheritance !== false;
  const timeout = data.timeout_ms ?? null;
  if (timeout !== null && (!isNumber(timeout) || timeout <= 0)) fail("timeout_ms must be positive");

  const partitions = data.partitions ?? [];
  if (!Array.isArray(partitions)) fail("partitions must be an array");
  const partitionNames = new Set();
  let budgetSum = 0;
  for (const [index, partition] of partitions.entries()) {
    if (!isObject(partition)) {
      fail(`partitions[${index}] must be an object`);
      continue;
    }
    if (typeof partition.name !== "string" || !NAME.test(partition.name)) {
      fail(`partitions[${index}].name is invalid`);
      continue;
    }
    if (partitionNames.has(partition.name)) fail(`duplicate partition ${partition.name}`);
    partitionNames.add(partition.name);
    if (!isNumber(partition.budget_percent) || partition.budget_percent < 0 || partition.budget_percent > 100) {
      fail(`partition ${partition.name} budget_percent must be 0..100`);
    } else {
      budgetSum += partition.budget_percent;
    }
  }
  if (budgetSum > 100) fail(`partition budgets sum to ${budgetSum}%, more than 100%`);

  const services = data.services ?? [];
  if (!Array.isArray(services) || services.length === 0) fail("services must be a non-empty array");
  const clients = data.clients ?? [];
  if (!Array.isArray(clients) || clients.length === 0) fail("clients must be a non-empty array");

  const names = new Set();
  const serviceNames = new Set();
  const normalizedServices = [];
  for (const [index, service] of services.entries()) {
    if (!isObject(service)) {
      fail(`services[${index}] must be an object`);
      continue;
    }
    if (typeof service.name !== "string" || !NAME.test(service.name)) {
      fail(`services[${index}].name is invalid`);
      continue;
    }
    if (names.has(service.name)) fail(`duplicate name ${service.name}`);
    names.add(service.name);
    serviceNames.add(service.name);
    if (typeof service.channel !== "string" || !service.channel.startsWith("/")) {
      fail(`service ${service.name}: channel must start with /`);
    }
    if (!Number.isInteger(service.priority) || service.priority < 0 || service.priority > 255) {
      fail(`service ${service.name}: priority must be an integer 0..255`);
    }
    if (!isNumber(service.wcet_ms) || service.wcet_ms < 0) {
      fail(`service ${service.name}: wcet_ms must be >= 0`);
    }
    if (service.partition !== undefined && !partitionNames.has(service.partition)) {
      fail(`service ${service.name}: unknown partition ${service.partition}`);
    }
    const calls = service.calls ?? [];
    if (!Array.isArray(calls) || calls.some((call) => typeof call !== "string")) {
      fail(`service ${service.name}: calls must be an array of service names`);
    }
    normalizedServices.push({
      name: service.name,
      channel: service.channel,
      priority: service.priority,
      partition: service.partition ?? null,
      wcet_ms: service.wcet_ms,
      calls: calls.slice(),
    });
  }

  const normalizedClients = [];
  for (const [index, client] of clients.entries()) {
    if (!isObject(client)) {
      fail(`clients[${index}] must be an object`);
      continue;
    }
    if (typeof client.name !== "string" || !NAME.test(client.name)) {
      fail(`clients[${index}].name is invalid`);
      continue;
    }
    if (names.has(client.name)) fail(`duplicate name ${client.name}`);
    names.add(client.name);
    if (!Number.isInteger(client.priority) || client.priority < 0 || client.priority > 255) {
      fail(`client ${client.name}: priority must be an integer 0..255`);
    }
    if (!isNumber(client.period_ms) || client.period_ms <= 0) {
      fail(`client ${client.name}: period_ms must be > 0`);
    }
    if (!isNumber(client.wcet_ms) || client.wcet_ms < 0) {
      fail(`client ${client.name}: wcet_ms must be >= 0`);
    }
    if (client.partition !== undefined && !partitionNames.has(client.partition)) {
      fail(`client ${client.name}: unknown partition ${client.partition}`);
    }
    const calls = client.calls ?? [];
    if (!Array.isArray(calls) || calls.some((call) => typeof call !== "string")) {
      fail(`client ${client.name}: calls must be an array of service names`);
    }
    normalizedClients.push({
      name: client.name,
      priority: client.priority,
      partition: client.partition ?? null,
      period_ms: client.period_ms,
      wcet_ms: client.wcet_ms,
      calls: calls.slice(),
    });
  }

  for (const service of normalizedServices) {
    for (const call of service.calls) {
      if (!serviceNames.has(call)) fail(`service ${service.name} calls unknown service ${call}`);
    }
  }
  for (const client of normalizedClients) {
    for (const call of client.calls) {
      if (!serviceNames.has(call)) fail(`client ${client.name} calls unknown service ${call}`);
    }
  }

  let hyperperiod = data.hyperperiod_ms ?? null;
  if (hyperperiod === null && normalizedClients.length > 0) {
    hyperperiod = normalizedClients.reduce((acc, client) => lcm(acc, client.period_ms), 1);
  }
  if (!isNumber(hyperperiod) || hyperperiod <= 0) fail("hyperperiod_ms must be positive");
  if (hyperperiod !== null && hyperperiod > 10000) {
    warnings.push(`hyperperiod ${hyperperiod}ms is capped at 10000ms in the simulator`);
  }

  if (errors.length > 0) return { ok: false, errors, warnings };

  return {
    ok: true,
    warnings,
    spec: {
      schema: "qnx-loom/0",
      name: data.name,
      tick_ms: tick,
      hyperperiod_ms: Math.min(hyperperiod, 10000),
      priority_inheritance: priorityInheritance,
      timeout_ms: timeout,
      partitions: partitions.map((partition) => ({
        name: partition.name,
        budget_percent: partition.budget_percent,
      })),
      services: normalizedServices,
      clients: normalizedClients,
    },
  };
}
