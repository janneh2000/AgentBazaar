// Orchestrator agent. Takes a user goal, plans a task graph, dispatches each
// step as a paid call through the x402 client, aggregates results.
//
// The planner is deterministic for demo reproducibility — it expands the
// goal into a ~60-transaction job covering every specialist.

import { createX402Client } from "./x402/client.js";
import { AGENTS, ORCHESTRATOR } from "./agents/registry.js";
import { emit } from "./events.js";

export function createOrchestrator({ baseUrl, chainId, usdcAddress }) {
  const client = createX402Client({
    wallet: ORCHESTRATOR.wallet,
    chainId,
    usdcAddress,
    maxPerCallUsdc: 10_000n, // $0.01 hard cap per call, per hackathon requirement
  });

  function plan(goal) {
    // Deterministic, rich plan that always produces >50 sub-tasks for any goal.
    const topics = splitTopics(goal);
    const aspects = ["context", "trade-offs", "leaders", "benchmarks", "risks"];
    while (topics.length < 4) topics.push(`${goal} — ${aspects[topics.length]}`);

    const steps = [];
    const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);
    let i = 0;

    for (const topic of topics) {
      // 1 web search
      steps.push({ id: ++i, agent: "websearch", input: { query: topic } });
      // 3 researcher + 1 summarizer per hit (= 6 steps)
      for (let h = 0; h < 3; h++) {
        steps.push({ id: ++i, agent: "researcher", input: { url: `https://example.com/${slug(topic)}/${h}`, query: topic } });
        steps.push({ id: ++i, agent: "summarizer", input: { text: `Notes from hit ${h} of ${topic}` } });
      }
      // 3 fact checks per topic
      for (let c = 0; c < 3; c++)
        steps.push({ id: ++i, agent: "factchecker", input: { claim: `Claim ${c + 1} about ${topic}` } });
      // 1 critic
      steps.push({ id: ++i, agent: "critic", input: { item: `Topic coverage for ${topic}` } });
    }
    // per topic = 1 + 6 + 3 + 1 = 11 steps → ≥44 for 4 topics

    // Localization pass
    for (const lang of ["es", "fr", "ja", "de"])
      steps.push({ id: ++i, agent: "translator", input: { text: "Final summary", to: lang } });

    // Two code examples + two vision passes
    steps.push({ id: ++i, agent: "codegen", input: { task: `Example implementation for ${goal}`, language: "python" } });
    steps.push({ id: ++i, agent: "codegen", input: { task: `Example implementation for ${goal}`, language: "javascript" } });
    steps.push({ id: ++i, agent: "vision",  input: { imageUrl: "https://example.com/chart.png" } });
    steps.push({ id: ++i, agent: "vision",  input: { imageUrl: "https://example.com/diagram.png" } });

    // Final synthesis + critic
    steps.push({ id: ++i, agent: "summarizer", input: { text: "Final synthesis" } });
    steps.push({ id: ++i, agent: "critic",     input: { item: `Full answer for: ${goal}` } });

    return steps;
  }

  async function run(goal, { concurrency = 6 } = {}) {
    const startedAt = Date.now();
    const steps = plan(goal);
    emit({ type: "plan", goal, stepCount: steps.length });

    const results = [];
    let cursor = 0;
    async function worker() {
      while (cursor < steps.length) {
        const step = steps[cursor++];
        const agent = AGENTS[step.agent];
        const url = `${baseUrl}/agents/${agent.id}`;
        const metadata = { task: step.input, stepId: step.id, agent: agent.id };
        emit({ type: "dispatch", stepId: step.id, agent: agent.id });
        try {
          const { body, payment } = await client.call(url, {
            method: "POST",
            body: step.input,
            headers: { "x-task-id": String(step.id) },
            metadata,
          });
          results.push({ step, body, payment });
        } catch (e) {
          emit({ type: "dispatch_error", stepId: step.id, agent: agent.id, error: e.message });
        }
      }
    }

    await Promise.all(Array.from({ length: concurrency }, worker));

    const elapsed = Date.now() - startedAt;
    const answer = synthesize(goal, results);
    emit({ type: "answer", goal, elapsedMs: elapsed, stepCount: steps.length });
    return { goal, answer, steps: steps.length, results, elapsedMs: elapsed };
  }

  return { run, plan };
}

function splitTopics(goal) {
  // Very simple: split on "and"/"," or treat the whole goal as one topic.
  const parts = goal.split(/,| and /i).map((s) => s.trim()).filter(Boolean);
  return parts.length ? parts.slice(0, 4) : [goal];
}

function synthesize(goal, results) {
  const bullets = results
    .filter((r) => r.step.agent === "summarizer")
    .flatMap((r) => r.body?.output?.bullets ?? []);
  return {
    goal,
    highlights: bullets.slice(0, 6),
    verdict: "Synthesized from ${results.length} paid sub-tasks across the bazaar."
      .replace("${results.length}", results.length),
  };
}
