// AgentBazaar server entrypoint.
//
// Binds:
//   - /events         : Server-Sent Events stream (economy visualization)
//   - /agents/:id     : x402-gated specialist agent APIs
//   - /api/run        : POST { goal } → runs a job, streams events, returns final answer
//   - /api/snapshot   : current ledger + counters
//   - /               : frontend SPA (public/)

import path from "node:path";
import url from "node:url";
import express from "express";
import { createNanopayments } from "./nanopayments/index.js";
import { createFacilitator } from "./x402/facilitator.js";
import { buildAgentRoutes } from "./agents/routes.js";
import { createOrchestrator } from "./orchestrator.js";
import { subscribe, history, emit } from "./events.js";
import { AGENTS, ORCHESTRATOR, allWallets } from "./agents/registry.js";

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
const CHAIN_ID = Number(process.env.ARC_CHAIN_ID ?? 5042002);
const USDC = process.env.ARC_USDC_ADDRESS ?? "0x3600000000000000000000000000000000000000";

const nanopayments = createNanopayments();
const facilitator  = createFacilitator({ nanopayments, chainId: CHAIN_ID, usdcAddress: USDC });

// Seed the orchestrator with a healthy off-chain USDC balance. In live mode
// this would come from a Circle Gateway deposit of real testnet USDC from
// faucet.circle.com; here we just credit the ledger for demo purposes.
nanopayments.deposit?.(ORCHESTRATOR.wallet.address, 1_000_000n); // $1.00

const app = express();
app.use(express.json({ limit: "1mb" }));

// Static frontend
app.use(express.static(path.join(__dirname, "..", "public")));

// Event stream
app.get("/events", subscribe);

// Agent routes
app.use("/agents", buildAgentRoutes({ facilitator, usdcAddress: USDC }));

// Public info
app.get("/api/agents", (_req, res) => {
  res.json({
    orchestrator: { id: ORCHESTRATOR.id, name: ORCHESTRATOR.name, emoji: ORCHESTRATOR.emoji, address: ORCHESTRATOR.wallet.address },
    specialists: Object.values(AGENTS).map((a) => ({
      id: a.id, name: a.name, emoji: a.emoji, address: a.wallet.address, priceRaw: a.price.toString(),
    })),
    chainId: CHAIN_ID,
    usdcAddress: USDC,
  });
});

app.get("/api/snapshot", (_req, res) => {
  res.json(nanopayments.snapshot?.() ?? { mode: "unknown" });
});

app.get("/api/history", (_req, res) => res.json(history()));

// Orchestrator run endpoint
const orchestrator = createOrchestrator({
  baseUrl: `http://127.0.0.1:${PORT}`,
  chainId: CHAIN_ID,
  usdcAddress: USDC,
});

app.post("/api/run", async (req, res) => {
  const goal = (req.body?.goal ?? "").toString().trim();
  if (!goal) return res.status(400).json({ error: "missing goal" });
  try {
    const result = await orchestrator.run(goal);
    res.json(result);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.listen(PORT, () => {
  const mode = (process.env.AGENTBAZAAR_MODE ?? "simulator").toLowerCase();
  console.log(`AgentBazaar listening on http://127.0.0.1:${PORT}  [mode=${mode}]`);
  console.log(`  ${Object.keys(AGENTS).length} specialist agents + 1 orchestrator`);
  console.log(`  Arc testnet chainId=${CHAIN_ID}, USDC=${USDC}`);
  emit({ type: "server_started", mode, chainId: CHAIN_ID, usdcAddress: USDC });
});
