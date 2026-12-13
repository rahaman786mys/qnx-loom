# Demo script — 2:32

Public video: stills are real CLI output from this repository; no fake terminal.

| Time | Screen | Caption / voice |
|---|---|---|
| 0:00 | Title: “Weave a system that cannot deadlock.” | A QNX image can build cleanly and still fail on the board. |
| 0:06 | Title continues; red chip “21ms > 20ms” | Not a syntax error: a call chain that deadlocks, or a high-priority client behind a low-priority server. |
| 0:14 | Model JSON; right panel “The model” | QNX Loom is a design compiler for microkernel systems. One model: services, channels, priorities, deadlines. |
| 0:24 | Model fields | It simulates synchronous message passing, priority inheritance and APS budgets. |
| 0:33 | Terminal: `simulate inversion.off`; Gantt | PI off: background p10 preempts the p5 server. |
| 0:46 | Red findings; deadline marker | Critical finishes at 21ms. Deadline 20ms. One miss, one overrun. |
| 0:58 | Terminal: `simulate inversion.on`; Gantt | PI on: same system, same work. |
| 1:06 | Green result | The server inherits p30; every deadline met. |
| 1:18 | Terminal: `simulate pump.broken`; red cycle graph | A synchronous call cycle: pump → sensor → pump. |
| 1:28 | Findings | Exact cycle, partition over budget, inversion risk. |
| 1:39 | Terminal: `gen`; generated C | QNX resource-manager skeletons, client stubs, SLM, mkifs, APS. |
| 2:01 | Generated C; file tree | Dispatcher, resmgr_attach, MsgSend, sched_aps. |
| 2:01→2:21 | HTML twin: graph + timeline + findings | The twin: call graph, every finding, per-tick timeline. |
| 2:21 | Close: repo + Apache-2.0 | QNX Loom. Design, prove, generate. |

Audio: `media/narration.mp3` (Kokoro, 24 kHz mono). Video: `media/render.py` +
`media/encode.py`; 1920×1080, 30 fps, 2:32.

No third-party music. QNX is a trademark of BlackBerry Limited; this project is
not affiliated with or endorsed by BlackBerry.
