// AgentBazaar — frontend controller.
// Subscribes to /events (SSE), lays out agents in a ring, animates coins
// along edges on every payment, updates counters and leaderboard.

const SVG_NS = "http://www.w3.org/2000/svg";
const state = {
  agents: {},           // id -> {name, emoji, address, price, x, y, earnings}
  orchestrator: null,   // {id,address,...}
  txCount: 0,
  settlementCount: 0,
  totalSpent: 0n,       // USDC base units (BigInt)
  startedAt: null,
  finishedAt: null,
};

const byId = (id) => document.getElementById(id);
const fmtUsdc = (raw) => {
  const n = Number(raw) / 1e6;
  return `$${n.toFixed(6).replace(/0+$/, "").replace(/\.$/, ".00")}`;
};

async function loadAgents() {
  const res = await fetch("/api/agents");
  const info = await res.json();
  state.orchestrator = { ...info.orchestrator, earnings: 0n };
  state.agents = Object.fromEntries(
    info.specialists.map((a) => [a.id, { ...a, earnings: 0n, calls: 0 }])
  );
  layout();
  renderLeaderboard();
}

function layout() {
  const svg = byId("graph");
  svg.innerHTML = "";
  const w = 640, h = 640;
  const cx = w / 2, cy = h / 2;

  // edges first (so nodes sit on top)
  const edgeGroup = document.createElementNS(SVG_NS, "g");
  edgeGroup.setAttribute("id", "edges");
  svg.appendChild(edgeGroup);

  const flightGroup = document.createElementNS(SVG_NS, "g");
  flightGroup.setAttribute("id", "flights");
  svg.appendChild(flightGroup);

  // orchestrator in the center
  const o = state.orchestrator;
  o.x = cx; o.y = cy;
  drawNode(svg, o, "orchestrator", 42);

  const ids = Object.keys(state.agents);
  const n = ids.length;
  const radius = 230;
  ids.forEach((id, i) => {
    const a = state.agents[id];
    const theta = (i / n) * Math.PI * 2 - Math.PI / 2;
    a.x = cx + radius * Math.cos(theta);
    a.y = cy + radius * Math.sin(theta);

    // edge from orchestrator → agent
    const line = document.createElementNS(SVG_NS, "line");
    line.setAttribute("class", "edge");
    line.setAttribute("id", `edge-${id}`);
    line.setAttribute("x1", o.x); line.setAttribute("y1", o.y);
    line.setAttribute("x2", a.x); line.setAttribute("y2", a.y);
    edgeGroup.appendChild(line);

    drawNode(svg, a, "agent", 32);
  });
}

function drawNode(svg, node, cls, r) {
  const g = document.createElementNS(SVG_NS, "g");
  g.setAttribute("class", `node ${cls}`);
  g.setAttribute("id", `node-${node.id}`);
  g.setAttribute("transform", `translate(${node.x},${node.y})`);

  const circle = document.createElementNS(SVG_NS, "circle");
  circle.setAttribute("r", r);
  circle.setAttribute("fill", cls === "orchestrator" ? "#1e293b" : "#0f172a");
  circle.setAttribute("stroke", cls === "orchestrator" ? "#60a5fa" : "rgba(255,255,255,0.15)");
  circle.setAttribute("stroke-width", "2");
  g.appendChild(circle);

  const emoji = document.createElementNS(SVG_NS, "text");
  emoji.setAttribute("class", "emoji");
  emoji.setAttribute("y", 4);
  emoji.setAttribute("text-anchor", "middle");
  emoji.textContent = node.emoji ?? "•";
  g.appendChild(emoji);

  const label = document.createElementNS(SVG_NS, "text");
  label.setAttribute("y", r + 14);
  label.textContent = node.name;
  g.appendChild(label);

  const earn = document.createElementNS(SVG_NS, "text");
  earn.setAttribute("y", r + 26);
  earn.setAttribute("class", "earn");
  earn.setAttribute("id", `earn-${node.id}`);
  earn.textContent = "$0.0";
  g.appendChild(earn);

  svg.appendChild(g);
}

function flyCoin(fromId, toId) {
  const from = resolveNode(fromId);
  const to   = resolveNode(toId);
  if (!from || !to) return;
  const flights = byId("graph").querySelector("#flights");
  const c = document.createElementNS(SVG_NS, "circle");
  c.setAttribute("class", "coin");
  c.setAttribute("r", 5);
  c.setAttribute("cx", from.x);
  c.setAttribute("cy", from.y);
  flights.appendChild(c);

  const dur = 700;
  const t0 = performance.now();
  function step(t) {
    const p = Math.min(1, (t - t0) / dur);
    const e = 1 - Math.pow(1 - p, 3);
    const x = from.x + (to.x - from.x) * e;
    const y = from.y + (to.y - from.y) * e;
    c.setAttribute("cx", x);
    c.setAttribute("cy", y);
    c.setAttribute("opacity", String(1 - 0.6 * p));
    if (p < 1) requestAnimationFrame(step); else c.remove();
  }
  requestAnimationFrame(step);

  const target = document.getElementById(`node-${toId}`);
  if (target) {
    target.classList.add("active");
    setTimeout(() => target.classList.remove("active"), 350);
  }
}

function resolveNode(idOrAddress) {
  if (!idOrAddress) return null;
  if (state.agents[idOrAddress]) return state.agents[idOrAddress];
  if (state.orchestrator && state.orchestrator.id === idOrAddress) return state.orchestrator;
  const lower = String(idOrAddress).toLowerCase();
  if (state.orchestrator && state.orchestrator.address.toLowerCase() === lower) return state.orchestrator;
  for (const a of Object.values(state.agents)) {
    if (a.address.toLowerCase() === lower) return a;
  }
  return null;
}

function applyPayment(evt) {
  const from = resolveNode(evt.from);
  const to   = resolveNode(evt.to);
  const amt  = BigInt(evt.amountRaw ?? "0");
  state.txCount += 1;
  state.totalSpent += amt;
  if (to && to.id !== "orchestrator") {
    to.earnings = (to.earnings ?? 0n) + amt;
    to.calls = (to.calls ?? 0) + 1;
    const earnEl = document.getElementById(`earn-${to.id}`);
    if (earnEl) earnEl.textContent = fmtUsdc(to.earnings);
  }
  flyCoin(from?.id ?? evt.from, to?.id ?? evt.to);
  renderStats();
  pushTicker({
    cls: "payment",
    who: `${from?.emoji ?? "·"} ${from?.name ?? short(evt.from)} → ${to?.emoji ?? "·"} ${to?.name ?? short(evt.to)}`,
    amt: fmtUsdc(amt),
    t: evt.metadata?.agent ?? evt.metadata?.task?.query ?? "",
  });
  renderLeaderboard();
}

function applySettlement(evt) {
  state.settlementCount += 1;
  renderStats();
  pushTicker({
    cls: "settlement",
    who: `⚡ batch settled · ${evt.count} payments · ${evt.chain}`,
    amt: `$${evt.totalUsdc}`,
    t: short(evt.txHash),
  });
}

function pushTicker({ cls, who, amt, t }) {
  const ul = byId("ticker");
  const li = document.createElement("li");
  li.className = cls;
  li.innerHTML = `<span class="who">${escape(who)}</span><span class="t">${escape(String(t ?? ""))}</span><span class="amt">${escape(amt)}</span>`;
  ul.prepend(li);
  while (ul.children.length > 80) ul.removeChild(ul.lastChild);
  byId("tx-counter").textContent = state.txCount;
}

function renderStats() {
  byId("stat-tx").textContent = state.txCount;
  byId("stat-spent").textContent = fmtUsdc(state.totalSpent);
  byId("stat-avg").textContent = state.txCount ? fmtUsdc(state.totalSpent / BigInt(state.txCount)) : "—";
  byId("stat-settle").textContent = state.settlementCount;
  if (state.startedAt) {
    const end = state.finishedAt ?? Date.now();
    const ms = end - state.startedAt;
    byId("stat-elapsed").textContent = `${(ms / 1000).toFixed(1)}s`;
  }
}

function renderLeaderboard() {
  const list = Object.values(state.agents).sort((a, b) => Number(b.earnings - a.earnings));
  const ol = byId("leaderboard");
  ol.innerHTML = "";
  list.forEach((a, i) => {
    const li = document.createElement("li");
    li.innerHTML = `
      <span class="rank">${String(i + 1).padStart(2, "0")}</span>
      <span class="name">${a.emoji} ${a.name} <small style="color:var(--ink-dim)">· ${a.calls ?? 0} calls</small></span>
      <span class="earn">${fmtUsdc(a.earnings ?? 0n)}</span>
    `;
    ol.appendChild(li);
  });
}

function short(s) {
  if (!s) return "";
  const str = String(s);
  if (str.startsWith("0x") && str.length > 12) return `${str.slice(0, 6)}…${str.slice(-4)}`;
  return str;
}
function escape(s) {
  return String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
}

function subscribeEvents() {
  const es = new EventSource("/events");
  es.onmessage = (m) => {
    let e; try { e = JSON.parse(m.data); } catch { return; }
    switch (e.type) {
      case "server_started":
        byId("mode-pill").textContent = e.mode;
        byId("mode-pill").classList.toggle("live", e.mode === "live");
        break;
      case "payment":     applyPayment(e);     break;
      case "settlement":  applySettlement(e);  break;
      case "answer":      state.finishedAt = Date.now(); renderStats(); break;
    }
  };
}

async function launch() {
  const goal = byId("goal").value.trim();
  if (!goal) return;
  byId("launch").disabled = true;
  byId("answer").textContent = "dispatching specialists…";
  state.txCount = 0;
  state.settlementCount = 0;
  state.totalSpent = 0n;
  state.startedAt = Date.now();
  state.finishedAt = null;
  Object.values(state.agents).forEach((a) => { a.earnings = 0n; a.calls = 0; });
  renderStats();
  renderLeaderboard();
  byId("ticker").innerHTML = "";
  try {
    const res = await fetch("/api/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ goal }),
    });
    const data = await res.json();
    state.finishedAt = Date.now();
    renderStats();
    byId("answer").textContent =
      `Goal: ${data.goal}\n` +
      `Sub-tasks: ${data.steps}\n` +
      `Elapsed: ${(data.elapsedMs / 1000).toFixed(2)}s\n\n` +
      `Highlights:\n` +
      (data.answer.highlights || []).map((h) => `  ${h}`).join("\n");
  } catch (e) {
    byId("answer").textContent = "Error: " + e.message;
  } finally {
    byId("launch").disabled = false;
  }
}

byId("launch").addEventListener("click", launch);
byId("goal").addEventListener("keydown", (e) => { if (e.key === "Enter") launch(); });

loadAgents().then(subscribeEvents);
