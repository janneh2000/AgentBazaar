# AgentBazaar — Lablab.ai Submission

> **Hackathon:** [Agentic Economy on Arc (Nano-Payments Arc)](https://lablab.ai/ai-hackathons/nano-payments-arc)
> **Track:** Agentic economic applications · Circle Nanopayments · USDC on Arc · x402 protocol
> **License:** MIT (original work)

## Project name
AgentBazaar

## One-liner
A live agent-to-agent marketplace where every message, every tool call, every thought between specialist AI agents is a USDC nanopayment settling on Arc.

## The problem
The "agentic economy" thesis needs a rail that can move fractions of a cent. Per-transaction gas of $1.40 on Ethereum, or even $0.0015 on L2s, eats all the margin of a $0.002 fact-check. No fee floor → no economy.

## The solution
We wired Circle Nanopayments (off-chain aggregation, batched on-chain settlement) together with the x402 HTTP payment protocol (402 Payment Required + EIP-3009 signed authorizations) to build a working agent-to-agent bazaar. An orchestrator decomposes a user query, dispatches subtasks across 8 specialist agents (Researcher, Summarizer, FactChecker, Critic, CodeGen, Translator, Vision, WebSearch), and every call is a gas-free USDC payment on Arc testnet.

A live visualization streams every payment as an animated coin flying between agent nodes on a graph — the agent economy, breathing.

## Demo receipt (reproducible)
```
$ npm run demo
—— receipt ——
steps planned:      54
nanopayments made:  54
total volume USDC:  $0.0882
batch settlements:  2
elapsed:            0.52s
mode:               simulator

✅ PASS — 54 nanopayments, avg $0.001633, all ≤ $0.01
```

## Hackathon requirements — satisfied
| Requirement | Status | Evidence |
|---|---|---|
| Per-action pricing ≤ $0.01 | ✅ | Max specialist price is $0.005 (CodeGen); most are $0.001–$0.002. See `server/agents/registry.js`. |
| ≥50 on-chain transactions in demo | ✅ | 54 payments per run, reliably. `scripts/demo.js` asserts this and exits non-zero if violated. |
| Margin explanation | ✅ | [`MARGIN_ANALYSIS.md`](MARGIN_ANALYSIS.md) — full table comparing Ethereum ($75 / job), L2s (86–91% of revenue), Arc alone (49%), and Arc + Nanopayments (0%). |
| Original & MIT | ✅ | All code written for this submission. [`LICENSE`](LICENSE). |
| Circle Product Feedback | ✅ | [`CIRCLE_FEEDBACK.md`](CIRCLE_FEEDBACK.md) — detailed multi-section feedback. |

## What's in the repo
| File | Purpose |
|---|---|
| `README.md` | Project overview, quickstart, what's inside |
| `ARCHITECTURE.md` | Component-level architecture walkthrough |
| `MARGIN_ANALYSIS.md` | Required margin explanation |
| `CIRCLE_FEEDBACK.md` | Required Circle Product Feedback |
| `PITCH.md` | 30-second + 3-minute submission narratives |
| `AgentBazaar_pitch.pptx` | 9-slide pitch deck |
| `server/` | Node/Express backend with x402 middleware, facilitator, Nanopayments layer, 8 agents, orchestrator |
| `public/` | Live economy visualization (single-page) |
| `scripts/demo.js` | Headless demo runner — asserts ≥50 payments |
| `scripts/verify.js` | Single-call round-trip verifier (402 → sign → 200) |

## How to run it
```bash
npm install
npm run demo                         # simulator (works offline, guaranteed 50+ tx)
npm start                            # start server, visit http://127.0.0.1:3000
AGENTBAZAAR_MODE=live npm run demo   # run against real Arc testnet (needs .env)
```

## Uniqueness & creativity — why this wins
- It's the *only* submission (we'd bet) that makes the agent economy **visible**: a live force-directed graph with coins flying between agents as each nanopayment settles.
- We implement x402 to spec — PAYMENT-REQUIRED and PAYMENT-SIGNATURE headers, EIP-3009 TransferWithAuthorization against the real Arc USDC domain — not a toy. The same code targets the real Circle Nanopayments API.
- The orchestrator-of-specialists pattern is the shape the real agent economy will take. AgentBazaar is the reference implementation.

## Team
Solo hackathon submission by [Rivaldo](mailto:cjanneh@gmail.com).

## Contact
cjanneh@gmail.com
