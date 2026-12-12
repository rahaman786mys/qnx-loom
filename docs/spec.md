# qnx-loom/0 specification

All fields are required unless marked optional.

```json
{
  "schema": "qnx-loom/0",
  "name": "infusion-pump",
  "tick_ms": 1,
  "hyperperiod_ms": 100,
  "priority_inheritance": true,
  "timeout_ms": 20,
  "partitions": [
    { "name": "control", "budget_percent": 50 },
    { "name": "io", "budget_percent": 30 }
  ],
  "services": [
    {
      "name": "sensor",
      "channel": "/dev/sensor",
      "priority": 12,
      "partition": "io",
      "wcet_ms": 2,
      "calls": []
    }
  ],
  "clients": [
    {
      "name": "control",
      "priority": 30,
      "partition": "control",
      "period_ms": 10,
      "wcet_ms": 1,
      "calls": ["sensor"]
    }
  ]
}
```

## Meaning

- `tick_ms`: simulator resolution. Default 1.
- `hyperperiod_ms`: optional; default is the LCM of client periods, capped at 10000.
- `priority_inheritance`: global; true = receiver inherits the sender's effective priority.
- `timeout_ms`: optional; a synchronous call blocked longer than this is a timeout finding.
- `partitions`: optional; `budget_percent` sums to at most 100.
- `services`: single-threaded QNX servers. `channel` is the namespace path.
  `priority` is the base priority (0-255). `wcet_ms` is the work per request **before**
  nested calls. `calls` are service names called synchronously while handling a request.
- `clients`: periodic tasks. `wcet_ms` is local work per job, before calls. `calls` are
  service names called in order. A job must complete by `release + period_ms`.

## Checks

Static:

- `schema`, unique names, call targets exist, periods > 0, priorities 0-255, budgets <= 100
- `call-cycle`: a cycle in the client/service call graph (potential deadlock)
- `priority-inversion`: PI off and a service base priority is below a caller priority
- `partition-over-budget`: estimated utilization > budget
- `orphan-service`: no client reaches a service

Simulation:

- `deadlock`: all threads blocked with no runnable thread
- `deadline-miss`: a client job finishes after its deadline
- `overrun`: a new job releases while the previous one is unfinished
- `timeout`: a call blocked longer than `timeout_ms`
- `priority-inversion-event`: PI off, a high-priority caller blocked while a lower-priority
  task runs

## Exit codes

- `0`: no errors or warnings (info allowed)
- `1`: errors or warnings
- `2`: spec/tool error

## Codegen

```
out/
  src/<service>.c        resource-manager skeleton
  src/<client>.c         client stub
  config/slm.cfg         SLM components/dependencies
  config/mkifs.startup   startup lines
  config/aps.conf        sched_aps lines
  loom.json              normalized model + findings
```
