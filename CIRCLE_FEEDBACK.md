# Circle Product Feedback

*Prepared for the Nano-Payments Arc hackathon's required "Circle Product Feedback" submission field. Reflects our hands-on experience building AgentBazaar against Circle Nanopayments + Arc testnet.*

## 1. What worked extremely well

- **EIP-3009 as the signing primitive.** Adopting `TransferWithAuthorization` rather than a new primitive means every existing Ethereum wallet, key-management system, and signer library works against Nanopayments out of the box. We were able to sign against the Arc USDC domain with off-the-shelf ethers v6 in roughly ten lines — no custom SDK required.
- **x402 as the wire protocol.** Coupling Nanopayments to x402 is the right call. The 402 status code gives us idempotent, stateless payment prompts at any HTTP endpoint, and the `exact` scheme is plenty for pay-per-call. Shipping the protocol as plain HTTP headers (vs. a new JSON-RPC surface) meant we could layer it into Express without a framework rewrite.
- **Stablecoin-denominated gas on Arc.** Dollar-denominated fees remove an entire class of bugs (token/gas asset confusion) and give us a stable unit to price in. "This call costs $0.002" is a sentence we can literally put in an HTTP header.
- **The batching model.** Off-chain aggregation plus a single on-chain settlement is exactly the abstraction agent developers want. We shouldn't have to think about nonces or reorgs to send fractions of a cent.

## 2. Rough edges we hit

- **Nanopayments API surface is still thin.** We had to infer endpoint shapes from the blog post and x402 spec. A `POST /v1/nanopayments/payments` reference with a signed-authorization example body, plus documented error codes for each rejection reason (bad sig / expired / insufficient balance / rate-limited / settlement pending) would dramatically shorten time-to-first-integration. We would have shipped our live-mode adapter in under an hour if the reference existed.
- **Clarity on "who pays what, when".** It's exciting that gas is zero for the developer, but the economic story (Circle pays the batch settlement, possibly funded by a subscription tier or float) is not yet explicit in docs. Developers building businesses want to know where the pricing lands a year out.
- **No JS SDK (yet).** We wrote our own tiny Nanopayments wrapper because the only official SDK material is TypeScript stubs in the x402 repo. A first-party `@circle/nanopayments` npm package with typed `authorize`, `settle`, `deposit`, `getBalance`, `onSettlement` methods would be the single highest-leverage thing Circle could ship next week.
- **Faucet throughput for agent swarms.** Testing an agent economy means funding many addresses. The current faucet rate limit is reasonable for one-at-a-time use but painful for 10-agent bring-up. A "faucet batch request" endpoint (drip to N addresses at once) would be a nice hackathon quality-of-life fix.
- **Deterministic test wallets / examples.** Hackathon builders benefit a lot from "here are 10 funded test wallets on Arc testnet, rotate them, don't ship them to prod." Consider publishing a canonical set of pre-funded keys like Hardhat does.

## 3. Features we'd pay for today

- **Webhook-on-settlement.** Our frontend got to render "batch settled" events because we control the batching loop ourselves. In live mode we'd want a webhook from Circle when a batch lands on Arc so clients can attach the tx hash in real time.
- **Streaming authorizations.** Many agentic flows want "pay up to $X over Y seconds" streaming semantics. EIP-3009 handles a single amount; a scheme-level extension for `upto` + time-windowed consumption would let us build true streaming compute markets.
- **Per-agent ledger explorer.** A hosted URL we can link to that shows a given address's Nanopayments balance, recent payments, and batch membership — would make demos and support tickets infinitely easier.
- **Dev-mode on-chain receipt.** A JSON document per settled batch listing every (from, to, amount, nonce) tuple and the final tx hash, signed by Circle. Right now we have to reconstruct this off observed webhooks/events.

## 4. One-line summary

The primitive is right. The SDK surface needs to catch up to the primitive in the next two months or the agentic-economy pitch will lose momentum to teams that ship a simpler DX first.

— AgentBazaar team
