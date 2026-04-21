// Circle Nanopayments integration layer.
//
// Two modes:
//   - "simulator" (default): local off-chain ledger mirrors Circle's batching semantics,
//     emits a single "settlement" event every N payments or T ms. The same code runs
//     with zero setup so the demo is deterministic.
//   - "live": POSTs authorizations to the Circle Nanopayments API; Circle aggregates
//     and batch-settles to Arc testnet. Toggle with AGENTBAZAAR_MODE=live.
//
// The public API (`deposit`, `authorizePayment`, `getBalance`, `snapshot`) is
// identical across modes so the rest of the app is oblivious to which one is on.

import { randomUUID } from "node:crypto";
import { recoverSigner } from "./eip3009.js";
import { emit } from "../events.js";

const DEFAULT_BATCH_SIZE = 25;
const DEFAULT_BATCH_INTERVAL_MS = 4_000;

class SimulatorNanopayments {
  constructor({ chainId, usdcAddress }) {
    this.chainId = chainId;
    this.usdcAddress = usdcAddress;
    this.ledger = new Map();           // address -> balance (bigint, 6-decimals USDC)
    this.pending = [];                 // payments waiting to settle in next batch
    this.settlements = [];             // historical batches
    this.payments = [];                // all-time payment log
    this._scheduleBatch();
  }

  /** Fund an agent's off-chain balance. */
  deposit(address, amount) {
    const prev = this.ledger.get(address) ?? 0n;
    this.ledger.set(address, prev + BigInt(amount));
    emit({ type: "deposit", address, amount: amount.toString(), balance: (prev + BigInt(amount)).toString() });
  }

  getBalance(address) {
    return this.ledger.get(address) ?? 0n;
  }

  /**
   * Accept a client-signed EIP-3009 authorization. Verifies the signature,
   * debits the payer, credits the payee, appends to the pending batch.
   * @returns {{paymentId:string, batchId:string}}
   */
  authorizePayment({ authorization, signature, metadata }) {
    // 1. Verify signature recovers to `from`.
    const signer = recoverSigner({
      authorization,
      signature,
      chainId: this.chainId,
      usdcAddress: this.usdcAddress,
    });
    if (signer.toLowerCase() !== authorization.from.toLowerCase()) {
      throw Object.assign(new Error("Invalid signature"), { code: "BAD_SIG" });
    }

    // 2. Temporal validity.
    const now = Math.floor(Date.now() / 1000);
    if (now < Number(authorization.validAfter) || now > Number(authorization.validBefore)) {
      throw Object.assign(new Error("Authorization outside validity window"), { code: "EXPIRED" });
    }

    // 3. Balance check.
    const value = BigInt(authorization.value);
    const fromBal = this.getBalance(authorization.from);
    if (fromBal < value) {
      throw Object.assign(new Error("Insufficient off-chain balance"), { code: "INSUFFICIENT" });
    }

    // 4. Debit / credit.
    this.ledger.set(authorization.from, fromBal - value);
    this.ledger.set(authorization.to, (this.ledger.get(authorization.to) ?? 0n) + value);

    // 5. Append to batch.
    const payment = {
      id: randomUUID(),
      from: authorization.from,
      to: authorization.to,
      amount: value,
      nonce: authorization.nonce,
      ts: Date.now(),
      metadata: metadata ?? {},
      settlementBatchId: null,
      txHash: null,
    };
    this.pending.push(payment);
    this.payments.push(payment);

    emit({
      type: "payment",
      id: payment.id,
      from: payment.from,
      to: payment.to,
      amountUsdc: formatUsdc(value),
      amountRaw: value.toString(),
      metadata: payment.metadata,
      ts: payment.ts,
    });

    if (this.pending.length >= DEFAULT_BATCH_SIZE) this._settle();

    return { paymentId: payment.id, pendingCount: this.pending.length };
  }

  _scheduleBatch() {
    this._batchTimer = setInterval(() => {
      if (this.pending.length > 0) this._settle();
    }, DEFAULT_BATCH_INTERVAL_MS);
    // Don't keep the event loop alive solely for this timer.
    this._batchTimer.unref?.();
  }

  _settle() {
    const batch = this.pending;
    this.pending = [];
    const batchId = randomUUID();
    // Simulated tx hash; in live mode this comes back from Arc.
    const txHash = "0x" + Buffer.from(batchId.replace(/-/g, ""), "hex").toString("hex").padEnd(64, "0");
    for (const p of batch) {
      p.settlementBatchId = batchId;
      p.txHash = txHash;
    }
    const totalRaw = batch.reduce((s, p) => s + p.amount, 0n);
    this.settlements.push({ batchId, txHash, count: batch.length, totalRaw, ts: Date.now() });
    emit({
      type: "settlement",
      batchId,
      txHash,
      count: batch.length,
      totalUsdc: formatUsdc(totalRaw),
      paymentIds: batch.map((p) => p.id),
      chain: "arc-testnet",
    });
  }

  snapshot() {
    return {
      mode: "simulator",
      chainId: this.chainId,
      usdcAddress: this.usdcAddress,
      paymentCount: this.payments.length,
      pendingCount: this.pending.length,
      settlementCount: this.settlements.length,
      totalVolumeUsdc: formatUsdc(this.payments.reduce((s, p) => s + p.amount, 0n)),
      balances: Object.fromEntries(
        [...this.ledger.entries()].map(([a, b]) => [a, formatUsdc(b)])
      ),
    };
  }
}

// Live mode adapter. Structure mirrors the simulator so swap is one env var.
// Wires the same EIP-3009 authorization objects into Circle's /nanopayments endpoint.
class LiveNanopayments {
  constructor({ chainId, usdcAddress, apiUrl, apiKey }) {
    this.chainId = chainId;
    this.usdcAddress = usdcAddress;
    this.apiUrl = apiUrl;
    this.apiKey = apiKey;
    this.payments = [];
    this.settlements = [];
  }

  async authorizePayment({ authorization, signature, metadata }) {
    const res = await fetch(`${this.apiUrl}/payments`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        network: "arc-testnet",
        asset: this.usdcAddress,
        authorization,
        signature,
        metadata,
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw Object.assign(new Error(`Nanopayments API error: ${res.status} ${text}`), { code: "API" });
    }
    const body = await res.json();
    const payment = { id: body.paymentId, ts: Date.now(), ...body };
    this.payments.push(payment);
    emit({ type: "payment", ...payment, metadata, amountUsdc: formatUsdc(BigInt(authorization.value)) });
    return payment;
  }

  snapshot() {
    return { mode: "live", chainId: this.chainId, usdcAddress: this.usdcAddress, paymentCount: this.payments.length };
  }
}

export function createNanopayments() {
  const chainId = Number(process.env.ARC_CHAIN_ID ?? 5042002);
  const usdcAddress = process.env.ARC_USDC_ADDRESS ?? "0x3600000000000000000000000000000000000000";
  const mode = (process.env.AGENTBAZAAR_MODE ?? "simulator").toLowerCase();

  if (mode === "live") {
    const apiUrl = process.env.CIRCLE_NANOPAYMENTS_URL;
    const apiKey = process.env.CIRCLE_API_KEY;
    if (!apiUrl || !apiKey) {
      console.warn("[nanopayments] live mode requested but credentials missing — falling back to simulator");
    } else {
      return new LiveNanopayments({ chainId, usdcAddress, apiUrl, apiKey });
    }
  }
  return new SimulatorNanopayments({ chainId, usdcAddress });
}

export function formatUsdc(raw) {
  // 6-decimal USDC pretty print.
  const s = raw.toString().padStart(7, "0");
  const whole = s.slice(0, -6);
  const frac = s.slice(-6).replace(/0+$/, "");
  return frac.length ? `${whole}.${frac}` : whole;
}
