# Architecture

```
bin/loom
core/spec.js       JSON model, validation, hyperperiod
core/graph.js      call graph, cycles, inversion risk, APS utilisation
core/sim.js        discrete-event IPC/scheduler, timeline
core/codegen.js    QNX C + SLM/mkifs/APS templates
core/report.js     self-contained HTML twin
core/main.js       CLI
```

## Pipeline

1. **Validate** the model. Names, references, priorities, periods, budgets and the
   hyperperiod are checked before anything runs.
2. **Static graph**: cycles in the synchronous call graph, priority-inversion risk when
   PI is off, reachability, per-partition utilization.
3. **Simulate**: 1 ms ticks. Periodic clients release, run local work, then call services
   in order. Each service has one server thread and a priority-ordered request queue. A
   reply resumes the caller. With PI on, the receiver inherits the highest effective
   priority in the chain; with PI off, it keeps its base priority.
4. **Report**: the same findings feed the terminal and the HTML twin. The graph and
   timeline are rendered from the model and the simulation trace.
5. **Generate**: one resource-manager skeleton per service, one client stub per client,
   plus SLM, `mkifs` startup and APS lines.

## Simulation assumptions

- Tick resolution, no intra-tick preemption beyond the selected highest-priority thread.
- One server thread per service; requests are served one at a time.
- A service's `wcet_ms` is its local work **before** nested calls.
- A client's `wcet_ms` is its local work per job, before its calls.
- Message payloads and copy costs are not modelled.
- Timeouts are reported, not aborted.

## Why no external scheduler library

The point is a transparent, inspectable model that maps directly to QNX semantics. Every
assumption is in `docs/qnx-mapping.md`; the simulator is small enough to audit.
