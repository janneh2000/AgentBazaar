# AgentBazaar — Architecture

> A live agent-to-agent marketplace where every message, every tool call, every thought is a nanopayment in USDC on Arc.

## The core insight

Today's AI apps are monolithic: one agent, one LLM call, one invoice at the end. The *agentic economy* demanded by Circle and Arc needs something different — **many agents, each specialized, each getting paid, transacting in real time**. That economy cannot exist on traditional rails. At $0.10 of gas per transfer, paying a fact-checker $0.002 makes no sense. With Circle Nanopayments on Arc, it does.

AgentBazaar is that economy made visible. A user types one natural-language query. The bazaar wakes up. An Orchestrator agent decomposes the goal, holds a micro-auction across specialist agents, routes subtasks, and every exchange of value is a real nanopayment settling on Arc. By the time an answer comes back, 50–150 nanopayments have flowed between agents — the kind of high-frequency, sub-cent, machine-to-machine commerce that simply did not exist before.

## System components

```
┌─────────────┐      ┌──────────────────┐      ┌─────────────────────────┐
│   Browser   │◀────▶│  Orchestrator    │◀────▶│  Specialist Agents (n)  │
│  (live viz) │ SSE  │  (planner +      │ x402 │  Researcher, Critic,    │
└─────────────┘      │   dispatcher)    │      │  CodeGen, Summarizer,   │
                     └──────────────────┘      │  FactChecker, Vision,   │
                              │                │  Translator, WebSearch  │
                              │                └─────────────────────────┘
                              ▼                             │
                     ┌──────────────────┐                   │
                     │  x402 Facilitator│◀──────────────────┘
                     │  /verify /settle │        EIP-3009
                     └──────────────────┘        signed auths
                              │
                              ▼
                     ┌──────────────────┐
                     │ Circle Nano-     │
                     │ payments API     │──► batched settlement ──► Arc testnet USDC
                     └──────────────────┘
```

### 1. Orchestrator Agent (`server/orchestrator.js`)

- Receives a natural-language goal from the user.
- Runs a lightweight planner that emits a typed task graph: `{ type, agent, input, maxSpend }`.
- Dispatches tasks concurrently to specialist agents via `x402Client.fetch(...)`.
- Aggregates and streams results back.

### 2. Specialist Agents (`server/agents/*.js`)

Each agent is a single Express route gated by the x402 middleware. Per-call prices (in USDC):

| Agent         | Price    | Role                                         |
|---------------|----------|----------------------------------------------|
| WebSearch     | $0.0005  | Query the open web, return top hits          |
| Researcher    | $0.002   | Deep-read a hit, extract facts               |
| Summarizer    | $0.001   | Compress content to bullets                  |
| FactChecker   | $0.0015  | Verify a claim against sources               |
| Critic        | $0.002   | Rate another agent's output; reputation hook |
| CodeGen       | $0.005   | Generate a code snippet                      |
| Translator    | $0.0008  | Translate between languages                  |
| Vision        | $0.004   | Describe / classify images                   |

Each is deliberately cheap enough that *every* step of a complex task gets its own nanopayment.

### 3. x402 layer (`server/x402/*.js`)

A minimal, spec-faithful implementation of Coinbase's x402 protocol:

- **Server middleware**: returns `402 Payment Required` with a `PAYMENT-REQUIRED` header (base64 JSON of `PaymentRequirements`) when no valid `PAYMENT-SIGNATURE` is present; verifies signatures locally or via the facilitator's `/verify`; after delivering work, calls `/settle` and appends a `PAYMENT-RESPONSE` header.
- **Client SDK**: wraps `fetch` so the orchestrator doesn't have to know the flow. On a 402, it extracts requirements, signs an EIP-3009 `TransferWithAuthorization` over USDC on Arc, retries.
- **Facilitator**: pluggable. Default is a local "BatchFacilitator" that mirrors Circle Nanopayments' off-chain aggregation + batched on-chain settlement. A `--live` flag swaps in the real Circle Nanopayments endpoint and Arc testnet RPC.

### 4. Circle Nanopayments module (`server/nanopayments/*.js`)

- Wraps the Nanopayments API contract (deposit, authorize, settle, batch).
- Maintains each agent's *off-chain ledger balance*.
- Periodically (every N payments or T seconds) emits a single on-chain settlement to Arc, keeping gas-per-payment at zero for the developer.
- EIP-3009 signing is isolated in `eip3009.js` so we can swap between real wallet and in-memory test wallets.

### 5. Live economy visualization (`public/`)

Single-page app served by Express. Subscribes to a Server-Sent Events stream and renders:

- A force-directed graph of agents with animated coins flowing between them on every payment.
- A ticker of every nanopayment: `[time] [from] → [to] [amount] [task]`.
- Per-agent earnings leaderboard, updated in real time.
- Running counters: total tx, total spent, avg $/tx, time-to-answer.

Judges see the agent economy *breathing* during the demo.

## Data model

```
Payment {
  id: uuid,
  from: agentId,      // payer
  to:   agentId,      // payee
  amount: bigint,     // 6-decimal USDC
  scheme: 'exact',
  network: 'arc-testnet',
  asset: '0x3600000000000000000000000000000000000000', // USDC system contract
  nonce: bytes32,
  validAfter, validBefore,
  signature: 0x...    // EIP-3009
  settlementBatchId?: string
  txHash?: 0x...      // emitted after batched on-chain settlement
}
```

## Why this architecture wins

- **Real protocol, not a toy.** The x402 flow, EIP-3009 signatures, Arc chainId (5042002), and USDC system-contract address (0x3600…0000) are implemented to spec. Flip one env var and the same code runs against Circle's public testnet.
- **50+ tx guaranteed.** A single 4-topic research query generates >60 payments. Our bundled demo script is deterministic.
- **Margin story is concrete.** `MARGIN_ANALYSIS.md` does the math: at $0.10 gas per transfer, one query costs the orchestrator $6+ in gas on top of $0.15 in agent fees. With Nanopayments, gas per transfer is $0.
- **Visible economy.** The live graph makes a latent abstraction concrete for judges in ten seconds.
