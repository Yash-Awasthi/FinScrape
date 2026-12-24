// Typed REST client. Shapes mirror the FastAPI contract in server/schemas.py.

import { cssVar } from "./tokens";

export type Verdict = "INVEST" | "OBSERVE" | "CAUTIOUS" | "PULL_OUT";

export interface AffectedEntity {
  name: string;
  ticker?: string;
  role?: string;
  impact?: string;
}

export interface EventOut {
  id: number;
  subject: string;
  event_type: string;
  verdict: string;
  impact_direction: string;
  signal_score: number;
  confidence: number;
  reasoning: string;
  magnitude: string;
  novelty: string;
  actionability: string;
  divergence_flag?: boolean;
  sector_impact: string;
  sector?: string;
  /** Geopolitical drivers tagged by the correlation engine (conflict, energy,
   *  sanctions, shipping, elections, monetary, livestock). */
  topics?: string[];
  tickers: string[];
  sources: string[];
  articles: string[];
  affected_entities: AffectedEntity[];
  second_order_effects: string[];
  key_metrics: Record<string, unknown>;
  /** Which judge wrote the row: model | model_repaired | heuristic | laya | unknown.
   *  A heuristic row is keyword output, not a model verdict (plan m1.3.2). */
  analysis_source?: string;
  /** The model behind the verdict; empty for rows no model produced. */
  model_name?: string;
  /** The article text the call was made from (event page, plan m4.2.1). */
  excerpt?: string;
  /** source tag -> first UTC time that source carried the story. */
  source_seen?: Record<string, string>;
  lat: number | null;
  lon: number | null;
  timestamp: string | null;
  created_at: string;
}

export type FollowKind = "ticker" | "sector" | "topic" | "region";

export interface WatchlistItem {
  id: number;
  kind: FollowKind;
  value: string;
}

export interface Watchlist {
  id: number;
  name: string;
  created_at: string;
  items: WatchlistItem[];
}

export interface DashboardStats {
  total_events: number;
  by_verdict: Record<string, number>;
  last_update: string | null;
  /** Worker cadence; absent on older servers and WS stats payloads. */
  ingest_interval_minutes?: number;
}

export interface DateCount {
  day: string;
  count: number;
}

export interface Sector {
  sector: string;
  event_count: number;
  avg_score: number;
  bull_bear_ratio: number;
  top_tickers: string[];
  last_event: { subject: string; created_at: string | null } | null;
}

export interface Storyline {
  member_ids: number[];
  size: number;
  tickers: string[];
  sources: string[];
  avg_score: number;
  first_seen: string | null;
  top_subject: string;
  members: EventOut[];
}

/** One leg of a scenario's net exposure: a sector or a ticker, and which way. */
export interface ScenarioLeg {
  name: string;
  direction: "up" | "down";
  strength: number; // 0..1, relative to the strongest leg
  tilt: number;
}

export interface Scenario {
  id: string;
  title: string;
  size: number;
  /** Distinct reports behind it — corroboration, which `size` cannot show. */
  reports: number;
  /** How often this scenario's calls have landed (its record) — never below 0.5.
   *  A past hit rate, not a forecast of the next move (plan m1.4.3). */
  probability: number;
  /** 95% interval from the spread of the member calls; null for one member. */
  ci95?: [number, number] | null;
  /** Member events behind the probability (not the outcome sample). */
  n_members?: number;
  direction: "up" | "down" | "flat";
  stance: "risk-on" | "risk-off" | "mixed";
  tilt: number;
  data_tier: string;
  /** Scored outcomes behind `data_tier`. */
  sample_size: number;
  divergent_members: number;
  sectors: ScenarioLeg[];
  exposure: ScenarioLeg[];
  chain: string[];
  advice: string;
  member_ids: number[];
  sources: string[];
  first_seen: string | null;
}

export interface SourceHealth {
  source: string;
  status: string;
  fetched_at: string | null;
  record_count: number;
}

export interface HealthResponse {
  status: string;
  db: boolean;
  llm: boolean;
  sources: SourceHealth[];
}

export interface Correlation {
  signal_type: string;
  confidence: number;
  payload: { id?: string; value?: number } & Record<string, unknown>;
  detected_at: string;
}

export interface BucketRate {
  hits: number;
  total: number;
  hit_rate: number;
  /** Same as `total`, named so the sample size reads the same everywhere. */
  n?: number;
  /** 95% Wilson score interval, [low, high] as 0..1 fractions. */
  ci95?: [number, number] | null;
  /** Human one-liner from the server: "n=12, 30–90% · wide interval". */
  sample?: string;
}

export interface HitRate {
  scored: number;
  hits: number;
  hit_rate: number;
  n?: number;
  ci95?: [number, number] | null;
  sample?: string;
  by_verdict: Record<string, BucketRate>;
  by_source?: Record<string, BucketRate>;
}

export interface Accuracy extends HitRate {
  total: number;
  equity_curve: number[];
  equity_metrics?: { sharpe_ratio: number; sortino_ratio: number; max_drawdown: number };
  vs_spy?: { d2: HitRate; d4: HitRate };
  calibration?: Calibration;
  /** The span of event times the record covers, so a rate is never quoted without one. */
  window?: { from: string | null; to: string | null };
}

export interface Calibration {
  n: number;
  brier: number | null;
  /** Murphy decomposition: reliability − resolution + uncertainty = brier. */
  brier_decomposition: {
    reliability: number;
    resolution: number;
    uncertainty: number;
  } | null;
  base_rate: number | null;
  reliability_curve: Array<{
    bucket: string;
    n: number;
    predicted: number;
    realised: number;
    gap: number;
  }>;
  buckets: Record<string, { n: number; hit_rate: number | null; ci95?: [number, number] | null }>;
}

export interface AIAnalysis {
  summary: string;
  ticker_impacts: Array<{
    ticker: string;
    direction: string;
    estimated_pct: string;
    reason: string;
  }>;
  verdict_reason: string;
  /** No model answered; the text is the stored-signal summary. */
  heuristic?: boolean;
  /** AI calls are switched off on the server; `message` says so. */
  disabled?: boolean;
  message?: string;
  /** A backup job is analysing on another host; ask again shortly. */
  pending?: boolean;
}

export interface EventQuery {
  limit?: number;
  offset?: number;
  date?: string;
  verdict?: string;
  ticker?: string;
  source?: string;
  event_type?: string;
  /** Poll delta: only rows newer than this id (plan M3.3). */
  since_id?: number;
  sort?: string;
  dir?: string;
}

export interface Suggestion {
  ticker: string;
  score: number;
  mentions: number;
  momentum?: number | null;
  avg_score: number;
  avg_confidence: number;
  trust: number;
  latest_subject: string | null;
  latest_verdict: string | null;
  sector: string | null;
  last_seen: string | null;
}

export interface Candle {
  t: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

/** One tile on the live market tape. */
export interface Quote {
  symbol: string;
  price: number;
  previous_close: number;
  change_percent: number;
  /** Last ~30 intraday closes, used for the tile sparkline. */
  spark: number[];
}

export interface QuoteResponse {
  quotes: Quote[];
  as_of: string;
  symbols: string[];
}

export interface Prediction {
  p_positive_move: number;
  p_verdict_correct: number;
  expected_direction: string;
  confidence_band: number;
  structural_prior: number;
  empirical_share: number;
  data_tier: string;
  factors: Record<string, number | null>;
  reliability_tables: {
    global_hit_rate: number | null;
    total_weight: number;
    sample_size: number;
    by_verdict: Record<string, { hit_rate: number | null; weight: number }>;
    by_source: Record<string, { hit_rate: number | null; weight: number }>;
  };
  event: { id: number; subject: string; verdict: string; signal_score: number; ticker?: string };
}

export interface Reliability {
  reliability: {
    global_hit_rate: number | null;
    total_weight: number;
    sample_size: number;
    by_verdict: Record<string, { hit_rate: number | null; weight: number }>;
    by_source: Record<string, { hit_rate: number | null; weight: number }>;
    by_confidence: Record<string, { hit_rate: number | null; weight: number }>;
  };
  brier: {
    brier: number | null;
    n: number;
    /** Murphy decomposition; reliability − resolution + uncertainty = brier. */
    decomposition?: {
      reliability: number;
      resolution: number;
      uncertainty: number;
    } | null;
    base_rate?: number | null;
  };
}

/** One scored call: the move after it, signed toward the call, and vs SPY at +2/+4 days. */
export interface Outcome {
  event_id: number;
  subject: string;
  verdict: string;
  tickers: string[];
  timestamp: string;
  price_move_pct: number | null;
  correct: boolean | null;
  ex2: number | null;
  ex4: number | null;
  correct2: boolean | null;
  correct4: boolean | null;
}

export interface Council {
  consensus_verdict: string;
  consensus_score: number;
  agreement_level: number;
  dissenting_agents: string[];
  key_risks: string[];
  key_opportunities: string[];
}

// Empty = same-origin (dev proxy / nginx). Set VITE_API_BASE for split hosting.
export const API_BASE = (import.meta.env.VITE_API_BASE ?? "").replace(/\/$/, "");

export async function getJSON<T>(path: string): Promise<T> {
  const res = await fetch(API_BASE + path, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`GET ${path} → ${res.status}`);
  return res.json() as Promise<T>;
}

type Param = string | number | undefined | null;

function qs(params: Record<string, Param>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export const api = {
  events: (q: EventQuery = {}) =>
    getJSON<{ events: EventOut[] }>(`/api/events${qs({ ...q })}`).then((r) => r.events),
  event: (id: number) => getJSON<EventOut>(`/api/events/${id}`),
  stats: () => getJSON<DashboardStats>("/api/stats"),
  dates: () => getJSON<{ dates: DateCount[] }>("/api/dates").then((r) => r.dates),
  sectors: () => getJSON<{ sectors: Sector[] }>("/api/sectors").then((r) => r.sectors),
  watchlists: () =>
    getJSON<{ watchlists: Watchlist[] }>("/api/watchlists").then((r) => r.watchlists),
  watchlistFeed: (id: number, limit = 100) =>
    getJSON<{ events: EventOut[] }>(`/api/watchlists/${id}/feed${qs({ limit })}`).then(
      (r) => r.events,
    ),
  storylines: () =>
    getJSON<{ storylines: Storyline[] }>("/api/storylines").then((r) => r.storylines),
  scenarios: (limit = 6) =>
    getJSON<{ scenarios: Scenario[] }>(`/api/scenarios${qs({ limit })}`).then((r) => r.scenarios),
  scenario: (id: string) => getJSON<unknown>(`/api/scenarios/${encodeURIComponent(id)}`),
  correlations: (date?: string) =>
    getJSON<{ correlations: Correlation[] }>(`/api/correlations${qs({ date })}`).then(
      (r) => r.correlations,
    ),
  health: () => getJSON<HealthResponse>("/api/health"),
  analyze: (id: number) => getJSON<AIAnalysis>(`/api/ai/analyze${qs({ id })}`),
  suggestions: (limit = 10) =>
    getJSON<{ suggestions: Suggestion[] }>(`/api/suggestions${qs({ limit })}`).then(
      (r) => r.suggestions,
    ),
  accuracy: () => getJSON<Accuracy>("/api/accuracy"),
  outcomes: (q: { limit?: number; event_id?: number } = {}) =>
    getJSON<{ outcomes: Outcome[] }>(`/api/outcomes${qs(q)}`).then((r) => r.outcomes),
  council: (id: number) => getJSON<Council>(`/api/ai/council${qs({ id })}`),
  candles: (symbol: string, period = "1mo", interval = "1d") =>
    getJSON<{ symbol: string; candles: Candle[] }>(
      `/api/candles${qs({ symbol, period, interval })}`,
    ),
  quotes: (symbols?: string[]) =>
    getJSON<QuoteResponse>(
      `/api/market/quotes${symbols?.length ? qs({ symbols: symbols.join(",") }) : ""}`,
    ),
  predict: (id: number) => getJSON<Prediction>(`/api/predict/${id}`),
  reliability: () => getJSON<Reliability>("/api/reliability"),
};

export const VERDICT_COLOR: Record<string, string> = {
  INVEST: cssVar("--up"),
  OBSERVE: cssVar("--muted"),
  CAUTIOUS: cssVar("--warn"),
  PULL_OUT: cssVar("--down"),
};

export function verdictColor(verdict: string): string {
  return VERDICT_COLOR[verdict] ?? cssVar("--muted");
}
