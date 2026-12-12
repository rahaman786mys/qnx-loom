const COLORS = ["#5eead4", "#93c5fd", "#fca5a5", "#fcd34d", "#c4b5fd", "#f9a8d4", "#86efac"];

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function graphSvg(spec, graph) {
  const nodes = [
    ...spec.clients.map((client) => ({ id: client.name, kind: "client", priority: client.priority })),
    ...spec.services.map((service) => ({ id: service.name, kind: "service", priority: service.priority })),
  ];
  const width = 900;
  const height = 420;
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) / 2 - 70;
  const positions = new Map();
  nodes.forEach((node, index) => {
    const angle = (index / nodes.length) * Math.PI * 2 - Math.PI / 2;
    positions.set(node.id, { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
  });
  const edges = [];
  for (const client of spec.clients) {
    for (const call of client.calls) edges.push([client.name, call]);
  }
  for (const service of spec.services) {
    for (const call of service.calls) edges.push([service.name, call]);
  }
  const cycleSubjects = new Set(
    graph.findings.filter((item) => item.id === "call-cycle").flatMap((item) => item.subject.split(" -> ")),
  );

  const lines = edges
    .map(([from, to]) => {
      const a = positions.get(from);
      const b = positions.get(to);
      if (!a || !b) return "";
      const bad = cycleSubjects.has(from) && cycleSubjects.has(to);
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${bad ? "#f87171" : "#475569"}" stroke-width="${bad ? 2.5 : 1.3}" marker-end="url(#arrow)" opacity=".9"/>`;
    })
    .join("");

  const circles = nodes
    .map((node) => {
      const point = positions.get(node.id);
      const fill = node.kind === "client" ? "#1d4ed8" : "#0f766e";
      return `<g><circle cx="${point.x}" cy="${point.y}" r="30" fill="${fill}" stroke="${cycleSubjects.has(node.id) ? "#f87171" : "#94a3b8"}" stroke-width="2"/>
      <text x="${point.x}" y="${point.y + 4}" text-anchor="middle" fill="#f8fafc" font-size="11">${escapeHtml(node.id)}</text>
      <text x="${point.x}" y="${point.y + 44}" text-anchor="middle" fill="#94a3b8" font-size="9">${node.kind} · p${node.priority}</text></g>`;
    })
    .join("");

  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="QNX call graph">
  <defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="30" refY="3" orient="auto">
    <path d="M0,0 L0,6 L7,3 z" fill="#94a3b8"/></marker></defs>
  ${lines}${circles}
</svg>`;
}

function timelineHtml(sim) {
  if (!sim.timeline.length) return "<p>No timeline (deadlock before the first tick).</p>";
  const names = [...new Set(sim.timeline.map((row) => row.running))];
  const color = new Map(names.map((name, index) => [name, COLORS[index % COLORS.length]]));
  const cells = sim.timeline
    .map((row) => {
      const fill = row.running === "idle" ? "#1e293b" : row.running === "deadlock" ? "#7f1d1d" : color.get(row.running);
      return `<span class="tick" style="background:${fill}" title="t=${row.t} running=${escapeHtml(row.running)}"></span>`;
    })
    .join("");
  const legend = names
    .map((name) => `<span class="legend"><i style="background:${color.get(name)}"></i>${escapeHtml(name)}</span>`)
    .join("");
  const totalWork = sim.timeline.filter((row) => row.running !== "idle" && row.running !== "deadlock").length;
  return `<div class="ticks">${cells}</div>
  <p class="muted">${sim.timeline.length} ticks, ${totalWork} busy (${((100 * totalWork) / sim.timeline.length).toFixed(1)}%)</p>
  <div class="legend-row">${legend}</div>`;
}

function findingsHtml(items) {
  if (items.length === 0) return '<p class="ok">No findings.</p>';
  const groups = ["error", "warning", "info"];
  return groups
    .map((severity) => {
      const group = items.filter((item) => item.severity === severity);
      if (!group.length) return "";
      return `<h3 class="${severity}">${severity.toUpperCase()}S (${group.length})</h3><ul class="findings">${group
        .map(
          (item) =>
            `<li><code>${escapeHtml(item.id)}</code> <b>${escapeHtml(item.subject)}</b><br/>${escapeHtml(item.message)}<br/><span class="muted">${escapeHtml(item.evidence?.path ?? "")}</span></li>`,
        )
        .join("")}</ul>`;
    })
    .join("");
}

export function renderHtml({ spec, graph, sim }) {
  const all = [...graph.findings, ...sim.findings];
  const errors = all.filter((item) => item.severity === "error").length;
  const warnings = all.filter((item) => item.severity === "warning").length;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>QNX Loom — ${escapeHtml(spec.name)}</title>
<style>
:root{color-scheme:dark}body{margin:0;background:#0b1220;color:#e2e8f0;font:15px/1.5 ui-sans-serif,system-ui,sans-serif}
main{max-width:1080px;margin:0 auto;padding:32px 22px 80px}h1{font-size:34px;margin:0 0 4px}h2{margin-top:34px;border-top:1px solid #1e293b;padding-top:22px}
.muted{color:#94a3b8}.badge{display:inline-block;border:1px solid #334155;border-radius:999px;padding:2px 10px;margin-right:8px;font-size:12px}
.badge.err{border-color:#7f1d1d;color:#fca5a5}.badge.warn{border-color:#78350f;color:#fcd34d}.badge.ok{border-color:#14532d;color:#86efac}
svg{width:100%;height:auto;background:#0f172a;border:1px solid #1e293b;border-radius:12px}
.ticks{display:flex;flex-wrap:wrap;gap:1px;background:#0f172a;padding:10px;border-radius:10px;border:1px solid #1e293b}
.tick{width:8px;height:22px;border-radius:2px;display:inline-block}.legend-row{margin-top:10px;display:flex;flex-wrap:wrap;gap:12px}
.legend{font-size:12px;color:#cbd5e1}.legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px}
.findings{padding-left:18px}.findings li{margin:10px 0}.findings code{color:#fbbf24}
h3.error{color:#fca5a5}h3.warning{color:#fcd34d}h3.info{color:#7dd3fc}.ok{color:#86efac}
code{background:#111c2f;padding:1px 5px;border-radius:4px}
</style></head><body><main>
<h1>QNX Loom <span class="muted">·</span> ${escapeHtml(spec.name)}</h1>
<p class="muted">period ${spec.hyperperiod_ms}ms · tick ${spec.tick_ms}ms · priority inheritance ${spec.priority_inheritance ? "on" : "off"}</p>
<p><span class="badge err">${errors} errors</span><span class="badge warn">${warnings} warnings</span><span class="badge">${sim.metrics.completed_jobs} jobs</span><span class="badge">${sim.metrics.deadline_misses} misses</span></p>

<h2>Call graph</h2>
${graphSvg(spec, graph)}

<h2>Findings</h2>
${findingsHtml(all)}

<h2>Runtime timeline</h2>
${timelineHtml(sim)}

<h2>Generated artifacts</h2>
<p class="muted">Run <code>loom gen ${escapeHtml(spec.name)}.json --out out</code> to write the QNX resource-manager skeletons, SLM config, mkifs startup lines and APS config.</p>
</main></body></html>
`;
}
