# Limitations

QNX Loom is a design tool, not a verification suite.

- **Model, not execution.** It simulates a model of IPC and scheduling. It does not run
  QNX, QEMU or hardware. Passing the simulation is not a proof.
- **Single server thread per service.** Real resource managers may be multithreaded.
- **No message copy costs.** Payload size, `MsgRead`, pulses and signals are not modelled.
- **Timeout is reported, not aborted.** A timeout finding does not unwind the call chain.
- **Generated C is a skeleton.** Handler bodies are stubs; protocol logic is yours.
- **No QNX SDP compile in CI.** The templates are reviewed, not compiled against QNX
  headers in this repository. Compile them with `qcc` in your SDP environment.
- **APS is an upper-bound check.** Partition utilization is estimated from the model, not
  measured from a running scheduler.
- **Hyperperiod is capped** at 10,000 ticks; longer traces are truncated with a warning.
