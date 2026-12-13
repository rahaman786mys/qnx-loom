# Codelab — prove a QNX design before you flash

A 10-step, host-only exercise. No QNX target, QNX SDP or QEMU is required.

## 1. Prerequisites

- Node.js 20+ on Linux, macOS or Windows.
- A clone of this repository.

```bash
git clone https://github.com/rahaman786mys/qnx-loom
cd qnx-loom
node --version   # 20+
npm test
```

## 2. Find the deadlock

```bash
node bin/loom check examples/pump.broken.json
```

Exit `1`. The report shows `call-cycle pump -> sensor -> pump`, three
`priority-inversion` warnings, and `partition-over-budget` for `control`.

## 3. Watch the deadlock happen

```bash
node bin/loom simulate examples/pump.broken.json
```

The synchronous call chain closes: `pump` waits on `sensor`, `sensor` waits on
`pump`. Both client jobs miss; the simulator stops with `deadlock`.

## 4. See priority inversion

```bash
node bin/loom simulate examples/inversion.off.json
```

`critical` (p30) releases at 0 ms and calls `slow` (p5). `background` (p10)
preempts the server; the job finishes at **21 ms** against a **20 ms** deadline.

```bash
node bin/loom simulate examples/inversion.on.json
```

Same model, `priority_inheritance: true`. The server inherits p30; every deadline
is met. One flag, opposite outcome.

## 5. Read the model

Open `examples/inversion.on.json`. Change one field:

```json
"priority_inheritance": true
```

Run the two commands again. Explain why the Gantt changed.

## 6. Fix the pump

Copy `examples/pump.fixed.json` and compare it with the broken one:

- the `sensor -> pump` back-edge is gone;
- PI is on;
- the server priorities are above their callers;
- the control partition has enough budget.

```bash
node bin/loom check examples/pump.fixed.json
```

Exit `0`: no errors or warnings.

## 7. Generate the QNX artifacts

```bash
node bin/loom gen examples/pump.fixed.json --out out
```

Look at:

- `out/src/pump.c` — `dispatch_create`, `resmgr_attach`, dispatch loop;
- `out/src/control.c` — `name_open`, `MsgSend`;
- `out/config/slm.cfg` — SLM components/dependencies;
- `out/config/mkifs.startup` — startup lines;
- `out/config/aps.conf` — `sched_aps` budgets.

The handler bodies are stubs. Build the generated code with `qcc` in your QNX SDP
environment; the structure is the point.

## 8. Open the twin

```bash
node bin/loom report examples/pump.broken.json --html out/twin.html
```

Open `out/twin.html`. The call graph marks the cycle in red; findings and the
per-tick timeline are in the same file. No server, no JavaScript dependency.

## 9. Gate a change

A minimal CI step is the exit code:

```bash
node bin/loom simulate "$MODEL" --json loom.json
status=$?
# 0 = no errors/warnings, 1 = errors/warnings, 2 = tool/spec error
exit $status
```

Keep `loom.json` as the artifact so a reviewer sees the exact findings.

## 10. What next

- Add your own model: services, channels, priorities, periods, WCET, calls, partitions.
- Compare two models (`inversion.off` vs `inversion.on`) and explain the result.
- Read `docs/qnx-mapping.md` for the QNX semantics and limits.
- Remember: Loom is a model. It does not prove a boot; it proves the modelled
  deadlines, cycles and budgets.
