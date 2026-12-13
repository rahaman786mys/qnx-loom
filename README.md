# QNX Loom

Weave a QNX microkernel system that cannot deadlock — then generate the code and boot config.

QNX Loom is a design compiler for QNX 8.0 systems. You describe services, clients,
channels, priorities, periods, worst-case times and adaptive-partition budgets in one JSON
model. Loom simulates the synchronous IPC, proves or breaks the design, and emits QNX
resource-manager skeletons, client stubs, SLM config, `mkifs` startup lines and APS config.

## Why

The failures that hurt in medical, automotive and robotics systems are not syntax errors.
They are a call chain that deadlocks, a high-priority client stuck behind a low-priority
server, or a partition that quietly exceeds its budget. You usually find them on hardware,
after a flash.

Loom moves that discovery to the host, before the board.

## Quick start

Requires Node.js 20+ and no runtime dependencies.

```bash
node bin/loom check examples/pump.broken.json
# exit 1: call cycle, inversion risk, partition over budget

node bin/loom simulate examples/pump.broken.json
# the call chain deadlocks; both jobs miss

node bin/loom simulate examples/inversion.off.json
# priority inheritance off: critical finishes at 21ms, deadline 20ms

node bin/loom simulate examples/inversion.on.json
# same system with PI on: every deadline met
```

[Watch the 2:32 demo](https://youtu.be/vFeECbKm0n8).

Generate and visualise:

```bash
node bin/loom gen examples/pump.fixed.json --out out
node bin/loom report examples/pump.broken.json --html out/twin.html
```

`out/` contains:

```
src/<service>.c        QNX resource-manager skeleton
src/<client>.c         QNX client stub
config/slm.cfg         SLM components and dependencies
config/mkifs.startup   startup lines
config/aps.conf        sched_aps partition lines
loom.json              normalized model
```

## What it checks

Static:

- unresolved names, duplicate names, invalid priorities/periods, bad budgets
- `call-cycle`: a synchronous call chain that can wait on itself forever
- `priority-inversion`: PI off and a server below a caller's priority
- `partition-over-budget`: estimated utilization exceeds the APS budget
- `orphan-service`: no client reaches a service

Simulation:

- `deadlock`, `deadline-miss`, `overrun`, `timeout`
- per-tick timeline of the running thread

## QNX semantics encoded

- `MsgSend` blocks until the receiver does `MsgReceive` and `MsgReply`.
- A server receives in caller-priority order; one server thread per service.
- With priority inheritance, the receiver runs at the highest caller's effective priority;
  without it, the receiver keeps its base priority and can be preempted.
- A service may synchronously call another service; the wait chain is modelled.
- In APS, a message receiver runs in the sender's partition while handling the message;
  partition utilization is checked against its budget.

See [`docs/qnx-mapping.md`](docs/qnx-mapping.md) for the mapping and assumptions.

## What this is not

- It is a **model**. It does not execute QNX binaries, QEMU or hardware, and passing the
  simulation does not prove a system is correct.
- Generated C is a **skeleton**: it uses QNX 8.0 APIs (`dispatch_create`,
  `resmgr_attach`, `MsgSend`, SLM, `sched_aps`) but handler bodies are stubs. Compile it
  with `qcc` in your QNX SDP environment.
- No QNX SDP is required to run Loom or its tests.

## Tests

```bash
npm test
```

`node:test`, no runtime dependencies. CI runs on Node 20, 22 and 24.

## Status

Hackathon prototype. Apache-2.0. QNX is a trademark of BlackBerry Limited; this project
is not affiliated with or endorsed by BlackBerry.
