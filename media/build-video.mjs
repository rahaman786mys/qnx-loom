import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const here = new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const captures = join(here, "captures");

const read = (name) => {
  const raw = readFileSync(join(captures, name));
  if (raw[0] === 0xff && raw[1] === 0xfe) {
    return raw.toString("utf16le").replace(/^\uFEFF/, "");
  }
  return raw.toString("utf8").replace(/^\uFEFF/, "");
};
const off = JSON.parse(read("inversion-off.json"));
const on = JSON.parse(read("inversion-on.json"));
const pump = JSON.parse(read("pump-broken.json"));
const cCode = read("pump.c.txt");

const CUES = [
  { start: 0.4, end: 5.4, text: "A QNX image can build cleanly and still fail on the board." },
  { start: 6.0, end: 13.6, text: "Not because of a syntax error — because of a call chain that deadlocks, or a high-priority client stuck behind a low-priority server." },
  { start: 14.0, end: 22.8, text: "QNX Loom is a design compiler for microkernel systems. You describe services, channels, priorities and deadlines in one model." },
  { start: 23.6, end: 32.6, text: "Loom simulates synchronous message passing, priority inheritance, and adaptive partition budgets." },
  { start: 33.0, end: 45.5, text: "Here is a pump. Priority inheritance is off. The critical job releases at zero, but a medium-priority background task preempts the low-priority server." },
  { start: 46.2, end: 57.6, text: "The job finishes at twenty-one milliseconds. Its deadline was twenty. One missed deadline, one overrun." },
  { start: 58.0, end: 65.5, text: "Turn priority inheritance on. The same system, same priorities, same work." },
  { start: 66.2, end: 77.4, text: "The server inherits the client's priority. Every deadline is met." },
  { start: 78.0, end: 87.6, text: "Loom also finds synchronous call cycles — deadlocks that no amount of testing on hardware will forgive." },
  { start: 88.2, end: 97.8, text: "It reports the exact cycle, the partition over budget, and the inversion risk before you flash." },
  { start: 99.0, end: 120.4, text: "Then it generates the QNX artifacts: resource-manager skeletons with dispatcher and resource-manager attach, client stubs with message send, the SLM graph, mkifs startup lines, and sched_aps budgets." },
  { start: 121.0, end: 141.0, text: "The HTML twin shows the call graph, every finding, and the runtime timeline." },
  { start: 141.0, end: 149.4, text: "QNX Loom. Design the system, prove the deadlines, generate the code. Apache-2.0, on GitHub." },
];

const scenes = [
  { id: "title", start: 0, end: 14 },
  { id: "spec", start: 14, end: 33 },
  { id: "off", start: 33, end: 58 },
  { id: "on", start: 58, end: 78 },
  { id: "graph", start: 78, end: 99 },
  { id: "code", start: 99, end: 121 },
  { id: "twin", start: 121, end: 141 },
  { id: "close", start: 141, end: 152 },
];

function escape(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

const COLOR = {
  critical: "#f87171",
  slow: "#fbbf24",
  background: "#60a5fa",
  control: "#f87171",
  monitor: "#60a5fa",
  pump: "#5eead4",
  sensor: "#c4b5fd",
  logger: "#94a3b8",
  idle: "#1e293b",
};

function gantt(sim, deadline, good) {
  const ticks = sim.timeline.slice(0, 45);
  const runs = [];
  for (const row of ticks) {
    if (!runs.length || runs[runs.length - 1].name !== row.running) {
      runs.push({ name: row.running, start: row.t, length: 1 });
    } else {
      runs[runs.length - 1].length += 1;
    }
  }
  const width = 45;
  const scale = 100 / width;
  const bars = runs
    .map((run) => {
      const color = COLOR[run.name] ?? "#64748b";
      return `<span class="seg" style="left:${run.start * scale}%;width:${run.length * scale}%;background:${color}" title="${run.name} ${run.start}–${run.start + run.length}ms"></span>`;
    })
    .join("");
  const markers = [0, 10, 20, 30, 40]
    .map((tick) => `<span style="left:${tick * scale}%">${tick}</span>`)
    .join("");
  return `<div class="gantt">
    <div class="track">${bars}</div>
    <div class="deadline" style="left:${deadline * scale}%"><i></i><em>deadline ${deadline}ms</em></div>
    <div class="axis">${markers}</div>
    <div class="legend">
      <span><i style="background:${COLOR.critical}"></i>critical p30</span>
      <span><i style="background:${COLOR.slow}"></i>slow p5</span>
      <span><i style="background:${COLOR.background}"></i>background p10</span>
    </div>
    <p class="${good ? "good" : "bad"}">${good ? "0 missed deadlines" : "1 deadline miss · finished at 21ms"}</p>
  </div>`;
}

function graph(spec, cycle) {
  const nodes = [
    ...spec.clients.map((client) => ({ name: client.name, kind: "client", priority: client.priority })),
    ...spec.services.map((service) => ({ name: service.name, kind: "service", priority: service.priority })),
  ];
  const width = 430;
  const height = 360;
  const cx = width / 2;
  const cy = height / 2;
  const positions = new Map();
  nodes.forEach((node, index) => {
    const angle = (index / nodes.length) * Math.PI * 2 - Math.PI / 2;
    const radius = 130;
    positions.set(node.name, { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
  });
  const edges = [];
  for (const client of spec.clients) for (const call of client.calls) edges.push([client.name, call]);
  for (const service of spec.services) for (const call of service.calls) edges.push([service.name, call]);
  const bad = new Set(cycle);
  return `<svg viewBox="0 0 ${width} ${height}" class="callgraph">
    <defs><marker id="a" markerWidth="8" markerHeight="8" refX="26" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3z" fill="#64748b"/></marker></defs>
    ${edges
      .map(([from, to]) => {
        const a = positions.get(from);
        const b = positions.get(to);
        if (!a || !b) return "";
        const hot = bad.has(from) && bad.has(to);
        return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${hot ? "#f87171" : "#475569"}" stroke-width="${hot ? 2.4 : 1.2}" marker-end="url(#a)"/>`;
      })
      .join("")}
    ${nodes
      .map((node) => {
        const p = positions.get(node.name);
        const hot = bad.has(node.name);
        return `<circle cx="${p.x}" cy="${p.y}" r="24" fill="${node.kind === "client" ? "#1d4ed8" : "#0f766e"}" stroke="${hot ? "#f87171" : "#94a3b8"}" stroke-width="1.6"/>
        <text x="${p.x}" y="${p.y + 3}" text-anchor="middle" fill="#f8fafc" font-size="10">${node.name}</text>
        <text x="${p.x}" y="${p.y + 38}" text-anchor="middle" fill="#94a3b8" font-size="8">${node.kind} p${node.priority}</text>`;
      })
      .join("")}
  </svg>`;
}

const specSnippet = `{
  "name": "infusion-pump",
  "priority_inheritance": true,
  "partitions": [
    { "name": "control", "budget_percent": 50 },
    { "name": "io", "budget_percent": 40 }
  ],
  "services": [
    { "name": "pump", "priority": 25, "wcet_ms": 2 }
  ],
  "clients": [
    { "name": "critical", "priority": 30,
      "period_ms": 20, "calls": ["slow"] }
  ]
}`;

const TERM = {
  off: {
    command: "node bin/loom simulate examples/inversion.off.json",
    output: read("inversion-off.txt").replace(/^QNX Loom[^\n]*\n/, ""),
    cls: "bad",
    outputStart: 35.2,
  },
  on: {
    command: "node bin/loom simulate examples/inversion.on.json",
    output: read("inversion-on.txt").replace(/^QNX Loom[^\n]*\n/, ""),
    cls: "good",
    outputStart: 60.0,
  },
  graph: {
    command: "node bin/loom simulate examples/pump.broken.json",
    output: read("pump-broken.txt").replace(/^QNX Loom[^\n]*\n/, ""),
    cls: "bad",
    outputStart: 80.0,
  },
  code: {
    command: "node bin/loom gen examples/pump.fixed.json --out out",
    output: read("gen.txt"),
    cls: "good",
    outputStart: 101.5,
  },
  twin: {
    command: "node bin/loom report examples/pump.broken.json --html out/twin.html",
    output: "…\nwrote out/twin.html\nopen out/twin.html",
    cls: "good",
    outputStart: 122.5,
  },
};

function terminal(scene, t) {
  const item = TERM[scene];
  if (!item) {
    return `<div class="terminal"><div class="bar"><i></i><i></i><i></i><span>loom</span></div><pre class="cmd">$ <span id="typed"></span></pre></div>`;
  }
  const chars = Math.max(0, Math.min(item.command.length, Math.floor((t - (item.outputStart - 2.0)) * 28)));
  const lines = item.output.split(/\r?\n/);
  const reveal = Math.max(0, Math.floor((t - item.outputStart) * 4.2));
  const shown = lines.slice(0, reveal).join("\n");
  return `<div class="terminal"><div class="bar"><i></i><i></i><i></i><span>loom — ${scene}</span></div>
    <pre class="cmd">$ ${escape(item.command.slice(0, chars))}<span class="caret">▌</span></pre>
    <pre class="out ${item.cls}">${escape(shown)}</pre></div>`;
}

const data = { CUES, scenes, off, on, pump, cCode, specSnippet };

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=1600,height=900">
<style>
*{box-sizing:border-box}html,body{margin:0;width:1600px;height:900px;overflow:hidden;background:#070d18;color:#e2e8f0;font:16px/1.45 ui-sans-serif,system-ui,sans-serif}
#stage{position:relative;width:1600px;height:900px;overflow:hidden;background:radial-gradient(1200px 600px at 75% 0%,#12233d 0%,#070d18 55%)}
header{position:absolute;left:54px;right:54px;top:28px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #1e293b;padding-bottom:18px}
.brand{font:600 24px/1 ui-sans-serif;letter-spacing:-.02em}.brand b{color:#5eead4}.small{font:12px/1 ui-monospace,Consolas,monospace;color:#94a3b8;letter-spacing:.14em;text-transform:uppercase}
.titlecard{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;padding:0 90px;background:radial-gradient(900px 500px at 30% 30%,#0f2740 0%,#070d18 70%);z-index:5}
.titlecard h1{font:500 108px/.92 Georgia,serif;margin:0 0 20px;letter-spacing:-.03em}.titlecard h1 em{color:#5eead4;font-style:italic}
.titlecard p{font-size:27px;color:#cbd5e1;max-width:760px;margin:0 0 30px}.titlecard .row{display:flex;gap:10px}.badge{border:1px solid #334155;border-radius:999px;padding:7px 14px;font-size:13px;color:#94a3b8}
.titlecard .bad{border-color:#7f1d1d;color:#fca5a5}.titlecard .good{border-color:#14532d;color:#86efac}
.terminal{position:absolute;left:54px;top:134px;width:930px;height:600px;border:1px solid #24344d;border-radius:12px;background:#0b1422;box-shadow:0 24px 80px #0008;overflow:hidden}
.bar{display:flex;align-items:center;gap:7px;height:34px;padding:0 13px;background:#111c2f;border-bottom:1px solid #1e293b}.bar i{width:9px;height:9px;border-radius:50%;background:#475569}.bar span{margin-left:8px;font:11px ui-monospace,Consolas,monospace;color:#64748b}
pre{margin:0;padding:16px 18px;font:14px/1.55 ui-monospace,Consolas,monospace;white-space:pre-wrap;overflow:hidden}
pre.cmd{color:#e2e8f0;border-bottom:1px solid #17233a}.caret{color:#5eead4}
pre.out{height:520px;color:#cbd5e1}pre.out.bad{color:#fecaca}pre.out.good{color:#bbf7d0}
aside{position:absolute;right:54px;top:134px;width:500px;height:600px;border:1px solid #1e293b;border-radius:12px;background:#0c1626;padding:22px}
aside h2{font:500 24px/1.1 Georgia,serif;margin:0 0 14px;color:#f8fafc}
.panel{display:none}.panel.on{display:block}
.spec{font:12.5px/1.55 ui-monospace,Consolas,monospace;color:#cbd5e1;white-space:pre-wrap}.spec .hi{color:#5eead4}.spec .dim{color:#64748b}
.field{margin:10px 0;padding:10px 12px;border:1px solid #1e293b;border-radius:8px}.field b{color:#5eead4}
.gantt{margin-top:8px}.track{position:relative;height:34px;background:#0f172a;border-radius:4px;overflow:hidden}.track .seg{position:absolute;top:0;height:34px;border-radius:2px;display:block}
.deadline{position:absolute;top:-6px;height:46px;border-left:2px dashed #f87171}.deadline em{position:absolute;left:6px;top:-16px;font:10px ui-monospace;color:#fca5a5;white-space:nowrap}.deadline i{display:none}
.axis{position:relative;height:18px;margin-top:6px;font:10px ui-monospace;color:#64748b}.axis span{position:absolute;transform:translateX(-50%)}
.legend{display:flex;gap:14px;flex-wrap:wrap;margin-top:12px;font-size:11px;color:#cbd5e1}.legend i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:5px}
.good{color:#86efac}.bad{color:#fca5a5}.muted{color:#94a3b8}
svg.callgraph{width:100%;height:auto}
.filelist{font:12px ui-monospace;color:#cbd5e1;margin:0 0 12px}.filelist span{display:block;padding:2px 0}.filelist b{color:#5eead4}
.code{font:11.5px/1.5 ui-monospace;color:#cbd5e1;white-space:pre-wrap;max-height:420px;overflow:hidden}
.caption{position:absolute;left:54px;right:54px;bottom:44px;min-height:62px;font-size:21px;line-height:1.35;color:#f8fafc;text-shadow:0 2px 18px #000;border-left:3px solid #5eead4;padding-left:16px}
.close{display:flex;flex-direction:column;justify-content:center;height:100%}.close h2{font-size:38px}.close .url{font:15px ui-monospace;color:#5eead4;word-break:break-all}
</style></head><body><div id="stage">
<header><div class="brand">QNX <b>Loom</b></div><div class="small">design · simulate · generate</div></header>
<div class="titlecard"><h1>Weave a system<br/>that cannot <em>deadlock.</em></h1><p>QNX Loom turns one model of services, priorities and deadlines into a proof and the generated QNX code.</p><div class="row"><span class="badge">QNX 8.0 IPC</span><span class="badge">priority inheritance</span><span class="badge">APS budgets</span><span class="badge bad">21ms &gt; 20ms</span></div></div>
<div id="term"></div>
<aside>
<div class="panel" data-p="spec"><h2>The model</h2><div class="spec">${escape(specSnippet)}</div><div class="field"><b>1 model</b><br/><span class="muted">services · clients · channels · periods · WCET</span></div></div>
<div class="panel" data-p="off"><h2>PI off</h2>${gantt(off.sim, 20, false)}<p class="muted">The server stays at priority 5. Background p10 preempts it; the critical job finishes late.</p></div>
<div class="panel" data-p="on"><h2>PI on</h2>${gantt(on.sim, 20, true)}<p class="muted">The server inherits priority 30. The same work completes with margin.</p></div>
<div class="panel" data-p="graph"><h2>Synchronous call cycle</h2>${graph(pump.spec, ["pump", "sensor"])}<p class="bad">pump → sensor → pump: every thread blocked.</p></div>
<div class="panel" data-p="code"><h2>Generated QNX artifacts</h2><div class="filelist"><span><b>src/</b> pump.c sensor.c control.c monitor.c</span><span><b>config/</b> slm.cfg mkifs.startup aps.conf</span></div><pre class="code">${escape(cCode.split("\n").slice(0, 28).join("\n"))}</pre></div>
<div class="panel" data-p="twin"><h2>The twin</h2>${graph(pump.spec, ["pump", "sensor"])}<div class="field"><b>5 errors · 3 warnings</b><br/><span class="muted">call cycle · partition over budget · inversion risk</span></div><p class="muted">Graph, findings and a per-tick timeline in one self-contained HTML file.</p></div>
<div class="panel" data-p="close"><div class="close"><h2>QNX Loom</h2><p class="url">github.com/rahaman786mys/qnx-loom</p><p class="muted">Apache-2.0 · Node 20+ · zero runtime dependencies<br/>QNX is a trademark of BlackBerry Limited.</p></div></div>
</aside>
<div id="caption" class="caption"></div>
</div>
<script>
const DATA = ${JSON.stringify(data)};
const TERM = ${JSON.stringify(TERM)};
const SCENES = DATA.scenes;
const CUES = DATA.CUES;
const term = document.getElementById('term');
const caption = document.getElementById('caption');
function esc(v){return String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}
function sceneAt(t){return SCENES.find(s=>t>=s.start&&t<s.end)||SCENES[SCENES.length-1]}
function terminalHtml(scene,t){
  const item=TERM[scene];
  if(!item) return '<div class="terminal"><div class="bar"><i></i><i></i><i></i><span>loom</span></div><pre class="cmd">$ <span class="caret">▌</span></pre></div>';
  const chars=Math.max(0,Math.min(item.command.length,Math.floor((t-(item.outputStart-2))*28)));
  const lines=item.output.split(/\\r?\\n/); const reveal=Math.max(0,Math.floor((t-item.outputStart)*4.2));
  return '<div class="terminal"><div class="bar"><i></i><i></i><i></i><span>loom — '+scene+'</span></div>'+
    '<pre class="cmd">$ '+esc(item.command.slice(0,chars))+'<span class="caret">▌</span></pre>'+
    '<pre class="out '+item.cls+'">'+esc(lines.slice(0,reveal).join('\\n'))+'</pre></div>';
}
function seek(t){
  const scene=sceneAt(t);
  const title=document.querySelector('.titlecard');
  title.style.display = scene.id==='title' ? 'flex' : 'none';
  const active = scene.id==='title' ? 'spec' : scene.id;
  const panel = ['spec','off','on','graph','code','twin','close'].includes(active) ? active : 'spec';
  for(const el of document.querySelectorAll('.panel')) el.classList.toggle('on', el.dataset.p===panel);
  term.style.display = ['off','on','graph','code','twin'].includes(scene.id) ? 'block' : 'none';
  term.innerHTML = terminalHtml(scene.id,t);
  const cue = CUES.find(c=>t>=c.start&&t<c.end) || CUES[CUES.length-1];
  caption.textContent = cue.text;
}
window.seek=seek; seek(0);
</script></body></html>`;

writeFileSync(join(here, "video.html"), html, "utf8");
writeFileSync(join(here, "cues.json"), `${JSON.stringify(CUES, null, 2)}\n`, "utf8");
console.log("wrote media/video.html", html.length);
