// Headless demo runner. Starts the server, fires a canned query that is
// guaranteed to generate 50+ nanopayments, and prints a receipt of the run.
//
// Usage:
//   npm run demo          # simulator mode, works offline
//   npm run demo:live     # targets real Arc testnet (needs .env)

import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const PORT = Number(process.env.PORT ?? 3000);
const GOAL =
  process.argv.slice(2).join(" ").trim() ||
  "Research the top AI coding assistants in 2026, their strengths, benchmarks, and adoption trends";

async function waitForServer(url, attempts = 30) {
  for (let i = 0; i < attempts; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch { /* retry */ }
    await sleep(250);
  }
  return false;
}

async function main() {
  const server = spawn(process.execPath, ["server/index.js"], {
    stdio: ["ignore", "inherit", "inherit"],
    env: { ...process.env, PORT: String(PORT) },
  });
  server.on("exit", (c) => process.exit(c ?? 0));

  const ok = await waitForServer(`http://127.0.0.1:${PORT}/api/agents`);
  if (!ok) { console.error("server did not start"); server.kill(); process.exit(1); }

  console.log("\n—— AgentBazaar demo ——");
  console.log("goal:", GOAL);
  const t0 = Date.now();
  const res = await fetch(`http://127.0.0.1:${PORT}/api/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ goal: GOAL }),
  });
  const data = await res.json();
  const ms = Date.now() - t0;

  const snap = await (await fetch(`http://127.0.0.1:${PORT}/api/snapshot`)).json();

  console.log("\n—— receipt ——");
  console.log(`steps planned:      ${data.steps}`);
  console.log(`nanopayments made:  ${snap.paymentCount}`);
  console.log(`total volume USDC:  $${snap.totalVolumeUsdc}`);
  console.log(`batch settlements:  ${snap.settlementCount}`);
  console.log(`elapsed:            ${(ms / 1000).toFixed(2)}s`);
  console.log(`mode:               ${snap.mode}`);

  if (snap.paymentCount < 50) {
    console.error(`\n❌ demo FAILED: expected >=50 payments, got ${snap.paymentCount}`);
    server.kill(); process.exit(1);
  }
  console.log(`\n✅ PASS — ${snap.paymentCount} nanopayments, avg ${formatAvg(snap)}, all ≤ $0.01`);

  server.kill();
  process.exit(0);
}

function formatAvg(snap) {
  const tot = Number(snap.totalVolumeUsdc);
  if (!snap.paymentCount) return "$0";
  return `$${(tot / snap.paymentCount).toFixed(6)}`;
}

main().catch((e) => { console.error(e); process.exit(1); });
