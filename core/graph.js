// Static analysis over a qnx-loom model: call graph, cycles, inversion,
// partition utilisation and reachability.

const SEVERITY = { error: 0, warning: 1, info: 2 };

function finding(id, severity, subject, message, path) {
  return { id, severity, subject, message, evidence: { file: "spec", path } };
}

function edgesOf(spec) {
  const edges = new Map();
  for (const client of spec.clients) edges.set(client.name, client.calls.slice());
  for (const service of spec.services) edges.set(service.name, service.calls.slice());
  return edges;
}

export function analyzeGraph(spec) {
  const findings = [];
  const edges = edgesOf(spec);
  const nodes = [...edges.keys()];

  // Cycles in the call graph: a synchronous call chain that waits on itself.
  const state = new Map();
  const stack = [];
  const seenCycles = new Set();
  const cycles = [];

  const visit = (name) => {
    const color = state.get(name) ?? 0;
    if (color === 1) {
      const start = stack.indexOf(name);
      if (start !== -1) {
        const cycle = [...stack.slice(start), name];
        const key = [...new Set(cycle)].sort().join("|");
        if (!seenCycles.has(key)) {
          seenCycles.add(key);
          cycles.push(cycle);
        }
      }
      return;
    }
    if (color === 2) return;
    state.set(name, 1);
    stack.push(name);
    for (const target of edges.get(name) ?? []) visit(target);
    stack.pop();
    state.set(name, 2);
  };
  for (const node of nodes) visit(node);

  for (const cycle of cycles) {
    findings.push(
      finding(
        "call-cycle",
        "error",
        cycle.join(" -> "),
        "synchronous call cycle: these threads can wait on each other forever",
        cycle.join(" -> "),
      ),
    );
  }

  // Priority inversion risk: with PI off, a server below a caller's priority can be
  // preempted by unrelated medium-priority work while the caller waits.
  if (!spec.priority_inheritance) {
    const callers = new Map();
    for (const [caller, targets] of edges) {
      for (const target of targets) {
        if (!callers.has(target)) callers.set(target, []);
        callers.get(target).push(caller);
      }
    }
    for (const service of spec.services) {
      const priorities = (callers.get(service.name) ?? [])
        .map((name) => {
          const client = spec.clients.find((item) => item.name === name);
          if (client) return client.priority;
          const server = spec.services.find((item) => item.name === name);
          return server ? server.priority : 0;
        })
        .filter((priority) => Number.isFinite(priority));
      const highest = priorities.length ? Math.max(...priorities) : 0;
      if (highest > service.priority) {
        findings.push(
          finding(
            "priority-inversion",
            "warning",
            service.name,
            `priority inheritance is off; ${service.name} runs at ${service.priority} while a caller runs at ${highest}`,
            `services.${service.name}.priority`,
          ),
        );
      }
    }
  }

  // Reachability from clients.
  const reached = new Set();
  const queue = spec.clients.map((client) => client.name);
  while (queue.length) {
    const name = queue.shift();
    if (reached.has(name)) continue;
    reached.add(name);
    for (const target of edges.get(name) ?? []) if (!reached.has(target)) queue.push(target);
  }
  for (const service of spec.services) {
    if (!reached.has(service.name)) {
      findings.push(
        finding(
          "orphan-service",
          "warning",
          service.name,
          "no client reaches this service in the model",
          `services.${service.name}`,
        ),
      );
    }
  }

  // Per-request service cost, with a cycle guard.
  const costMemo = new Map();
  const cost = (name, guard = new Set()) => {
    if (costMemo.has(name)) return costMemo.get(name);
    if (guard.has(name)) return 0;
    const service = spec.services.find((item) => item.name === name);
    if (!service) return 0;
    const next = new Set(guard).add(name);
    const total = service.wcet_ms + service.calls.reduce((sum, call) => sum + cost(call, next), 0);
    costMemo.set(name, total);
    return total;
  };

  const serviceLoad = new Map(spec.services.map((service) => [service.name, 0]));
  const partitionUse = new Map(spec.partitions.map((partition) => [partition.name, 0]));
  let totalUtilization = 0;

  for (const client of spec.clients) {
    const perJob =
      client.wcet_ms +
      client.calls.reduce((sum, call) => {
        const value = cost(call);
        serviceLoad.set(call, (serviceLoad.get(call) ?? 0) + value / client.period_ms);
        return sum + value;
      }, 0);
    const utilization = perJob / client.period_ms;
    totalUtilization += utilization;
    if (client.partition) {
      partitionUse.set(client.partition, (partitionUse.get(client.partition) ?? 0) + utilization);
    }
  }

  for (const partition of spec.partitions) {
    const used = partitionUse.get(partition.name) ?? 0;
    if (used > partition.budget_percent / 100 + 1e-9) {
      findings.push(
        finding(
          "partition-over-budget",
          "error",
          partition.name,
          `estimated utilization ${(used * 100).toFixed(1)}% exceeds the ${partition.budget_percent}% budget`,
          `partitions.${partition.name}.budget_percent`,
        ),
      );
    }
  }

  findings.sort((a, b) => {
    const severity = SEVERITY[a.severity] - SEVERITY[b.severity];
    if (severity !== 0) return severity;
    if (a.id !== b.id) return a.id.localeCompare(b.id);
    return a.subject.localeCompare(b.subject);
  });

  return {
    findings,
    metrics: {
      cycles: cycles.length,
      total_utilization: totalUtilization,
      partition_use: Object.fromEntries(partitionUse),
      service_load: Object.fromEntries(serviceLoad),
    },
  };
}
