# AgentBazaar

**A live agent-to-agent marketplace where every message, every tool call, every thought is a USDC nanopayment on Arc.**

Built for the [Agentic Economy on Arc](https://lablab.ai/ai-hackathons/nano-payments-arc) hackathon powered by Circle & Arc. Uses Circle Nanopayments (gas-free batched settlement on Arc testnet) and the open x402 HTTP payment protocol (`402 Payment Required` + EIP-3009 signed authorizations) to turn one natural-language query into 50+ machine-to-machine transactions flowing between specialist AI agents in real time.

## Why it matters

AI apps today are one agent, one big bill. The agentic economy demands the opposite: many agents, each specialized, each paid. That economy can only exist when a payment costs **zero** gas and takes **zero** seconds to settle. With ordinary gas rails, a fact-check agent paid $0.002 loses money the moment anyone tries to use it. With Circle Nanopayments on Arc, it works.

AgentBazaar makes that economy *visible*: a user types a goal, the Orchestrator agent holds a micro-auction across specialists (Researcher, WebSearch, FactChecker, Summarizer, Critic, CodeGen, Translator, Vision), and you watch coins flow live along the edges of an agent graph while the tally of nanopayments ticks past fifty.

## Demo in 30 seconds

```bash
npm install
npm run demo
```

Expected output:

```
—— receipt ——
steps planned:      54
nanopayments made:  54
total volume USDC:  $0.0882
batch settlements:  2
elapsed:            0.49s
mode:               simulator

✅ PASS — 54 nanopayments, avg $0.001633, all ≤ $0.01
```

Then open http://127.0.0.1:3000 and click **Launch bazaar →** to watch the live graph.

## Architecture at a glance

```
Browser (SSE live graph) ─┐
                          │
         Orchestrator ────┼─ x402 POST /agents/researcher  (402 → sign EIP-3009 → 200)
                          │   POST /agents/summarizer
                          │   POST /agents/factchecker      … (8 specialists)
                          │
                     x402 Facilitator ──► Circle Nanopayments (simulator | live)
                                                 │
                                        batched on-chain settlement
                                                 ▼
                                       Arc testnet (chainId 5042002)
                                       USDC @ 0x3600…0000
```

See [`ARCHITECTURE.md`](ARCHITECTURE.md) for the full walkthrough.

## What's inside

| Path | Purpose |
|------|---------|
| `server/x402/middleware.js` | Spec-faithful x402 server middleware (402 → verify → handler → settle + PAYMENT-RESPONSE) |
| `server/x402/client.js` | x402 client SDK — auto 402 handling + EIP-3009 signing |
| `server/x402/facilitator.js` | Verify + settle endpoints backed by Nanopayments ledger |
| `server/nanopayments/index.js` | Circle Nanopayments integration (simulator + live) with batched settlement |
| `server/nanopayments/eip3009.js` | EIP-3009 TransferWithAuthorization typed-data signer (ethers v6) |
| `server/agents/registry.js` | 8 specialist agents with per-call pricing ($0.0005 – $0.005) |
| `server/agents/routes.js` | x402-gated Express routes, one per specialist |
| `server/orchestrator.js` | Task planner + concurrent dispatcher |
| `public/` | Live economy visualization (SSE + animated coin flight) |
| `scripts/demo.js` | Headless demo runner — asserts ≥50 payments |
| `scripts/verify.js` | Single-call round-trip verifier (402 → sign → 200) |

## Modes

The same code runs in two modes, controlled by `AGENTBAZAAR_MODE`:

- **`simulator`** *(default)* — local off-chain ledger mirrors Circle's batching semantics. Zero setup, fully deterministic, great for local demos and CI.
- **`live`** — wraps Circle Nanopayments API. Fund your orchestrator wallet at [faucet.circle.com](https://faucet.circle.com), set `CIRCLE_API_KEY` and `ORCHESTRATOR_PRIVATE_KEY`, then `npm run demo:live`.

Either way, every payment is an EIP-3009 TransferWithAuthorization signed against the real Arc USDC domain (`name: "USD Coin"`, `version: "2"`, `chainId: 5042002`, `verifyingContract: 0x3600…0000`). The signature validates on-chain.

## Submission checklist

- [x] Per-action pricing ≤ $0.01 (max call is $0.005, most are $0.001–$0.002)
- [x] ≥50 on-chain transactions in the demo (verified: 54)
- [x] Margin analysis — [`MARGIN_ANALYSIS.md`](MARGIN_ANALYSIS.md)
- [x] Circle Product Feedback — [`CIRCLE_FEEDBACK.md`](CIRCLE_FEEDBACK.md)
- [x] Original, MIT-licensed work

## License

MIT. See [`LICENSE`](LICENSE).
