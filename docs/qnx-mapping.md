# QNX mapping

Loom models the parts of QNX 8.0 that decide whether a microkernel system can meet its
deadlines.

## Synchronous IPC

QNX `MsgSend` blocks the sender until the receiver calls `MsgReceive` and `MsgReply`.
A receiver that has not yet received leaves the sender SEND-blocked; once received, the
sender is REPLY-blocked. Loom models the same states.

A service has one channel and one server thread in the model. Requests are queued and
served in caller-priority order, matching the QNX documentation for message delivery.

## Priority inheritance

QNX servers inherit the priority of the sender while handling a message, unless the
channel was created with `_NTO_CHF_FIXED_PRIORITY`. Loom has one global switch:

- `priority_inheritance: true` — the receiver's effective priority is the highest
  effective priority in the blocked call chain.
- `priority_inheritance: false` — the receiver keeps its base priority; unrelated
  medium-priority work can preempt it. The static check reports the risk, and the
  simulator shows the deadline miss when it happens.

This is why `examples/inversion.off.json` misses its 20 ms deadline while
`examples/inversion.on.json` passes: the only difference is the PI switch.

## Adaptive partitioning

In APS, a message receiver runs in the sender's partition while processing the message.
Loom attributes a client's local work plus the transitive service work it triggers to the
client's partition, then compares that utilization with the partition budget. The
generated `config/aps.conf` uses `sched_aps <name> <budget>`.

## Generated artifacts

| File | QNX API |
|---|---|
| `src/<service>.c` | `dispatch_create`, `resmgr_attach`, `dispatch_block`, `dispatch_handler`, `resmgr_io_funcs_t` |
| `src/<client>.c` | `name_open`, `MsgSend`, `name_close` |
| `config/slm.cfg` | SLM XML `<SLM:component>`, `<SLM:depend>`, `<SLM:command>` |
| `config/mkifs.startup` | `mkifs` `[+script]` startup lines |
| `config/aps.conf` | `sched_aps` |

The handler bodies are stubs: Loom generates the structure, not your device protocol.

## Sources

- QNX SDP 8.0 System Architecture, “Synchronous message passing”
- QNX SDP 8.0 System Architecture, “Priority inheritance and messages”
- QNX SDP 8.0 System Architecture, “Adaptive partitioning”
- QNX SDP 8.0 Writing a Resource Manager
- QNX SDP 8.0 Utilities Reference, `mkifs`, `sched_aps`
