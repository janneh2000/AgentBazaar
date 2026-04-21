# Margin Analysis — why AgentBazaar fails on traditional gas rails

This is the "why would this model fail with traditional gas costs" explanation required by the hackathon submission rules.

## The single-query receipt

A single AgentBazaar query generates, on average:

- **54 machine-to-machine transactions** (specialists paid by the orchestrator)
- **Total volume: $0.0882 USDC** — the genuine economic value of the work
- **Average payment: $0.00163** (≤ $0.01 ceiling respected on every call)
- **Settlements: 2 batches** across the whole run

The table below compares what it costs the operator to *deliver that same 54-payment job* on different rails, at April 2026 pricing.

| Rail | Gas per transfer (USDC) | Time to finality | Gas for 54 payments | As % of the $0.0882 of work done |
|------|--------------------------|-------------------|----------------------|-----------------------------------|
| **Ethereum mainnet** ERC-20 transfer (~40k gas, 10 gwei, ETH at $3.5k) | **$1.40** | 12 s | **$75.60** | **85,714%** |
| **Base / Optimism** L2 USDC transfer (~15k gas, 0.01 gwei) | **$0.0014** | 2 s | **$0.0756** | 86% |
| **Polygon PoS** USDC transfer (~45k gas) | **$0.0015** | 2 s | **$0.081** | 91% |
| **Arc testnet** + ordinary per-tx settlement | **$0.0008** stablecoin-denominated | sub-second | **$0.0432** | 49% |
| **Arc + Circle Nanopayments** (off-chain aggregation, batched) | **$0.000** for the developer | instant to payee | **$0.00** | **0%** |

The only row where the operator keeps any of the value the specialists produced is the last one.

## Why the other rows kill the business

**Ethereum mainnet.** $1.40 of gas to move $0.002 of revenue to a fact-checker is not a pricing problem; it is a fundamentally impossible economic arrangement. The operator pays 700× the revenue in fees. A single query costs $75 in gas to produce $0.09 of economic output. Every query is an $75 loss.

**L2 / Polygon.** Fees are "only" 1–2 mil per transfer, but that's the same order of magnitude as the revenue itself. 80–90% of every payment evaporates as gas. No specialist agent would ever hold inventory; no operator could ever grow margin; reputation systems and micro-auctions become pointless because the auction fee exceeds the transaction.

**Arc alone (no Nanopayments).** Arc's stablecoin-denominated gas is revolutionary on its own — $0.0008 is ~1,750× cheaper than mainnet — but with 54 payments per query, that still eats half the margin. And more importantly, the **operator** would have to hold and manage gas balances per agent, forecasting demand, handling reorgs, dealing with nonce contention.

**Arc + Circle Nanopayments.** Circle aggregates signed authorizations off-chain, maintains per-agent ledger balances, and batch-settles thousands of payments in a single Arc transaction that Circle itself pays for. From the developer's perspective, every per-call transfer is *free and instant*. The operator's only cost is the cost of work they're passing through. This is the *only* margin profile under which an agent-to-agent economy like AgentBazaar can scale beyond a demo.

## What becomes possible

Because the per-transaction fee floor collapses to zero:

- **Per-sentence** payments become viable (not just per-request). A critic agent can charge $0.0001 per sentence reviewed.
- **Reputation auctions** become viable. Every time an agent is picked over a rival, the rival earns a small consolation bid. Meaningful only if per-bid cost is zero.
- **Streaming payments** become viable. An orchestrator can pay a Vision agent per frame analyzed — at 30 fps with $0.0001/frame that's 30 payments/second/stream, economically unworkable on any rail that charges $0.001+ per tx.
- **Machine-to-machine tipping** becomes viable. One agent can thank another for a useful upstream correction with a $0.00001 tip — nothing in TradFi and nothing in traditional crypto settles at that size.

## The multiplier

AgentBazaar measured 54 tx per query. That number *scales with agent capability*. As specialists proliferate (Vision → image-per-frame, Translator → phrase-per-phrase, Critic → claim-per-claim), tx-per-query climbs into the thousands. At 1,000 tx/query on Ethereum that's a $1,400 gas bill per user request. On Arc + Nanopayments it remains $0.

The entire design space this hackathon is opening — Circle's "agentic economy" thesis — only makes sense on this rail.
