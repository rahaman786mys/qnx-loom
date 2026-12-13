# Devpost submission draft — QNX Loom

## Name

QNX Loom

## Tagline

Weave a QNX microkernel system that cannot deadlock — then generate the code.

## Category

Developer Tooling & Host Tools

## Inspiration

QNX systems fail in ways that a compiler cannot see: a synchronous call chain that
deadlocks, a high-priority client stuck behind a low-priority server, or a partition
that exceeds its budget under load. You find them on hardware, after a flash. We
wanted to find them on the host, from the design model.

## What it does

- One JSON model: services, channels, clients, priorities, periods, WCET, calls,
  partitions, priority inheritance.
- **Static analysis:** call cycles, priority-inversion risk, APS utilization,
  unreachable services.
- **Discrete-event simulation:** 1 ms ticks, `MsgSend`/`MsgReceive`/`MsgReply`,
  server queues, PI on/off, nested calls, deadlines, overruns, deadlock, timeline.
- **HTML twin:** call graph, findings and per-tick runtime timeline in one
  self-contained file.
- **Code generation:** QNX resource-manager C skeletons, client stubs, `slm.cfg`,
  `mkifs.startup` and `sched_aps` lines.
- Exit codes for CI; zero runtime dependencies.

## The demo

- `inversion.off.json`: critical job finishes at **21 ms** against a **20 ms**
  deadline; the server (p5) was preempted by background work (p10).
- `inversion.on.json`: same model, PI on; the server inherits p30; every deadline
  is met.
- `pump.broken.json`: `pump -> sensor -> pump` deadlocks; the simulator reports it.
- `pump.fixed.json`: clean; `gen` writes the QNX artifacts.

## How QNX 8.0 is used

- The model encodes QNX synchronous IPC, message-driven priority inheritance and
  adaptive partitioning, documented in `docs/qnx-mapping.md`.
- `core/sim.js` implements the send/receive/reply states, server queues and PI.
- `core/codegen.js` emits C using `dispatch_create`, `resmgr_attach`,
  `dispatch_block`, `resmgr_io_funcs_t`, `name_open` and `MsgSend`, plus SLM XML,
  `mkifs` `[+script]` lines and `sched_aps`.
- No QNX SDP is needed to run Loom or its tests. Generated C is a skeleton to
  compile with `qcc` in your SDP environment.

## Built with

- Node.js 20+, ESM, no runtime dependencies.
- `node:test`; CI on Node 20, 22 and 24.
- Apache-2.0.

## Challenges

- Encoding QNX's synchronous IPC and priority inheritance without overfitting.
- Keeping the simulator deterministic and fast enough for CI.
- Generating useful QNX C/config without pretending to compile a device protocol.

## Accomplishments

- One model, one simulation, one generated system.
- A reproducible demonstration where one flag changes a missed deadline into a
  pass.
- 17 host-only tests; CI green on three Node versions.

## What's next

- A real QNX SDP image compiled from the generated artifacts.
- Baseline diff between two models.
- Multithreaded resource managers and pulses/signals.

## Links

- Repo: https://github.com/rahaman786mys/qnx-loom
- Video: https://youtu.be/vFeECbKm0n8 (2:32, public)
- Codelab: `docs/codelab.md`

## Notes

- The checked-in models are illustrative; they are not a QNX boot image.
- QNX is a trademark of BlackBerry Limited. This project is not affiliated with or
  endorsed by BlackBerry.
