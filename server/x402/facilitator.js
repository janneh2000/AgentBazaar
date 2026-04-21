// x402 facilitator — verify() and settle() endpoints, backed by the
// Circle Nanopayments module. The facilitator is the piece that knows
// "how to verify a signature" and "how to actually move the money". In
// production these would be separate services; here they share an in-process
// Nanopayments ledger for a self-contained demo.

import { recoverSigner } from "../nanopayments/eip3009.js";
import { formatUsdc } from "../nanopayments/index.js";

export function createFacilitator({ nanopayments, chainId, usdcAddress }) {
  return {
    /**
     * Verify a client PaymentPayload against the server's PaymentRequirements.
     * Does NOT mutate ledger state.
     */
    async verify({ payload, requirements }) {
      if (payload.scheme !== (requirements.scheme ?? "exact")) {
        return { ok: false, reason: "scheme_mismatch" };
      }
      if (payload.network !== (requirements.network ?? "arc-testnet")) {
        return { ok: false, reason: "network_mismatch" };
      }
      if (payload.asset.toLowerCase() !== requirements.asset.toLowerCase()) {
        return { ok: false, reason: "asset_mismatch" };
      }

      const auth = payload.payload?.authorization;
      const sig = payload.payload?.signature;
      if (!auth || !sig) return { ok: false, reason: "missing_authorization" };

      if (auth.to.toLowerCase() !== requirements.payTo.toLowerCase()) {
        return { ok: false, reason: "payTo_mismatch" };
      }

      const max = BigInt(requirements.maxAmountRequired);
      const value = BigInt(auth.value);
      if (value > max)   return { ok: false, reason: "amount_exceeds_max" };
      if (value === 0n)  return { ok: false, reason: "amount_zero" };

      const now = Math.floor(Date.now() / 1000);
      if (now < Number(auth.validAfter))  return { ok: false, reason: "not_yet_valid" };
      if (now > Number(auth.validBefore)) return { ok: false, reason: "expired" };

      let signer;
      try {
        signer = recoverSigner({ authorization: auth, signature: sig, chainId, usdcAddress });
      } catch (e) {
        return { ok: false, reason: "bad_signature" };
      }
      if (signer.toLowerCase() !== auth.from.toLowerCase()) {
        return { ok: false, reason: "signer_mismatch" };
      }

      return { ok: true, signer };
    },

    /**
     * Settle a verified payment through the Nanopayments layer.
     * Returns a response fit for the PAYMENT-RESPONSE header.
     */
    async settle({ payload, requirements, metadata }) {
      const auth = payload.payload.authorization;
      const sig  = payload.payload.signature;
      const { paymentId } = await nanopayments.authorizePayment({
        authorization: auth,
        signature: sig,
        metadata,
      });
      return {
        paymentId,
        scheme: payload.scheme,
        network: payload.network,
        asset: payload.asset,
        amountUsdc: formatUsdc(BigInt(auth.value)),
        amountRaw: auth.value.toString(),
        batched: true,
      };
    },
  };
}
