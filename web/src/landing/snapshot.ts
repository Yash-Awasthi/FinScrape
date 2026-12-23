// Real rows copied from the production API, shown until the live ones load (the free host
// can take a minute to wake). Dated on the page, so a stale copy never passes as current.

import type { AccuracyLike } from "./rates";

export interface ScoredCall {
  event_id: number;
  timestamp: string;
  verdict: string;
  subject: string;
  tickers: string[];
  ex4: number | null;
  correct4: boolean | null;
}

export const SNAPSHOT_CALLS: ScoredCall[] = [
  {
    event_id: 22734,
    timestamp: "2026-11-01",
    verdict: "PULL_OUT",
    subject: "Iran threatens wider strikes, conditions on Strait of Hormuz reopening",
    tickers: ["RTX", "NOC", "LMT", "XOM", "GD", "CVX"],
    ex4: -3.1098,
    correct4: false,
  },
  {
    event_id: 22730,
    timestamp: "2026-10-31",
    verdict: "PULL_OUT",
    subject: "Intel plunges 30% on weak guidance, triggering $1T semiconductor selloff",
    tickers: ["ARM", "NVDA", "MU", "GOOGL", "AMD", "AVGO", "INTC"],
    ex4: 10.5784,
    correct4: true,
  },
  {
    event_id: 22723,
    timestamp: "2026-10-30",
    verdict: "PULL_OUT",
    subject: "Houthi strikes escalate conflict in Riyadh and Yemen",
    tickers: ["OXY", "LMT", "RTX", "CVX", "XOM"],
    ex4: -2.387,
    correct4: false,
  },
  {
    event_id: 22718,
    timestamp: "2026-10-29",
    verdict: "INVEST",
    subject: "Middle East diplomacy fails to ease oil supply risks",
    tickers: ["XOM", "CVX", "OXY", "COP", "LMT", "RTX", "SLB"],
    ex4: 1.0852,
    correct4: true,
  },
  {
    event_id: 22716,
    timestamp: "2026-10-29",
    verdict: "PULL_OUT",
    subject: "US warns allies of renewed Iran strikes after midterms",
    tickers: ["AP", "XOM", "CVX", "GD", "LMT", "NOC", "RTX"],
    ex4: 2.1715,
    correct4: true,
  },
];

export const SNAPSHOT_ACCURACY: AccuracyLike = {
  scored: 363,
  hit_rate: 0.592,
  sample: "n=363, 54–64%",
  ci95: [0.541, 0.642],
  window: { from: "2026-06-24T17:00:00+00:00", to: "2026-11-01T00:13:34+00:00" },
  vs_spy: {
    d2: { scored: 932, hit_rate: 0.543, sample: "n=932, 51–57%", ci95: [0.511, 0.575] },
    d4: { scored: 932, hit_rate: 0.589, sample: "n=932, 56–62%", ci95: [0.557, 0.62] },
  },
};
