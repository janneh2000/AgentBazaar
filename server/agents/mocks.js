// Deterministic mock outputs for each specialist agent. We intentionally do
// not call an external LLM during the demo — the economic loop is the point,
// and mock outputs keep the 50+ transaction demo bulletproof, fast, and free.
//
// Real-LLM mode can be plugged in by routing through an `llm.js` adapter;
// the agent contracts stay identical.

const SEARCH_HITS = {
  default: [
    { url: "https://example.com/a", title: "Primer on the topic", snippet: "A well-cited overview." },
    { url: "https://example.com/b", title: "Comparative analysis", snippet: "Trade-offs and case studies." },
    { url: "https://example.com/c", title: "Recent developments",  snippet: "2026 momentum and funding." },
  ],
};

export function mockWebsearch({ query }) {
  const hits = SEARCH_HITS.default.map((h) => ({ ...h, query }));
  return { query, hits, count: hits.length };
}

export function mockResearch({ url, query }) {
  return {
    url,
    query,
    facts: [
      `[${url}] introduces the subject with historical context.`,
      `[${url}] identifies key players and the 2026 state of the art.`,
      `[${url}] provides two empirical data points and one counter-example.`,
    ],
    freshness: "2026-Q2",
  };
}

export function mockSummarize({ text, facts }) {
  const items = Array.isArray(facts) ? facts : String(text ?? "").split(/\n+/).filter(Boolean);
  return {
    bullets: items.slice(0, 5).map((f) => `• ${f.replace(/^•\s*/, "")}`),
    length: items.length,
  };
}

export function mockFactCheck({ claim }) {
  const hash = [...claim].reduce((a, c) => (a + c.charCodeAt(0)) | 0, 0);
  const verdicts = ["supported", "supported", "unclear", "contested"];
  return {
    claim,
    verdict: verdicts[Math.abs(hash) % verdicts.length],
    confidence: 0.6 + (Math.abs(hash) % 40) / 100,
    citations: [`https://example.com/check/${Math.abs(hash) % 997}`],
  };
}

export function mockCritique({ item }) {
  const score = 6 + (String(item).length % 4);
  return {
    score,
    rationale: `Rated ${score}/10: covers intent, but could add one counter-example and a 2026 figure.`,
    keep: score >= 7,
  };
}

export function mockCode({ task, language = "javascript" }) {
  const lang = language.toLowerCase();
  const snippet =
    lang === "python"
      ? `def solve():\n    # ${task}\n    return True\n`
      : `function solve() {\n  // ${task}\n  return true;\n}\n`;
  return { task, language: lang, snippet };
}

export function mockTranslate({ text, to = "es" }) {
  const stub = { es: "ES", fr: "FR", de: "DE", ja: "JA" }[to] ?? to.toUpperCase();
  return { to, text, translation: `[${stub}] ${text}` };
}

export function mockVision({ imageUrl }) {
  return {
    imageUrl,
    caption: "A chart comparing usage-based pricing curves of AI API tiers.",
    labels: ["chart", "graph", "line-plot", "pricing"],
  };
}
