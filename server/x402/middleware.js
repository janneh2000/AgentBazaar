// x402 server middleware.
//
// Implements Coinbase's x402 protocol (spec: github.com/coinbase/x402):
//
//   1. Request arrives without PAYMENT-SIGNATURE → respond 402 with
//      PAYMENT-REQUIRED (base64(JSON(PaymentRequirements[])))
//   2. Client re-requests with PAYMENT-SIGNATURE (base64(JSON(PaymentPayload)))
//   3. Middleware hands the payload to the facilitator's /verify
//   4. On verify success, request proceeds to handler, then /settle is called
//      and a PAYMENT-RESPONSE header is attached to the 200.
//
// Scheme supported: "exact" — transfer a specific USDC amount.
// Network: "arc-testnet" (5042002) with USDC at 0x36..00.

import { emit } from "../events.js";

const b64e = (o) => Buffer.from(JSON.stringify(o)).toString("base64");
const b64d = (s) => JSON.parse(Buffer.from(s, "base64").toString("utf8"));

/**
 * @param {object} cfg
 * @param {object} cfg.facilitator   has verify() and settle() methods
 * @param {object} cfg.requirements  PaymentRequirements for this route
 *   { scheme, network, asset, maxAmountRequired (bigint|string), payTo, description, mimeType }
 */
export function paymentRequired({ facilitator, requirements }) {
  return async function (req, res, next) {
    const sigHeader = req.header("PAYMENT-SIGNATURE") || req.header("x-payment-signature");

    if (!sigHeader) {
      const reqs = [{
        scheme: requirements.scheme ?? "exact",
        network: requirements.network ?? "arc-testnet",
        asset: requirements.asset,
        maxAmountRequired: requirements.maxAmountRequired.toString(),
        payTo: requirements.payTo,
        description: requirements.description ?? "",
        mimeType: requirements.mimeType ?? "application/json",
        resource: `${req.protocol}://${req.get("host")}${req.originalUrl}`,
        extra: requirements.extra ?? {},
      }];
      res.setHeader("PAYMENT-REQUIRED", b64e(reqs));
      res.status(402).json({ error: "payment_required", accepts: reqs });
      return;
    }

    let payload;
    try { payload = b64d(sigHeader); }
    catch { res.status(400).json({ error: "malformed_payment_signature" }); return; }

    // Verify signature + amount + temporal validity.
    let verification;
    try { verification = await facilitator.verify({ payload, requirements }); }
    catch (e) { res.status(402).json({ error: "verify_failed", reason: e.message }); return; }

    if (!verification.ok) {
      res.status(402).json({ error: "verify_failed", reason: verification.reason });
      return;
    }

    // Attach verified payment to the request so the handler can read metadata.
    req.payment = { payload, requirements, verification };

    // Hook response to call /settle after the handler finishes.
    const originalJson = res.json.bind(res);
    res.json = async (body) => {
      try {
        const settlement = await facilitator.settle({
          payload,
          requirements,
          verification,
          metadata: res.locals.paymentMetadata ?? {},
        });
        res.setHeader("PAYMENT-RESPONSE", b64e(settlement));
        emit({
          type: "task_completed",
          agent: requirements.extra?.agent,
          task: res.locals.paymentMetadata?.task,
          paymentId: settlement.paymentId,
          amountUsdc: settlement.amountUsdc,
        });
      } catch (e) {
        // Settlement failure: service the request but flag the failure.
        res.setHeader("PAYMENT-RESPONSE", b64e({ error: "settle_failed", reason: e.message }));
      }
      return originalJson(body);
    };

    next();
  };
}
