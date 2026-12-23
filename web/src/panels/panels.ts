// Product panels fed by the API. Each exposes update()/load() that fills its body.

import {
  type Accuracy,
  api,
  type Candle,
  type Correlation,
  type DashboardStats,
  type DateCount,
  type EventOut,
  type HealthResponse,
  type HitRate,
  type Outcome,
  type Prediction,
  type Scenario,
  type ScenarioLeg,
  type Sector,
  type Suggestion,
  verdictColor,
} from "../api";
import { escapeHtml, fmtPct, sourceLabel, timeAgo } from "../util";
import { cssVar } from "../tokens";
import { verdictChip, verdictLabel } from "../verdict-chip";
import { follow } from "../watchlist";
import { scenarioHref } from "../components/citation";
import { VIZ_COLORS, barChart, calibration, signColor, sparkline } from "./viz";
import { Panel } from "./panel";
import { hasSample, rateText } from "./rate";

// What each detector in server/correlate.py means, for a reader who never saw it.
const SIGNAL_MEANING: Record<string, string> = {
  convergence: "three or more source types carried this story within an hour",
  triangulation: "wire, government and intelligence sources all carried it",
  flow_drop: "a supply or flow disruption is being reported",
  velocity_spike: "coverage of this topic is over 3× its 7-day normal",
  explained_market_move: "a 2%+ price move with news that explains it",
  silent_divergence: "a 2%+ price move with no news to explain it",
  flow_price_divergence: "an energy price moved with little supply news behind it",
  prediction_leads_news: "the analysis expects a large move the news has barely covered",
};

// These detectors report a price move, so their value is a percentage.
const MOVE_SIGNALS = new Set(["explained_market_move", "silent_divergence"]);

export class CorrelationPanel extends Panel {
  constructor() {
    super({ id: "correlations", title: "Patterns across sources", w: 6 });
  }
  update(signals: Correlation[]): void {
    if (!signals.length) {
      this.setContent('<p class="empty">No patterns in this window.</p>');
      return;
    }
    const rows = signals
      .map((s) => {
        const id = escapeHtml(String(s.payload?.id ?? ""));
        const value = s.payload?.value;
        const meaning = SIGNAL_MEANING[s.signal_type] ?? "";
        return (
          `<li><span><b>${escapeHtml(s.signal_type.replace(/_/g, " "))}</b> · ${id}` +
          (typeof value === "number"
            ? ` · ${MOVE_SIGNALS.has(s.signal_type) ? fmtPct(value) : value.toFixed(1)}`
            : "") +
          ` <span class="muted">${Math.round(s.confidence * 100)}% confident · ${timeAgo(s.detected_at)} ago</span></span>` +
          (meaning ? `<span class="muted">${escapeHtml(meaning)}</span>` : "") +
          `</li>`
        );
      })
      .join("");
    this.setContent(`<ul class="corr-list">${rows}</ul>`);
  }
}

/** "real estate" and "real_estate" are one sector: add the counts, weight the averages. */
export function mergeSpellings(sectors: Sector[]): Sector[] {
  const byName = new Map<string, Sector>();
  for (const s of sectors) {
    const key = s.sector.toLowerCase().replace(/_/g, " ");
    const seen = byName.get(key);
    if (!seen) {
      byName.set(key, s);
      continue;
    }
    const n = seen.event_count + s.event_count;
    const avg = (seen.avg_score * seen.event_count + s.avg_score * s.event_count) / n;
    byName.set(key, { ...seen, event_count: n, avg_score: Number(avg.toFixed(2)) });
  }
  return [...byName.values()].sort((a, b) => b.event_count - a.event_count);
}

export class SectorPanel extends Panel {
  constructor() {
    super({ id: "sectors", title: "Sectors", w: 12 });
  }
  async load(): Promise<void> {
    try {
      this.render(await api.sectors());
    } catch {
      this.setContent('<p class="empty">Sector data unavailable.</p>');
    }
  }
  private render(all: Sector[]): void {
    const sectors = mergeSpellings(all);
    if (!sectors.length) return this.setContent('<p class="empty">No sector signals yet.</p>');
    const maxCount = Math.max(...sectors.map((s) => s.event_count));
    const wrap = document.createElement("div");
    const row = (s: Sector): string => {
      const score = s.avg_score;
      const name = s.sector.replace(/_/g, " ");
      const tickers = s.top_tickers.length ? s.top_tickers.join(", ") : "—";
      const ratio = s.bull_bear_ratio == null ? "—" : `${s.bull_bear_ratio.toFixed(1)}:1`;
      return (
        `<div class="sector-wrap">` +
        `<button class="sector-chip" data-sector="${escapeHtml(s.sector)}" ` +
        `title="Show ${escapeHtml(name)} stories\nbull:bear ${ratio}\nTop tickers: ${escapeHtml(tickers)}">` +
        `<span class="sector-row"><span class="sector-name">${escapeHtml(name)}</span>` +
        `<span class="sector-track"><i style="width:${((s.event_count / maxCount) * 100).toFixed(1)}%"></i></span>` +
        `<span class="sector-n">${s.event_count.toLocaleString("en-US")}</span>` +
        `<span class="sector-score" style="color:${signColor(score)}">${score > 0 ? "+" : ""}${score}</span></span>` +
        `</button>` +
        `<button class="follow" data-kind="sector" data-value="${escapeHtml(s.sector)}" ` +
        `aria-label="follow ${escapeHtml(name)} on My Desk" title="follow ${escapeHtml(name)} on My Desk">+</button>` +
        `</div>`
      );
    };
    // The model invents a long tail of one-story sectors; the main ones come first.
    const [main, tail] = [sectors.slice(0, 12), sectors.slice(12)];
    wrap.innerHTML =
      `<p class="muted note">Stories per sector, and their average score from -5 to +5. Pick one to filter the feed.</p>` +
      `<div class="sector-list">${main.map(row).join("")}</div>` +
      (tail.length
        ? `<details class="sector-more"><summary>${tail.length} smaller sectors</summary>` +
          `<div class="sector-list">${tail.map(row).join("")}</div></details>`
        : "");
    wrap.addEventListener("click", (e) => {
      const target = e.target as HTMLElement;
      const sector = target.closest<HTMLElement>(".sector-chip")?.dataset.sector;
      if (sector) {
        window.dispatchEvent(new CustomEvent("worldfin:select-sector", { detail: sector }));
        return;
      }
      const chip = target.closest<HTMLButtonElement>("button.follow");
      if (!chip) return;
      e.stopPropagation(); // a follow is not a sector filter
      const value = chip.dataset.value ?? "";
      chip.disabled = true;
      void follow("sector", value)
        .then(() => {
          chip.classList.add("followed");
          chip.title = `following ${value}`;
        })
        .catch((err: unknown) => {
          chip.title = err instanceof Error ? err.message : "could not follow";
        })
        .finally(() => {
          chip.disabled = false;
        });
    });
    this.setContent(wrap);
  }
}

export class StatsPanel extends Panel {
  constructor() {
    super({ id: "stats", title: "Calls by verdict", w: 4 });
  }
  update(stats: DashboardStats): void {
    const verdicts = Object.entries(stats.by_verdict);
    const max = Math.max(1, ...verdicts.map(([, n]) => n));
    const bars = verdicts
      .map(([verdict, n]) => {
        const color = verdictColor(verdict);
        return (
          `<div class="stat-row"><span class="stat-label">${escapeHtml(verdictLabel(verdict))}</span>` +
          `<span class="stat-bar"><i style="width:${Math.round((n / max) * 100)}%;background:${color}"></i></span>` +
          `<span class="stat-n">${n.toLocaleString("en-US")}</span></div>`
        );
      })
      .join("");
    const updated = stats.last_update ? new Date(stats.last_update).toLocaleTimeString() : "—";
    this.setContent(
      `<div class="stat-total">${stats.total_events.toLocaleString("en-US")}<span class="muted"> stories · updated ${escapeHtml(updated)}</span></div>` +
        (bars || '<p class="empty">No verdicts yet.</p>'),
    );
  }
}

export class SuggestionsPanel extends Panel {
  constructor() {
    super({ id: "suggestions", title: "Tickers in the news", w: 4 });
    this.el.addEventListener("click", (e) => {
      const sym = (e.target as HTMLElement).closest<HTMLElement>(".sug-click")?.dataset.sym;
      if (sym) window.dispatchEvent(new CustomEvent("worldfin:select-symbol", { detail: sym }));
    });
  }
  async load(): Promise<void> {
    try {
      this.render(await api.suggestions(25));
    } catch {
      this.setContent('<p class="empty">Ticker list unavailable.</p>');
    }
  }
  private render(sugs: Suggestion[]): void {
    if (!sugs.length)
      return this.setContent('<p class="empty">No ticker has been named in the last few days.</p>');
    const rows = sugs
      .map((s) => {
        const color = s.latest_verdict ? verdictColor(s.latest_verdict) : VIZ_COLORS.muted;
        const surge = (s.momentum ?? 1) >= 1.5 ? ` · ${Number(s.momentum).toFixed(1)}× surge` : "";
        return (
          `<button class="sug-row sug-click" data-sym="${escapeHtml(s.ticker)}" title="chart ${escapeHtml(s.ticker)} and its calls">` +
          `<b style="color:${color}">${escapeHtml(s.ticker)}</b>` +
          `<span class="muted">${s.mentions} events · avg ${s.avg_score >= 0 ? "+" : ""}${s.avg_score}` +
          ` · ${escapeHtml(s.sector ?? "—")} · trust ${Math.round(s.trust * 100)}%${surge}</span>` +
          (s.latest_subject
            ? `<span class="muted sug-sub">${escapeHtml(verdictLabel(s.latest_verdict ?? ""))} · ${escapeHtml(s.latest_subject.slice(0, 90))}</span>`
            : "") +
          `</button>`
        );
      })
      .join("");
    this.setContent(`<div class="sug-list">${rows}</div>`);
  }
}

/** How much scored history backs a scenario, in words a reader can act on. */
export function evidence(scenario: Pick<Scenario, "data_tier" | "sample_size">): string {
  const n = scenario.sample_size ?? 0;
  if (scenario.data_tier === "empirical") return `backed by ${n} scored calls`;
  if (scenario.data_tier === "thin-data") return `thin record (${n} scored calls)`;
  return "analysis only, no scored record for this call";
}

export class CandlesPanel extends Panel {
  private symbol = "AAPL";
  private period = "1mo";
  // setContent paints on the next frame, so the shell is not in this.el yet when
  // the first refresh runs; keep the element itself.
  private shell: HTMLElement | null = null;

  constructor(
    private readonly events: () => EventOut[] = () => [],
    private readonly onSelect: (e: EventOut) => void = () => {},
  ) {
    super({ id: "candles", title: "Chart", w: 8 });
    // any panel can point the chart at a symbol
    window.addEventListener("worldfin:select-symbol", (e) => {
      const sym = (e as CustomEvent<string>).detail?.toUpperCase();
      if (sym) {
        this.symbol = sym;
        void this.load();
      }
    });
  }

  async load(): Promise<void> {
    this.renderShell();
    await this.refresh();
  }

  /** Aim the chart without loading it; `load` draws it. */
  setSymbol(symbol: string): void {
    this.symbol = symbol.toUpperCase();
  }

  private renderShell(): void {
    const wrap = document.createElement("div");
    wrap.className = "candles";
    wrap.innerHTML =
      `<form class="candles-form">` +
      `<input class="candles-symbol" value="${escapeHtml(this.symbol)}" maxlength="16" />` +
      `<select class="candles-period">` +
      ["1d", "5d", "1mo", "3mo", "6mo", "1y"]
        .map((p) => `<option${p === this.period ? " selected" : ""}>${p}</option>`)
        .join("") +
      `</select><button type="submit">Load</button></form>` +
      `<div class="candles-body"><p class="muted">Loading…</p></div>` +
      `<div class="candles-calls"></div>`;
    wrap.addEventListener("click", (e) => {
      const id = Number(
        (e.target as HTMLElement).closest<HTMLElement>("[data-event-id]")?.dataset.eventId,
      );
      const event = this.events().find((ev) => ev.id === id);
      if (event) this.onSelect(event);
    });
    wrap.querySelector("form")!.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = wrap.querySelector<HTMLInputElement>(".candles-symbol")!;
      this.symbol = input.value.toUpperCase().trim() || this.symbol;
      this.period = wrap.querySelector<HTMLSelectElement>(".candles-period")!.value;
      void this.refresh();
    });
    this.shell = wrap;
    this.setContent(wrap);
  }

  private async refresh(): Promise<void> {
    const body = this.shell?.querySelector<HTMLElement>(".candles-body");
    const title = this.el.querySelector<HTMLElement>(".panel-head");
    if (title) title.textContent = `${this.symbol}, ${this.period}`;
    if (!body) return;
    this.renderCalls();
    body.innerHTML = '<p class="muted">Loading…</p>';
    try {
      const data = await api.candles(this.symbol, this.period);
      body.innerHTML = this.renderCandles(data.candles);
    } catch {
      body.innerHTML = '<p class="empty">No candle data for this symbol/period.</p>';
    }
  }

  /** The calls that named this symbol, so the chart reads against the news. */
  private renderCalls(): void {
    const box = this.shell?.querySelector<HTMLElement>(".candles-calls");
    if (!box) return;
    const calls = this.events().filter((e) => e.tickers.includes(this.symbol));
    box.innerHTML =
      `<h4 class="sub-head">Calls naming ${escapeHtml(this.symbol)} (${calls.length})</h4>` +
      (calls.length
        ? `<ul class="call-list">${calls
            .slice(0, 12)
            .map(
              (e) =>
                `<li data-event-id="${e.id}"><span class="dot" style="background:${verdictColor(e.verdict)}"></span>` +
                `<b>${escapeHtml(verdictLabel(e.verdict))} ${e.signal_score >= 0 ? "+" : ""}${e.signal_score}</b> ` +
                `<span>${escapeHtml(e.subject)}</span> <span class="muted">${timeAgo(e.timestamp)}</span></li>`,
            )
            .join("")}</ul>`
        : '<p class="muted">No loaded event names this symbol.</p>');
  }

  private renderCandles(candles: Candle[]): string {
    if (candles.length < 2) return '<p class="empty">Not enough data.</p>';
    const w = 860;
    const h = 320;
    const volH = 56; // bottom band for volume
    const pad = 8;
    const highs = candles.map((c) => c.h);
    const lows = candles.map((c) => c.l);
    const max = Math.max(...highs);
    const min = Math.min(...lows);
    const span = max - min || 1;
    const priceH = h - volH - pad * 2;
    const step = (w - pad * 2) / candles.length;
    const bw = Math.max(2, step * 0.62);
    const y = (v: number): number => pad + (1 - (v - min) / span) * priceH;

    // SMA20 overlay
    const sma: Array<{ x: number; v: number }> = [];
    for (let i = 19; i < candles.length; i++) {
      const avg = candles.slice(i - 19, i + 1).reduce((s, c) => s + c.c, 0) / 20;
      sma.push({ x: pad + i * step + step / 2, v: avg });
    }
    const smaPath = sma
      .map((s, i) => `${i === 0 ? "M" : "L"}${s.x.toFixed(1)},${y(s.v).toFixed(1)}`)
      .join(" ");

    const maxVol = Math.max(...candles.map((c) => c.v), 1);
    const volY = h - pad;

    const bars = candles
      .map((c, i) => {
        const x = pad + i * step + step / 2;
        const up = c.c >= c.o;
        const color = up ? VIZ_COLORS.up : VIZ_COLORS.down;
        const yH = y(c.h);
        const yL = y(c.l);
        const yO = y(c.o);
        const yC = y(c.c);
        const top = Math.min(yO, yC);
        const bodyH = Math.max(1.5, Math.abs(yC - yO));
        const vh = Math.max(1, (c.v / maxVol) * (volH - 6));
        return (
          `<line x1="${x.toFixed(1)}" y1="${yH.toFixed(1)}" x2="${x.toFixed(1)}" y2="${yL.toFixed(1)}" stroke="${color}" stroke-width="1"/>` +
          `<rect x="${(x - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${bodyH.toFixed(1)}" fill="${color}"/>` +
          `<rect x="${(x - bw / 2).toFixed(1)}" y="${(volY - vh).toFixed(1)}" width="${bw.toFixed(1)}" height="${vh.toFixed(1)}" fill="${color}" opacity="0.35"/>`
        );
      })
      .join("");

    const smaLine =
      sma.length > 1
        ? `<path d="${smaPath}" fill="none" stroke="${cssVar("--warn")}" stroke-width="1.4"/>`
        : "";

    const last = candles[candles.length - 1];
    const first = candles[0];
    const chg = (((last.c - first.c) / first.c) * 100).toFixed(2);
    const cls = last.c >= first.c ? "up" : "down";
    return (
      `<div class="candles-head"><b>${escapeHtml(String(last.c))}</b>` +
      `<span class="${cls}"> ${Number(chg) >= 0 ? "+" : ""}${chg}% over period</span>` +
      `<span class="muted"> · SMA20 <span style="color:${cssVar("--warn")}">─</span> · volume ▄</span></div>` +
      `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" class="candles-svg">${bars}${smaLine}</svg>` +
      `<div class="muted candles-foot">${candles.length} candles</div>`
    );
  }
}

/** ".25-.5" and friends collapse to the midpoint the bucket stands for. */
function bucketMidpoint(bucket: string): number {
  const [lo, hi] = bucket.split("-").map(Number.parseFloat);
  if (!Number.isFinite(lo)) return 0.5;
  return Number.isFinite(hi) ? (lo + hi) / 2 : lo;
}

const TIER_NOTE: Record<string, string> = {
  empirical: "from past outcomes",
  "thin-data": "few past outcomes, mostly prior",
  "no-outcomes": "prior only, no outcomes yet",
};

export class PredictionPanel extends Panel {
  constructor() {
    super({
      id: "prediction",
      title: "Is the stated confidence honest?",
      w: 6,
    });
  }
  async load(): Promise<void> {
    this.el.addEventListener("click", (e) => {
      const sym = (e.target as HTMLElement).closest<HTMLElement>(".sug-click")?.dataset.sym;
      if (sym) window.dispatchEvent(new CustomEvent("worldfin:select-symbol", { detail: sym }));
    });
    try {
      const rel = await api.reliability();
      const events = (await api.events({ limit: 30 }))
        .filter((e) => e.verdict !== "OBSERVE")
        .slice(0, 5);
      const predictions = await Promise.allSettled(events.map((e) => api.predict(e.id)));

      const relTable = rel.reliability;
      const brier = rel.brier.brier == null ? "—" : rel.brier.brier.toFixed(3);
      const n = relTable.sample_size;
      // Murphy decomposition (plan m1.4.1): reliability is the part of the Brier score the
      // model controls, so a panel that shows only the total cannot say whose fault it is.
      const dec = rel.brier.decomposition;
      const decomposition = dec
        ? ` · reliability ${dec.reliability.toFixed(2)}, resolution ${dec.resolution.toFixed(2)}, uncertainty ${dec.uncertainty.toFixed(2)}` +
          (rel.brier.base_rate == null ? "" : ` · base rate ${rateText(n, rel.brier.base_rate)}`)
        : "";

      const verds = barChart(
        Object.entries(relTable.by_verdict)
          .filter(([, s]) => s.hit_rate != null)
          .sort((a, b) => (b[1].hit_rate ?? 0) - (a[1].hit_rate ?? 0))
          .map(([v, s]) => ({
            label: verdictLabel(v),
            value: hasSample(s.weight) ? Math.round((s.hit_rate ?? 0) * 100) : 0,
            color: verdictColor(v),
            note: `${rateText(s.weight, s.hit_rate)} · n ${s.weight}`,
          })),
        "hit rate by verdict",
      );

      const curve = calibration(
        Object.entries(relTable.by_confidence)
          .filter(([, s]) => s.hit_rate != null)
          .map(([bucket, s]) => ({
            predicted: bucketMidpoint(bucket),
            observed: s.hit_rate ?? 0,
            weight: s.weight,
            label: bucket,
          })),
        "observed hit rate against stated confidence",
      );

      const cards = predictions
        .filter((p) => p.status === "fulfilled")
        .map((p) => {
          const pr = (p as PromiseFulfilledResult<Prediction>).value;
          const pct = Math.round(pr.p_verdict_correct * 100);
          return (
            `<div class="pred-card">` +
            `<b>${escapeHtml(verdictLabel(pr.event.verdict))}${pr.event.ticker ? ` · ${escapeHtml(pr.event.ticker)}` : ""}</b>` +
            `<span class="pred-subj">${escapeHtml(pr.event.subject)} ` +
            `<span class="muted">(${escapeHtml(TIER_NOTE[pr.data_tier] ?? pr.data_tier)})</span></span>` +
            `<span class="pred-p">${pct}%</span></div>`
          );
        })
        .join("");

      this.setContent(
        `<div class="pred-summary">` +
          `<span>Global base rate: <b>${relTable.global_hit_rate == null ? "—" : rateText(n, relTable.global_hit_rate)}</b></span>` +
          `<span class="muted"> · ${n} outcomes · Brier ${brier}${decomposition} · recency-decayed</span></div>` +
          (cards
            ? `<p class="muted pred-note">Latest calls, with how often the same verdict came right before. A past record, not a forecast of this one.</p>${cards}`
            : '<p class="empty">No directional calls yet.</p>') +
          `<div class="pred-charts">` +
          `<div class="pred-table">${verds || '<p class="empty">No scored verdicts yet.</p>'}</div>` +
          (curve
            ? `<figure class="pred-cal">${curve}` +
              `<figcaption class="muted">Confidence vs outcome · dashed line is perfect ` +
              `calibration; above it is underconfident, below it overconfident.</figcaption></figure>`
            : "") +
          `</div>`,
      );
    } catch {
      this.setContent('<p class="empty">Past hit rates are unavailable.</p>');
    }
  }
}

/** Oldest first with the empty days put back, so an outage shows as the gap it was. */
export function everyDay(dates: DateCount[]): DateCount[] {
  const counts = new Map(dates.map((d) => [d.day, d.count]));
  const days = [...counts.keys()].sort((a, b) => a.localeCompare(b));
  const out: DateCount[] = [];
  const end = Date.parse(`${days[days.length - 1]}T00:00:00Z`);
  for (let t = Date.parse(`${days[0]}T00:00:00Z`); t <= end; t += 86_400_000) {
    const day = new Date(t).toISOString().slice(0, 10);
    out.push({ day, count: counts.get(day) ?? 0 });
  }
  return out;
}

export class CalendarPanel extends Panel {
  constructor(private readonly onPick: (day: string) => void) {
    super({ id: "calendar", title: "Stories per day", w: 12 });
  }
  private dates: DateCount[] = [];
  private picked = "";

  /** A fresh load means the latest feed, so no day is picked. */
  update(dates: DateCount[]): void {
    this.dates = dates;
    this.picked = "";
    this.render();
  }

  private pick(day: string): void {
    this.picked = day;
    this.render();
    this.onPick(day);
  }

  private render(): void {
    if (!this.dates.length) return this.setContent('<p class="empty">No dates.</p>');
    const series = everyDay(this.dates);
    const total = series.reduce((a, d) => a + d.count, 0);
    const peak = series.reduce((a, d) => (d.count > a.count ? d : a), series[0]);
    const shown = series.find((d) => d.day === this.picked);
    const wrap = document.createElement("div");
    wrap.className = "cal";
    // The columns are a pointer shortcut; the date field is the keyboard's way in.
    wrap.innerHTML =
      `<div class="cal-cols" role="group" aria-label="stories per day, peak ${peak.count}">${series
        .map(
          (d) =>
            `<button class="day${d.day === this.picked ? " picked" : ""}" tabindex="-1" data-day="${escapeHtml(d.day)}" ` +
            `aria-label="${escapeHtml(d.day)}, ${d.count} stories" title="${escapeHtml(d.day)}: ${d.count} stories">` +
            `<i style="height:${d.count ? Math.max(3, Math.round((d.count / peak.count) * 100)) : 0}%"></i></button>`,
        )
        .join("")}</div>` +
      `<div class="cal-tools"><span class="muted cal-meta">${
        shown
          ? `Showing ${escapeHtml(shown.day)}, ${shown.count} stories`
          : `${total.toLocaleString("en-US")} stories from ${escapeHtml(series[0].day)} to ${escapeHtml(series[series.length - 1].day)}, most on ${escapeHtml(peak.day)} (${peak.count})`
      }</span>` +
      `<label>Go to day <input type="date" min="${series[0].day}" max="${series[series.length - 1].day}" value="${this.picked}"></label>` +
      (this.picked ? `<button type="button" class="cal-latest">Back to latest</button>` : "") +
      `</div>`;
    wrap.addEventListener("click", (e) => {
      const t = e.target as HTMLElement;
      const day = t.closest<HTMLElement>(".day")?.dataset.day;
      if (day) this.pick(day);
      else if (t.closest(".cal-latest")) this.pick("");
    });
    wrap.querySelector("input")?.addEventListener("change", (e) => {
      this.pick((e.target as HTMLInputElement).value);
    });
    this.setContent(wrap);
  }
}

export class AccuracyPanel extends Panel {
  constructor() {
    super({ id: "accuracy", title: "Track record", w: 6 });
  }
  async load(): Promise<void> {
    try {
      this.render(await api.accuracy());
    } catch {
      this.setContent('<p class="empty">Track record unavailable.</p>');
    }
  }
  private render(a: Accuracy): void {
    if (!a.scored) {
      this.setContent(
        '<p class="empty">No scored calls yet — a call is scored once its window closes.</p>',
      );
      return;
    }
    const horizons: Array<[string, HitRate | undefined, string]> = [
      ["Next day", a, "move toward the call ≥ 1%"],
      ["+2 days vs SPY", a.vs_spy?.d2, "beat SPY in the called direction"],
      ["+4 days vs SPY", a.vs_spy?.d4, "beat SPY in the called direction"],
    ];
    const cards = horizons
      .map(([label, h, rule]) => {
        if (!h?.scored)
          return `<div class="kpi"><span class="kpi-label">${label}</span><b>—</b></div>`;
        const [lo, hi] = h.ci95 ?? wilson(h.hits, h.scored);
        // `sample` already carries "wide interval" when the server judged the sample thin
        // (plan m1.4.1): a rate on a dozen calls must not look like a rate on a hundred.
        return (
          `<div class="kpi" title="${escapeHtml(rule)}"><span class="kpi-label">${label}</span>` +
          `<b>${rateText(h.scored, h.hit_rate)}</b><span class="muted">${h.hits}/${h.scored} · 95% ${pct(lo)}–${pct(hi)}` +
          `${h.sample?.includes("wide interval") ? ' · <span class="warn">wide interval</span>' : ""}</span></div>`
        );
      })
      .join("");
    const verdicts = [...new Set(horizons.flatMap(([, h]) => Object.keys(h?.by_verdict ?? {})))];
    const cell = (h: HitRate | undefined, v: string): string => {
      const b = h?.by_verdict?.[v];
      if (!b) return "<td>—</td>";
      const thin = b.sample?.includes("wide interval") ? " wide" : "";
      return (
        `<td title="${escapeHtml(b.sample ?? `${b.hits}/${b.total}`)}">${rateText(b.total, b.hit_rate)}` +
        ` <span class="muted${thin}">n=${b.total}</span></td>`
      );
    };
    const table =
      `<table class="grid-table"><thead><tr><th>Call</th>${horizons.map(([l]) => `<th>${l}</th>`).join("")}</tr></thead><tbody>` +
      verdicts
        .map(
          (v) =>
            `<tr><td>${verdictChip(v)}</td>` +
            horizons.map(([, h]) => cell(h, v)).join("") +
            `</tr>`,
        )
        .join("") +
      `</tbody></table>`;
    const dd = a.equity_metrics?.max_drawdown;
    const wrap = document.createElement("div");
    wrap.className = "acc";
    wrap.innerHTML =
      `<div class="kpis">${cards}</div>` +
      table +
      `<h4 class="sub-head">Hits minus misses, in event order</h4>` +
      sparkline(a.equity_curve, "hits minus misses", signColor(a.equity_curve.at(-1) ?? 0)) +
      `<p class="muted note">${a.total - a.scored} of ${a.total} calls moved less than 1% and are not counted next day.` +
      (dd == null
        ? ""
        : ` Following every call with equal stakes: worst drawdown ${fmtPct(dd * 100)}.`) +
      `</p>`;
    this.setContent(wrap);
  }
}

export class OutcomesPanel extends Panel {
  constructor() {
    super({ id: "outcomes", title: "Scored calls", w: 12 });
  }
  async load(): Promise<void> {
    try {
      this.render(await api.outcomes({ limit: 100 }));
    } catch {
      this.setContent('<p class="empty">Scored calls unavailable.</p>');
    }
  }
  private render(rows: Outcome[]): void {
    if (!rows.length) return this.setContent('<p class="empty">No call has been scored yet.</p>');
    const body = rows
      .map(
        (o) =>
          `<tr><td class="muted">${escapeHtml(o.timestamp.slice(0, 10))}</td>` +
          `<td>${verdictChip(o.verdict)}</td>` +
          `<td class="subj-cell">${escapeHtml(o.subject)}</td>` +
          `<td>${escapeHtml(o.tickers.slice(0, 4).join(", "))}</td>` +
          `<td>${result(o.price_move_pct, o.correct)}</td>` +
          `<td>${result(o.ex2, o.correct2)}</td>` +
          `<td>${result(o.ex4, o.correct4)}</td></tr>`,
      )
      .join("");
    this.setContent(
      `<p class="muted note">Moves are signed toward the call: positive means the market went the way the call said.</p>` +
        `<table class="grid-table"><thead><tr><th>Date</th><th>Call</th><th>Event</th><th>Tickers</th>` +
        `<th>Next day</th><th>+2d vs SPY</th><th>+4d vs SPY</th></tr></thead><tbody>${body}</tbody></table>`,
    );
  }
}

function result(move: number | null, hit: boolean | null): string {
  if (move == null) return '<span class="muted">open</span>';
  const mark = hit == null ? "·" : hit ? "✓" : "✗";
  const cls = hit == null ? "muted" : hit ? "up" : "down";
  return `<span class="${cls}">${mark} ${fmtPct(move)}</span>`;
}

function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}

/** 95% Wilson score interval for a hit rate. */
export function wilson(hits: number, n: number): [number, number] {
  if (!n) return [0, 0];
  const z = 1.96;
  const p = hits / n;
  const d = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, mid - half), Math.min(1, mid + half)];
}

// Per-source freshness. The worker has always recorded it and /api/health has always
// served it; without this panel a feed could go dark and nothing in the UI would say so.
const SOURCE_STATE: Record<string, { dot: string; label: string }> = {
  OK: { dot: "ok", label: "live" },
  STALE: { dot: "warn", label: "stale" },
  EMPTY: { dot: "warn", label: "empty" },
  WARN: { dot: "bad", label: "failing" },
  UNKNOWN: { dot: "idle", label: "unknown" },
};

export class SourceHealthPanel extends Panel {
  constructor() {
    super({ id: "sources", title: "Source health", w: 6 });
  }

  private last: HealthResponse | null = null;

  async load(): Promise<void> {
    try {
      this.last = await api.health();
      this.render(this.last, false);
    } catch {
      this.render(this.last, true);
    }
  }

  /** A failed fetch keeps the last good answer on screen, marked as such. */
  private render(health: HealthResponse | null, failed: boolean): void {
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    status.className = "muted";
    if (failed) {
      status.textContent = health
        ? "Health unavailable, showing last known statuses. "
        : "Health unavailable. ";
      const retry = document.createElement("button");
      retry.type = "button";
      retry.textContent = "Retry";
      retry.addEventListener("click", () => void this.load());
      status.append(retry);
    }
    if (!health) {
      this.setContent(status);
      return;
    }
    const sources = [...health.sources].sort((a, b) => {
      const rank = (s: string) => (s === "WARN" ? 0 : s === "STALE" || s === "EMPTY" ? 1 : 2);
      return rank(a.status) - rank(b.status) || a.source.localeCompare(b.source);
    });
    const db = health.db
      ? ""
      : '<li class="src-row"><span class="src-dot bad"></span><b>database</b><span class="muted">unreachable</span></li>';
    if (!failed) {
      const attention = sources.filter((s) => s.status !== "OK").length;
      const newest =
        sources
          .map((s) => s.fetched_at)
          .filter((t): t is string => Boolean(t))
          .sort((a, b) => a.localeCompare(b))
          .at(-1) ?? null;
      status.textContent = attention
        ? `${plural(attention, "source")} need${attention === 1 ? "s" : ""} attention`
        : `All ${plural(sources.length, "source")} live · last fetch ${timeAgo(newest)}`;
    }
    if (!sources.length && !db) {
      this.setContent('<p class="empty">No sources have reported yet.</p>');
      return;
    }
    const rows = sources
      .map((s) => {
        const state = SOURCE_STATE[s.status] ?? SOURCE_STATE.UNKNOWN;
        return (
          `<li class="src-row" data-source="${escapeHtml(s.source)}" title="${escapeHtml(s.status)} — click to filter the feed">` +
          `<span class="src-dot ${state.dot}"></span>` +
          `<b>${escapeHtml(s.source)}</b>` +
          `<span class="muted">${escapeHtml(state.label)} · ${s.record_count} · ${timeAgo(s.fetched_at)}</span>` +
          `</li>`
        );
      })
      .join("");
    const list = document.createElement("ul");
    list.className = "src-list";
    list.innerHTML = `${db}${rows}`;
    list.addEventListener("click", (e) => {
      const source = (e.target as HTMLElement).closest<HTMLElement>("[data-source]")?.dataset
        .source;
      if (source) {
        window.dispatchEvent(new CustomEvent("worldfin:select-source", { detail: source }));
      }
    });
    const wrap = document.createElement("div");
    wrap.append(status, list);
    this.setContent(wrap);
  }
}

const STANCE_COLOR: Record<string, string> = {
  "risk-on": VIZ_COLORS.up,
  "risk-off": VIZ_COLORS.down,
  mixed: cssVar("--warn"),
};

function plural(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

/** Legs are already ranked and signed by the engine — colour is the only translation. */
function legBars(legs: ScenarioLeg[], label: string): string {
  return barChart(
    legs.map((leg) => ({
      label: leg.name,
      value: Math.round(leg.strength * 100),
      color: leg.direction === "up" ? VIZ_COLORS.up : VIZ_COLORS.down,
      note: `${leg.direction === "up" ? "▲" : "▼"} ${leg.tilt >= 0 ? "+" : ""}${leg.tilt.toFixed(2)}`,
    })),
    label,
  );
}

export class ScenarioPanel extends Panel {
  constructor() {
    super({ id: "scenarios", title: "Scenarios", w: 12 });
    this.el.addEventListener("click", (e) => {
      const sym = (e.target as HTMLElement).closest<HTMLElement>(".sc-tk")?.dataset.sym;
      if (sym) window.dispatchEvent(new CustomEvent("worldfin:select-symbol", { detail: sym }));
    });
  }

  async load(): Promise<void> {
    try {
      this.render(await api.scenarios());
    } catch {
      this.setContent('<p class="empty">Scenarios are unavailable.</p>');
    }
  }

  private render(scenarios: Scenario[]): void {
    if (!scenarios.length) {
      this.setContent(
        '<p class="empty">No scenario right now. One forms when two or more ' +
          "recent stories point the same way.</p>",
      );
      return;
    }
    this.setContent(`<div class="sc-grid">${scenarios.map((s) => this.card(s)).join("")}</div>`);
  }

  private card(scenario: Scenario): string {
    const color = STANCE_COLOR[scenario.stance] ?? VIZ_COLORS.muted;
    const pct = Math.round(scenario.probability * 100);
    const chips = scenario.exposure
      .map(
        (leg) =>
          `<button class="sc-tk" data-sym="${escapeHtml(leg.name)}" title="net tilt ${leg.tilt.toFixed(2)}">` +
          `${escapeHtml(leg.name)} ${leg.direction === "up" ? "▲" : "▼"}</button>`,
      )
      .join("");
    const chain = scenario.chain.map((fx) => `<li>${escapeHtml(fx)}</li>`).join("");
    // Divergence means the sources disagreed — the one caveat worth the space.
    const caveat =
      scenario.divergent_members > 0
        ? ` · <span class="sc-warn">${scenario.divergent_members} divergent</span>`
        : "";

    return (
      `<article class="sc-card" data-id="${escapeHtml(scenario.id)}">` +
      `<header class="sc-head">` +
      `<span class="sc-stance" style="color:${color}">${escapeHtml(scenario.stance)}</span>` +
      `<h4 class="sc-title">${escapeHtml(scenario.title)}</h4>` +
      `<span class="sc-prob" style="color:${color}" title="how often this scenario's past calls landed (its record, not a forecast) · ${escapeHtml(scenario.data_tier)}">${pct}%</span></header>` +
      `<div class="sc-bar"><i style="width:${pct}%;background:${color}"></i></div>` +
      `<p class="sc-advice">${escapeHtml(scenario.advice)} ` +
      `<a class="cite" href="${escapeHtml(scenarioHref(scenario.id))}" ` +
      `title="the scenario page lists every member and its sources">` +
      `evidence: ${plural(scenario.reports ?? scenario.size, "report")}</a></p>` +
      (scenario.sectors.length ? legBars(scenario.sectors, "sector tilt") : "") +
      (chips ? `<div class="sc-chips">${chips}</div>` : "") +
      (chain ? `<ul class="sc-chain">${chain}</ul>` : "") +
      `<footer class="muted sc-meta">${plural(scenario.reports ?? scenario.size, "report")} · ` +
      `${escapeHtml(scenario.sources.slice(0, 3).map(sourceLabel).join(", ") || "no sources")} · ` +
      `${escapeHtml(evidence(scenario))}${caveat}</footer></article>`
    );
  }
}
