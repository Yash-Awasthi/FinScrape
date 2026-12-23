import "./landing.css";

import { API_BASE } from "../api";
import { initTheme } from "../theme";
import { escapeHtml, fmtPct } from "../util";
import { verdictLabel, verdictTitle } from "../verdict-chip";
import { plotRows, windowLabel, type AccuracyLike } from "./rates";
import { SNAPSHOT_ACCURACY, SNAPSHOT_CALLS, type ScoredCall } from "./snapshot";

// The plot's fixed scale. Wide enough for any honest rate here, and it never stretches
// to make a small edge look large.
const LO = 0.4;
const HI = 0.7;

async function getJSON<T>(path: string): Promise<T | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 70_000); // a cold start takes up to 50 s
  try {
    const res = await fetch(API_BASE + path, { signal: ctl.signal });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function setHtml(id: string, html: string): void {
  const el = document.getElementById(id);
  if (el) el.innerHTML = html;
}

function day(iso: string): string {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function callRow(c: ScoredCall): string {
  const tone = c.verdict === "INVEST" ? "up" : "down";
  const more = c.tickers.length > 4 ? ` +${c.tickers.length - 4}` : "";
  const verdict = c.correct4 === null ? "Too close to call" : c.correct4 ? "Right" : "Wrong";
  const result = c.correct4 === null ? "" : c.correct4 ? "up" : "down";
  return (
    `<tr><td>${day(c.timestamp)}</td>` +
    `<td class="story"><a href="/app/event/${c.event_id}">${escapeHtml(c.subject)}</a></td>` +
    `<td class="${tone}" title="${escapeHtml(verdictTitle(c.verdict))}">${escapeHtml(verdictLabel(c.verdict))}</td>` +
    `<td>${escapeHtml(c.tickers.slice(0, 4).join(", "))}${more}</td>` +
    `<td><b class="${result}">${verdict}</b> ${fmtPct(c.ex4)}</td></tr>`
  );
}

function showCalls(calls: ScoredCall[], live: boolean): void {
  setHtml("calls", calls.map(callRow).join(""));
  const right = calls.filter((c) => c.correct4).length;
  const when = `${day(calls[calls.length - 1].timestamp)} to ${day(calls[0].timestamp)}`;
  setHtml(
    "calls-note",
    `${right} of these ${calls.length} came right, ${when}.${live ? "" : " Saved copy; loading the latest."}`,
  );
}

function showRecord(acc: AccuracyLike): void {
  const at = (v: number): string =>
    `${(((Math.min(HI, Math.max(LO, v)) - LO) / (HI - LO)) * 100).toFixed(1)}%`;
  const rows = plotRows(acc)
    .map((r) => {
      const [lo, hi] = r.ci95;
      const range = `${Math.round(lo * 100)}% to ${Math.round(hi * 100)}%`;
      return (
        `<div class="plot-row"><span class="plot-label">${r.label}</span>` +
        `<span class="plot-track" role="img" aria-label="${r.label}: ${Math.round(r.rate * 100)}%, probably ${range}, from ${r.n} calls">` +
        `<i class="coin" style="left:${at(0.5)}"></i>` +
        `<i class="range" style="left:${at(lo)};right:calc(100% - ${at(hi)})"></i>` +
        `<i class="point" style="left:${at(r.rate)}"></i></span>` +
        `<b>${Math.round(r.rate * 100)}%</b><span class="plot-n">${r.n} calls, ${range}</span></div>`
      );
    })
    .join("");
  setHtml(
    "plot",
    rows +
      `<div class="plot-axis"><span style="left:0">40%</span>` +
      `<span style="left:${at(0.5)}">50%, a coin flip</span><span style="left:100%">70%</span></div>`,
  );
  setHtml(
    "record-note",
    `Calls made ${escapeHtml(windowLabel(acc.window))}. Next-day moves under 1% are not counted either way.`,
  );
}

async function live(): Promise<void> {
  const [accuracy, feeds, outcomes] = await Promise.all([
    getJSON<AccuracyLike>("/api/accuracy"),
    getJSON<{ feeds: unknown[] }>("/api/feeds"),
    getJSON<{ outcomes: ScoredCall[] } | ScoredCall[]>("/api/outcomes?limit=20"),
  ]);
  if (feeds?.feeds?.length) setHtml("feed-count", String(feeds.feeds.length));
  if (accuracy?.scored) showRecord(accuracy);
  const rows = Array.isArray(outcomes) ? outcomes : (outcomes?.outcomes ?? []);
  // Only calls whose four days are up: an open one has no result to show.
  const closed = rows.filter((r) => r.ex4 !== null && r.tickers.length > 0).slice(0, 6);
  if (closed.length >= 3) showCalls(closed, true);
  else setHtml("calls-note", "The live list is unavailable, so this is a saved copy.");
}

initTheme();
showCalls(SNAPSHOT_CALLS, false);
showRecord(SNAPSHOT_ACCURACY);
void live();
