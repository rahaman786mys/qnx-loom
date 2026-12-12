// Discrete-event simulation of QNX synchronous IPC.
//
// A tick is tick_ms. Every client is a periodic thread that does local work,
// then calls services in order and blocks for each reply. Every service has one
// server thread, one channel and a priority-ordered request queue. With priority
// inheritance on, a receiver runs at the highest effective priority of its
// callers; with it off, the receiver keeps its base priority.

function finding(id, severity, subject, message, path) {
  return { id, severity, subject, message, evidence: { file: "spec", path } };
}

function byPriority(a, b) {
  const priorityA = a.kind === "client" ? a.priority : a.effective;
  const priorityB = b.kind === "client" ? b.priority : b.effective;
  if (priorityB !== priorityA) return priorityB - priorityA;
  const baseA = a.kind === "client" ? a.priority : a.base;
  const baseB = b.kind === "client" ? b.priority : b.base;
  if (baseB !== baseA) return baseB - baseA;
  return a.name.localeCompare(b.name);
}

export function simulate(spec, options = {}) {
  const maxTicks = Math.min(spec.hyperperiod_ms, options.maxTicks ?? 10000);
  const findings = [];
  const seen = new Set();
  const add = (item) => {
    const key = `${item.id}|${item.subject}`;
    if (seen.has(key)) return;
    seen.add(key);
    findings.push(item);
  };

  const clients = spec.clients.map((client) => ({
    ...client,
    kind: "client",
    state: "idle",
    remaining: 0,
    callIndex: 0,
    blockedOn: null,
    effective: client.priority,
    job: null,
    completed: 0,
    missed: 0,
    overruns: 0,
  }));

  const services = spec.services.map((service) => ({
    ...service,
    kind: "service",
    base: service.priority,
    effective: service.priority,
    state: "idle",
    remaining: 0,
    callIndex: 0,
    blockedOn: null,
    current: null,
    queue: [],
    completed: 0,
  }));

  const clientByName = new Map(clients.map((client) => [client.name, client]));
  const serviceByName = new Map(services.map((service) => [service.name, service]));
  const timeline = [];
  let deadlock = null;

  const refreshPriorities = () => {
    for (const service of services) service.effective = service.base;
    if (!spec.priority_inheritance) return;
    for (let pass = 0; pass < services.length + 1; pass += 1) {
      let changed = false;
      for (const service of services) {
        const caller = service.current?.caller ?? null;
        if (!caller) continue;
        const inherited = caller.kind === "client" ? caller.priority : caller.effective;
        if (inherited > service.effective) {
          service.effective = inherited;
          changed = true;
        }
      }
      if (!changed) break;
    }
  };

  const promote = () => {
    for (const service of services) {
      if (service.current || service.queue.length === 0) continue;
      service.queue.sort((a, b) => {
        const pa = a.caller.kind === "client" ? a.caller.priority : a.caller.effective;
        const pb = b.caller.kind === "client" ? b.caller.priority : b.caller.effective;
        if (pb !== pa) return pb - pa;
        return a.start - b.start;
      });
      service.current = service.queue.shift();
      service.current.started = true;
      service.state = "ready";
      service.remaining = service.wcet_ms;
      service.callIndex = 0;
    }
  };

  const send = (caller, service, t) => {
    caller.state = "blocked";
    caller.blockedOn = service.name;
    const request = { caller, service, start: t };
    service.queue.push(request);
    if (service.state === "idle" && !service.current) {
      service.current = service.queue.shift();
      service.state = "ready";
      service.remaining = service.wcet_ms;
      service.callIndex = 0;
    }
  };

  const completeClient = (client, t) => {
    client.completed += 1;
    client.state = "idle";
    client.remaining = 0;
    if (client.job && t > client.job.deadline) {
      client.missed += 1;
      add(
        finding(
          "deadline-miss",
          "error",
          client.name,
          `job released at ${client.job.release}ms finished at ${t}ms, deadline ${client.job.deadline}ms`,
          `clients.${client.name}.period_ms`,
        ),
      );
    }
    client.job = null;
    client.callIndex = 0;
    client.blockedOn = null;
  };

  const finishServiceRequest = (service, t) => {
    const request = service.current;
    if (!request) return;
    const caller = request.caller;
    service.completed += 1;
    service.current = null;
    service.state = "idle";
    service.blockedOn = null;
    service.callIndex = 0;
    service.remaining = 0;

    if (caller.kind === "client") {
      caller.state = "ready";
      caller.blockedOn = null;
      caller.callIndex += 1;
      if (caller.callIndex < caller.calls.length) {
        send(caller, serviceByName.get(caller.calls[caller.callIndex]), t);
      } else {
        completeClient(caller, t);
      }
    } else {
      caller.state = "ready";
      caller.blockedOn = null;
      caller.callIndex += 1;
      if (caller.callIndex < caller.calls.length) {
        send(caller, serviceByName.get(caller.calls[caller.callIndex]), t);
      } else {
        finishServiceRequest(caller, t);
      }
    }
  };

  const startClient = (client, t) => {
    if (client.state !== "idle") {
      client.overruns += 1;
      add(
        finding(
          "overrun",
          "error",
          client.name,
          `a new job released at ${t}ms while the previous job was still running`,
          `clients.${client.name}.period_ms`,
        ),
      );
      return;
    }
    client.job = { release: t, deadline: t + client.period_ms };
    client.state = "ready";
    client.remaining = client.wcet_ms;
    client.callIndex = 0;
    client.blockedOn = null;
  };

  const advanceAfterLocal = (thread, t) => {
    if (thread.kind === "client") {
      if (thread.calls.length > 0) {
        thread.callIndex = 0;
        send(thread, serviceByName.get(thread.calls[0]), t);
      } else {
        completeClient(thread, t);
      }
    } else {
      if (thread.calls.length > 0) {
        thread.callIndex = 0;
        send(thread, serviceByName.get(thread.calls[0]), t);
      } else {
        finishServiceRequest(thread, t);
      }
    }
  };

  const findDeadlockCycle = () => {
    const waitFor = new Map();
    for (const client of clients) {
      if (client.state === "blocked" && client.blockedOn) waitFor.set(client.name, client.blockedOn);
    }
    for (const service of services) {
      if (service.state === "blocked" && service.blockedOn) waitFor.set(service.name, service.blockedOn);
    }
    for (const start of waitFor.keys()) {
      const path = [];
      const seen = new Set();
      let current = start;
      while (current && !seen.has(current)) {
        seen.add(current);
        path.push(current);
        current = waitFor.get(current);
      }
      if (current === start) return path;
    }
    return [...waitFor.keys()];
  };

  for (let t = 0; t < maxTicks; t += 1) {
    for (const client of clients) {
      if (t % client.period_ms === 0) startClient(client, t);
    }

    promote();
    refreshPriorities();

    const runnable = [...clients, ...services].filter(
      (thread) => thread.state === "ready" || thread.state === "running",
    );
    runnable.sort(byPriority);

    if (runnable.length === 0) {
      const blocked = [...clients, ...services].filter((thread) => thread.state === "blocked");
      if (blocked.length > 0) {
        const cycle = findDeadlockCycle();
        deadlock = cycle;
        add(
          finding(
            "deadlock",
            "error",
            cycle.join(" -> "),
            "every thread is blocked: the synchronous call chain waits on itself",
            cycle.join(" -> "),
          ),
        );
        timeline.push({ t, running: "deadlock", ready: [], blocked: blocked.map((thread) => thread.name) });
        break;
      }
      timeline.push({ t, running: "idle", ready: [], blocked: [] });
      continue;
    }

    const thread = runnable[0];
    thread.state = "running";
    thread.remaining -= 1;

    if (thread.remaining <= 0) {
      if (thread.state !== "blocked") {
        thread.state = "ready";
        advanceAfterLocal(thread, t + 1);
      }
    }

    timeline.push({
      t,
      running: thread.name,
      ready: runnable.slice(1).map((item) => item.name),
      blocked: [...clients, ...services]
        .filter((item) => item.state === "blocked")
        .map((item) => item.name),
    });

    if (spec.timeout_ms !== null && spec.timeout_ms !== undefined) {
      for (const threadItem of [...clients, ...services]) {
        if (threadItem.state !== "blocked" || !threadItem.blockedOn) continue;
        const request = serviceByName.get(threadItem.blockedOn)?.current;
        if (request && request.caller === threadItem && t + 1 - request.start > spec.timeout_ms) {
          add(
            finding(
              "timeout",
              "error",
              threadItem.name,
              `blocked on ${threadItem.blockedOn} for more than ${spec.timeout_ms}ms`,
              threadItem.kind === "client"
                ? `clients.${threadItem.name}.calls`
                : `services.${threadItem.name}.calls`,
            ),
          );
        }
      }
    }
  }

  for (const client of clients) {
    if (client.state !== "idle") {
      client.missed += 1;
      add(
        finding(
          "deadline-miss",
          "error",
          client.name,
          "job did not complete within the simulated hyperperiod",
          `clients.${client.name}.period_ms`,
        ),
      );
    }
  }

  const order = { error: 0, warning: 1, info: 2 };
  findings.sort((a, b) => {
    const severity = order[a.severity] - order[b.severity];
    if (severity !== 0) return severity;
    if (a.id !== b.id) return a.id.localeCompare(b.id);
    return a.subject.localeCompare(b.subject);
  });

  return {
    findings,
    timeline,
    deadlock,
    metrics: {
      ticks: timeline.length,
      completed_jobs: clients.reduce((sum, client) => sum + client.completed, 0),
      deadline_misses: clients.reduce((sum, client) => sum + client.missed, 0),
      overruns: clients.reduce((sum, client) => sum + client.overruns, 0),
      service_requests: services.reduce((sum, service) => sum + service.completed, 0),
    },
  };
}
