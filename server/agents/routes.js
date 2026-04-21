// Express routes for every specialist agent. Each is gated by the x402
// middleware with its own per-call price. When a paid request arrives the
// handler emits a `task_started` event, produces a (mock) output, and the
// middleware's post-hook emits `task_completed` + settles the payment.

import { Router } from "express";
import { AGENTS } from "./registry.js";
import { paymentRequired } from "../x402/middleware.js";
import { emit } from "../events.js";
import {
  mockWebsearch, mockResearch, mockSummarize, mockFactCheck,
  mockCritique, mockCode, mockTranslate, mockVision,
} from "./mocks.js";

export function buildAgentRoutes({ facilitator, usdcAddress }) {
  const router = Router();

  const gate = (agent) =>
    paymentRequired({
      facilitator,
      requirements: {
        scheme: "exact",
        network: "arc-testnet",
        asset: usdcAddress,
        maxAmountRequired: agent.price,
        payTo: agent.wallet.address,
        description: `Per-call fee for ${agent.name} (${agent.emoji})`,
        extra: { agent: agent.id },
      },
    });

  const handle = (agentId, work) => async (req, res) => {
    const agent = AGENTS[agentId];
    const input = req.body ?? {};
    const taskId = req.header("x-task-id") ?? `t-${Date.now()}`;
    emit({ type: "task_started", agent: agent.id, taskId, input });
    res.locals.paymentMetadata = { agent: agent.id, task: input, taskId };
    const output = work(input);
    res.json({ agent: agent.id, taskId, output });
  };

  router.post("/websearch",   gate(AGENTS.websearch),   handle("websearch",   mockWebsearch));
  router.post("/researcher",  gate(AGENTS.researcher),  handle("researcher",  mockResearch));
  router.post("/summarizer",  gate(AGENTS.summarizer),  handle("summarizer",  mockSummarize));
  router.post("/factchecker", gate(AGENTS.factchecker), handle("factchecker", mockFactCheck));
  router.post("/critic",      gate(AGENTS.critic),      handle("critic",      mockCritique));
  router.post("/codegen",     gate(AGENTS.codegen),     handle("codegen",     mockCode));
  router.post("/translator",  gate(AGENTS.translator),  handle("translator",  mockTranslate));
  router.post("/vision",      gate(AGENTS.vision),      handle("vision",      mockVision));

  return router;
}
