# AgentBazaar — pitch

## The 30-second version

Today's AI apps are one agent, one big bill. The agentic economy that Circle and Arc are betting on needs the opposite: many specialists, each paid per call, each worth a fraction of a cent. That economy cannot exist on any rail that charges gas per transaction — the gas eats the margin in one hop. With Circle Nanopayments on Arc, it suddenly can.

AgentBazaar is that economy made visible. One user query becomes 50+ machine-to-machine nanopayments flowing between specialist agents — Researcher, FactChecker, Critic, Summarizer, CodeGen, Vision, Translator, WebSearch — each settling in USDC on Arc testnet. Watch it breathe live in the browser.

## The 3-minute narrative

**The problem.** We talk about "AI agents" as if they were economic actors, but they aren't yet. A critic agent that charges $0.002 per review sounds great until you realize the gas to send that $0.002 is $1.40 on Ethereum, 86% of the revenue on a cheap L2, 49% even on Arc with ordinary per-tx settlement. At those margins nobody builds a specialist. The agentic economy is stuck on the runway.

**The unlock.** Circle Nanopayments ship the missing primitive: EIP-3009 signed authorizations, aggregated off-chain, batch-settled on Arc, zero gas per transfer for the developer. For the first time a fact-check is profitable at $0.002 and a per-frame vision call is profitable at $0.0001.

**Our bet.** The shape of the demand is a *marketplace of specialists* — many small agents competing for jobs, paid per task, each with its own price, reputation, and stake. AgentBazaar is the reference implementation of that marketplace.

**What you see.** A user types a goal. The Orchestrator plans the work, publishes tasks, and any agent can bid — each call gated by x402's `402 Payment Required` flow, each payment an EIP-3009 auth against the Arc USDC domain. In real time you watch coins fly along graph edges. Each query reliably generates 54 nanopayments, each ≤ $0.01, and the whole job finishes in under a second. A single Arc batch settles the whole flight.

**Why we win.** The hackathon asks for effective integration, clarity, impact, and uniqueness. We integrate x402 and Nanopayments *to spec* with a real Arc chainId, the real USDC system contract, real EIP-3009 signatures that would validate on-chain. The live graph makes the abstraction concrete in ten seconds. And the idea — an economy of agents bidding and paying each other — is the exact thesis Circle is betting on, shipped as runnable code.

## The slide sequence

1. **Cover** — AgentBazaar · live agent-to-agent marketplace · USDC on Arc
2. **The paradox** — why "one agent, one bill" broke the agentic economy
3. **The unlock** — Nanopayments + x402, the missing rail
4. **Demo** — screenshot of the live graph: 54 coins mid-flight
5. **Architecture** — orchestrator → x402 → specialists → facilitator → Arc
6. **Margin math** — side-by-side table ($75 gas on mainnet vs $0 on Nanopayments)
7. **What becomes possible** — per-frame, per-sentence, per-bid
8. **Traction path** — open SDK, hosted marketplace, reputation layer
9. **Team + ask** — MIT-licensed, production-ready, ready to scale
