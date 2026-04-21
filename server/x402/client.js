// x402 client — a tiny SDK that wraps `fetch` with automatic 402 handling.
// Any agent (or user) can call a x402-gated resource and the client will:
//   1. Issue the initial request.
//   2. On 402, parse PAYMENT-REQUIRED, select the cheapest acceptable
//      requirement, sign an EIP-3009 authorization paying the required amount.
//   3. Retry with PAYMENT-SIGNATURE attached.
//   4. Return the response along with the settled PAYMENT-RESPONSE metadata.

import { signTransferWithAuthorization, newNonce } from "../nanopayments/eip3009.js";

const b64e = (o) => Buffer.from(JSON.stringify(o)).toString("base64");
const b64d = (s) => JSON.parse(Buffer.from(s, "base64").toString("utf8"));

export function createX402Client({ wallet, chainId, usdcAddress, maxPerCallUsdc = 10_000n /* 0.01 USDC */ }) {
  async function call(url, { method = "GET", headers = {}, body, metadata } = {}) {
    const init = {
      method,
      headers: {
        "Content-Type": body ? "application/json" : undefined,
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    };
    // 1. First attempt — expect 402.
    let res = await fetch(url, init);
    if (res.status !== 402) {
      return { response: res, body: await res.json(), payment: null };
    }

    // 2. Read requirements.
    const required = res.headers.get("PAYMENT-REQUIRED");
    if (!required) throw new Error("402 without PAYMENT-REQUIRED header");
    const reqs = b64d(required);

    // Choose the first requirement whose scheme/network we know.
    const chosen = reqs.find(
      (r) => (r.scheme === "exact") && (r.network === "arc-testnet")
    );
    if (!chosen) throw new Error("no supported payment requirement");

    const value = BigInt(chosen.maxAmountRequired);
    if (value > maxPerCallUsdc) {
      throw new Error(`required ${value} exceeds client cap ${maxPerCallUsdc}`);
    }

    // 3. Build + sign EIP-3009 authorization.
    const now = Math.floor(Date.now() / 1000);
    const params = {
      from: wallet.address,
      to: chosen.payTo,
      value,
      validAfter: 0,
      validBefore: now + 300,
      nonce: newNonce(),
      chainId,
      usdcAddress,
    };
    const signed = await signTransferWithAuthorization(wallet, params);

    const paymentPayload = {
      x402Version: 1,
      scheme: "exact",
      network: "arc-testnet",
      asset: usdcAddress,
      payload: { authorization: signed.authorization, signature: signed.signature },
      metadata: metadata ?? {},
    };
    init.headers = {
      ...init.headers,
      "PAYMENT-SIGNATURE": b64e(paymentPayload),
    };

    // 4. Retry.
    res = await fetch(url, init);
    const rbody = await res.json();
    const settlementHeader = res.headers.get("PAYMENT-RESPONSE");
    const settlement = settlementHeader ? b64d(settlementHeader) : null;
    return { response: res, body: rbody, payment: settlement };
  }
  return { call };
}
