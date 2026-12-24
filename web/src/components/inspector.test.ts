import { afterEach, expect, it, vi } from "vite-plus/test";

import { api, type AIAnalysis, type EventOut } from "../api";
import { Inspector } from "./inspector";

const EVENT = {
  id: 7,
  subject: "Strait closed",
  event_type: "geopolitical",
  verdict: "OBSERVE",
  impact_direction: "neutral",
  signal_score: 0,
  confidence: 0.5,
  reasoning: "",
  magnitude: "medium",
  novelty: "standard",
  actionability: "medium",
  sector_impact: "energy",
  tickers: [],
  sources: [],
  articles: [],
  affected_entities: [],
  second_order_effects: [],
  key_metrics: {},
  timestamp: "2026-12-24T00:00:00Z",
  created_at: "2026-12-24T00:00:00Z",
} as unknown as EventOut;

async function explain(answer: Partial<AIAnalysis>): Promise<string> {
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
  vi.spyOn(api, "analyze").mockResolvedValue({
    summary: "stored",
    ticker_impacts: [],
    verdict_reason: "",
    ...answer,
  });
  const inspector = new Inspector(() => {});
  inspector.show(EVENT);
  inspector.el.querySelector<HTMLButtonElement>(".ai-btn")!.click();
  await new Promise((r) => setTimeout(r, 0));
  return inspector.el.querySelector(".ai-out")!.textContent!;
}

afterEach(() => vi.restoreAllMocks());

it("says AI calls are turned off when the server has them off", async () => {
  expect(await explain({ heuristic: true, disabled: true })).toContain("AI calls are turned off");
});

it("keeps the try-again message for a model that is only busy", async () => {
  expect(await explain({ heuristic: true })).toContain("No model is available right now");
});
