// Quick verification harness: spins up the server in-process, signs a single
// x402 authorization directly, posts it to a specialist agent, asserts we get
// a 200 + PAYMENT-RESPONSE. Used by `npm run verify` in CI-style runs.

import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { Wallet } from "ethers";
import { signTransferWithAuthorization, newNonce } from "../server/nanopayments/eip3009.js";

const PORT = 3100;

async function main() {
  const server = spawn(process.execPath, ["server/index.js"], {
    stdio: ["ignore", "inherit", "inherit"],
    env: { ...process.env, PORT: String(PORT) },
  });

  // wait for server
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/api/agents`); if (r.ok) break; }
    catch { await sleep(200); }
  }

  // 1. GET agents
  const info = await (await fetch(`http://127.0.0.1:${PORT}/api/agents`)).json();
  const summarizer = info.specialists.find((a) => a.id === "summarizer");

  // 2. Call agent with no signature → expect 402
  const unpaid = await fetch(`http://127.0.0.1:${PORT}/agents/summarizer`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "hello world" }),
  });
  console.log("unpaid status:", unpaid.status);
  if (unpaid.status !== 402) { console.error("expected 402"); process.exit(1); }
  const required = JSON.parse(Buffer.from(unpaid.headers.get("PAYMENT-REQUIRED"), "base64").toString("utf8"));
  console.log("PaymentRequirements:", required[0]);

  // 3. Sign + retry
  const wallet = new Wallet("0x" + "a0fc".padEnd(64, "0")); // orchestrator dev key
  const now = Math.floor(Date.now() / 1000);
  const params = {
    from: wallet.address,
    to: required[0].payTo,
    value: BigInt(required[0].maxAmountRequired),
    validAfter: 0, validBefore: now + 300,
    nonce: newNonce(),
    chainId: 5042002,
    usdcAddress: required[0].asset,
  };
  const { authorization, signature } = await signTransferWithAuthorization(wallet, params);
  const payload = {
    x402Version: 1, scheme: "exact", network: "arc-testnet",
    asset: params.usdcAddress,
    payload: { authorization, signature },
    metadata: { task: { text: "hello world" }, agent: "summarizer" },
  };
  const sigHeader = Buffer.from(JSON.stringify(payload)).toString("base64");

  const paid = await fetch(`http://127.0.0.1:${PORT}/agents/summarizer`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "PAYMENT-SIGNATURE": sigHeader },
    body: JSON.stringify({ text: "hello world" }),
  });
  console.log("paid status:", paid.status);
  const respHeader = paid.headers.get("PAYMENT-RESPONSE");
  const body = await paid.json();
  console.log("body:", body);
  if (!respHeader) { console.error("missing PAYMENT-RESPONSE"); process.exit(1); }
  const settlement = JSON.parse(Buffer.from(respHeader, "base64").toString("utf8"));
  console.log("settlement:", settlement);

  if (paid.status !== 200 || !settlement.paymentId) {
    console.error("verify FAILED"); process.exit(1);
  }
  console.log("\n✅ verify passed: 402 → sign → 200 + PAYMENT-RESPONSE round-trip works");
  server.kill(); process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
