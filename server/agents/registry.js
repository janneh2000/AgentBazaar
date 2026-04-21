// Central registry of all specialist agents and their per-call pricing.
// Prices are in USDC base units (6 decimals): 1_000 = $0.001.

import { Wallet } from "ethers";

// Deterministic dev wallets so the demo replays the same addresses every run.
const seedAgent = (seed) =>
  new Wallet("0x" + seed.padEnd(64, "0"));

export const AGENTS = {
  websearch:   { id: "websearch",   name: "WebSearch",    price:    500n, emoji: "🔎", wallet: seedAgent("ab01") },
  researcher:  { id: "researcher",  name: "Researcher",   price:  2_000n, emoji: "📚", wallet: seedAgent("ab02") },
  summarizer:  { id: "summarizer",  name: "Summarizer",   price:  1_000n, emoji: "✂️", wallet: seedAgent("ab03") },
  factchecker: { id: "factchecker", name: "FactChecker",  price:  1_500n, emoji: "✅", wallet: seedAgent("ab04") },
  critic:      { id: "critic",      name: "Critic",       price:  2_000n, emoji: "🎯", wallet: seedAgent("ab05") },
  codegen:     { id: "codegen",     name: "CodeGen",      price:  5_000n, emoji: "💻", wallet: seedAgent("ab06") },
  translator:  { id: "translator",  name: "Translator",   price:    800n, emoji: "🌐", wallet: seedAgent("ab07") },
  vision:      { id: "vision",      name: "Vision",       price:  4_000n, emoji: "👁️", wallet: seedAgent("ab08") },
};

// The orchestrator itself is an agent with its own wallet — it's funded by the
// user at the top of every query and spends down as it hires specialists.
export const ORCHESTRATOR = {
  id: "orchestrator",
  name: "Orchestrator",
  wallet: seedAgent("a0fc"),
  emoji: "🎛️",
};

export function allWallets() {
  return [ORCHESTRATOR, ...Object.values(AGENTS)];
}

export function priceUsdStr(raw) {
  // base units with 6 decimals → human "$0.0020"
  const n = Number(raw) / 1_000_000;
  return `$${n.toFixed(6).replace(/0+$/, "").replace(/\.$/, ".0")}`;
}
