// SignalFeedPanel: analyzed intelligence — verdicts, scores, reasoning preview,
// and the source article link. Compact rows with verdict filters.
//
// A5: rows that belong to the same storyline (embedding cluster: same story
// from several sources within a 48h window) collapse under their top row as a
// "+N sources" expander, so five syndicated copies stop becoming five rows.

import { type EventOut, type Storyline } from "../api";
import { escapeHtml, timeAgo } from "../util";
import { verdictChip, verdictLabel } from "../verdict-chip";
import { follow } from "../watchlist";
import { citeLink } from "../components/citation";
import { hasFilters, readFilters, writeFilters, type Filters } from "../app/url-filters";
import { Panel } from "./panel";

/** The chip that says who judged this row. Model rows stay clean: the badge exists so a
 *  keyword-fallback row cannot pass as a model verdict (plan m1.3.2). */
export function sourceBadge(source: string | undefined): string {
  if (source === "heuristic")
    return `<span class="src-badge heuristic" title="keyword fallback, not a model verdict">heuristic</span>`;
  if (source === "model_repaired")
    return `<span class="src-badge repaired" title="the model's first reply was invalid; this one was repaired">repaired</span>`;
  if (source === "unknown")
    return `<span class="src-badge" title="written before the analysis source was recorded">judge not recorded</span>`;
  return "";
}

// The geopolitical lens: topics the correlation engine already scores, ordered by
// how directly they move prices. Labels are short enough to sit in one chip row.
const TOPIC_ORDER = ["conflict", "energy", "sanctions", "shipping", "monetary", "elections"];
const TOPIC_LABELS: Record<string, string> = {
  conflict: "Conflict",
  energy: "Energy",
  sanctions: "Sanctions",
  shipping: "Shipping",
  monetary: "Monetary",
  elections: "Elections",
};
const topicRank = (topic: string): number => {
  const at = TOPIC_ORDER.indexOf(topic);
  return at === -1 ? TOPIC_ORDER.length : at;
};

/** Cut at a word, so a preview never ends mid-syllable. */
function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).replace(/\s+\S*$/, "")}…`;
}

const PAGE = 25;

/** Tickers as one-tap follows; the label is the ticker, the title says what the tap does. */
function followable(tickers: string[]): string {
  return tickers
    .slice(0, 4)
    .map(
      (t) =>
        `<button class="follow" data-kind="ticker" data-value="${escapeHtml(t)}" ` +
        `title="follow ${escapeHtml(t)} on My Desk">${escapeHtml(t)}</button>`,
    )
    .join("");
}

export class SignalFeedPanel extends Panel {
  // The address bar is the source of truth on load: a reload keeps the lens.
  private filtersFromUrl = readFilters(typeof window === "undefined" ? "" : window.location.search);
  private verdictFilter = this.filtersFromUrl.verdict;
  private sectorFilter = this.filtersFromUrl.sector;
  private sourceFilter = this.filtersFromUrl.source;
  private topicFilter = this.filtersFromUrl.topic;
  // Survives re-renders: a live WS push must not silently drop your selection.
  private activeId: number | null = null;
  private lastEvents: EventOut[] = [];
  // Storylines the user opened stay open across re-renders (WS pushes, filters).
  private readonly expanded = new Set<number>();
  private rows = PAGE;
  private remaining = 0;

  constructor(private readonly onSelect: (e: EventOut) => void) {
    super({ id: "feed", title: "News feed", w: 12 });
    // Sector Heat chips re-aim the feed; clicking the active chip again clears it.
    window.addEventListener("worldfin:select-sector", (e) => {
      const sector = (e as CustomEvent<string>).detail;
      if (!sector) return;
      this.sectorFilter = this.sectorFilter === sector ? "" : sector;
      this.syncUrl();
      this.update(this.lastEvents);
    });
    // Source Health rows do the same, so a failing or noisy feed can be isolated.
    window.addEventListener("worldfin:select-source", (e) => {
      const source = (e as CustomEvent<string>).detail;
      if (!source) return;
      this.sourceFilter = this.sourceFilter === source ? "" : source;
      this.syncUrl();
      this.update(this.lastEvents);
    });
  }

  /** The four lens values as one object, for the URL. */
  private filters(): Filters {
    return {
      verdict: this.verdictFilter,
      sector: this.sectorFilter,
      source: this.sourceFilter,
      topic: this.topicFilter,
    };
  }

  /** A filter change is a new address, not a new page. */
  private syncUrl(): void {
    writeFilters(this.filters());
  }

  /** Rows currently rendered and visible, in feed order — what j/k walks. */
  private navigableRows(): HTMLTableRowElement[] {
    return [...this.body.querySelectorAll<HTMLTableRowElement>("table.feed tbody tr")].filter(
      (tr) => !tr.classList.contains("story-expand") && !tr.classList.contains("hidden"),
    );
  }

  clearActive(): void {
    this.activeId = null;
    for (const tr of this.navigableRows()) tr.classList.remove("active");
  }

  private markActive(tr: HTMLTableRowElement, id: number): void {
    for (const row of this.navigableRows()) row.classList.remove("active");
    tr.classList.add("active");
    this.activeId = id;
  }

  /** Move the selection by `delta` rows and select it — the row IS the selection, so
   *  reading down the feed needs one key, not a key plus Enter. */
  moveSelection(delta: number): void {
    const rows = this.navigableRows();
    if (!rows.length) return;
    const at = rows.findIndex((tr) => tr.classList.contains("active"));
    // First press enters at the top going down, at the bottom going up.
    const next = at === -1 ? (delta > 0 ? 0 : rows.length - 1) : at + delta;
    const target = rows[Math.max(0, Math.min(rows.length - 1, next))];
    const id = Number(target.dataset.eventId);
    this.markActive(target, id);
    target.scrollIntoView({ block: "nearest" });
    const event = this.lastEvents.find((e) => e.id === id);
    if (event) this.onSelect(event);
  }

  update(events: EventOut[]): void {
    this.lastEvents = events;
    if (!events.length) {
      this.setContent('<p class="empty">No signals yet.</p>');
      return;
    }
    const verdicts = ["ALL", ...new Set(events.map((e) => e.verdict))];
    const topics = [...new Set(events.flatMap((e) => e.topics ?? []))].sort(
      (a, b) => topicRank(a) - topicRank(b),
    );
    const wrap = document.createElement("div");
    wrap.innerHTML =
      `<div class="feed-filters">` +
      (this.sectorFilter
        ? `<button class="ffilter sector active" data-sector="${escapeHtml(this.sectorFilter)}" title="clear sector filter">Sector: ${escapeHtml(this.sectorFilter)} ✕</button>`
        : "") +
      (this.sourceFilter
        ? `<button class="ffilter sector active" data-source="${escapeHtml(this.sourceFilter)}" title="clear source filter">Source: ${escapeHtml(this.sourceFilter)} ✕</button>`
        : "") +
      verdicts
        .map(
          (v) =>
            `<button class="ffilter${v === this.verdictFilter ? " active" : ""}" data-v="${v}">${v === "ALL" ? "All" : escapeHtml(verdictLabel(v))}</button>`,
        )
        .join("") +
      (topics.length ? `<span class="ffilter-sep"></span>` : "") +
      topics
        .map(
          (t) =>
            `<button class="ffilter topic${t === this.topicFilter ? " active" : ""}" data-topic="${escapeHtml(t)}" title="only signals driven by ${escapeHtml(t)} news">${escapeHtml(TOPIC_LABELS[t] ?? t)}</button>`,
        )
        .join("") +
      (hasFilters(this.filters())
        ? `<button class="ffilter clear-all" data-clear-all="true" title="clear every filter and the address bar">Clear all</button>`
        : "") +
      `</div>`;
    wrap.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest("[data-clear-all]")) {
        this.verdictFilter = "ALL";
        this.sectorFilter = "";
        this.sourceFilter = "";
        this.topicFilter = "";
        this.syncUrl();
        this.update(this.lastEvents);
        return;
      }
      const sectorBtn = (e.target as HTMLElement).closest<HTMLElement>("[data-sector]");
      if (sectorBtn) {
        this.sectorFilter = "";
        this.syncUrl();
        this.update(this.lastEvents);
        return;
      }
      const sourceBtn = (e.target as HTMLElement).closest<HTMLElement>("[data-source]");
      if (sourceBtn) {
        this.sourceFilter = "";
        this.syncUrl();
        this.update(this.lastEvents);
        return;
      }
      const topicBtn = (e.target as HTMLElement).closest<HTMLElement>("[data-topic]");
      if (topicBtn) {
        const topic = topicBtn.dataset.topic ?? "";
        this.topicFilter = this.topicFilter === topic ? "" : topic;
        this.syncUrl();
        this.update(this.lastEvents);
        return;
      }
      const v = (e.target as HTMLElement).closest<HTMLElement>(".ffilter")?.dataset.v;
      if (v) {
        this.verdictFilter = v;
        this.syncUrl();
        this.update(this.lastEvents);
      }
    });
    // A citation is a navigation, not a row selection: catch it above the row handler.
    wrap.addEventListener(
      "click",
      (e) => {
        if ((e.target as HTMLElement).closest("a.cite")) e.stopPropagation();
      },
      true,
    );
    this.remaining = 0;
    wrap.append(this.buildTable(events));
    if (this.remaining > 0) {
      const more = document.createElement("button");
      more.type = "button";
      more.className = "more";
      more.textContent = `Show ${Math.min(PAGE, this.remaining)} more of ${this.remaining}`;
      more.addEventListener("click", () => {
        this.rows += PAGE;
        this.update(this.lastEvents);
      });
      wrap.append(more);
    }
    this.setContent(wrap);
  }

  private buildTable(events: EventOut[]): HTMLTableElement {
    const table = document.createElement("table");
    table.className = "feed compact";
    table.innerHTML = "<thead><tr><th>Signal</th></tr></thead>";
    const tbody = document.createElement("tbody");
    const matchesSector = (e: EventOut): boolean =>
      e.sector === this.sectorFilter ||
      (e.sector_impact ?? "").split(/[/,]/).some((s) => s.trim() === this.sectorFilter);
    const filtered =
      this.verdictFilter === "ALL"
        ? events
        : events.filter((e) => e.verdict === this.verdictFilter);
    const bySector = this.sectorFilter ? filtered.filter(matchesSector) : filtered;
    const byTopic = this.topicFilter
      ? bySector.filter((e) => (e.topics ?? []).includes(this.topicFilter))
      : bySector;
    const shown = this.sourceFilter
      ? byTopic.filter((e) => (e.sources ?? []).includes(this.sourceFilter))
      : byTopic;

    if (!shown.length) {
      const lens = this.sourceFilter || this.sectorFilter || this.topicFilter || this.verdictFilter;
      tbody.innerHTML = `<tr><td class="empty">No stories match ${escapeHtml(verdictLabel(lens))}.</td></tr>`;
      table.append(tbody);
      return table;
    }

    // ── storyline collapse ───────────────────────────────────────────────────
    // Only the unfiltered default view collapses (filters show exact rows: a
    // verdict/sector lens on one story should still list every match). For each
    // multi-member cluster we pick the member that comes first in feed order as
    // the lead row and hide the rest behind its expander — never hide a row
    // whose lead isn't in this view (stale cache or day-scoped load).
    const storylines = window.__wfStorylines ?? [];
    const collapse =
      this.verdictFilter === "ALL" && !this.sectorFilter && !this.sourceFilter && !this.topicFilter;
    const leadOf = new Map<number, Storyline>(); // lead event id → cluster
    const hideIds = new Set<number>(); // member ids rendered under their lead
    if (collapse) {
      const order = new Map(shown.map((e, i) => [e.id, i]));
      const present = new Set(shown.map((e) => e.id));
      for (const cl of storylines) {
        if (cl.size < 2) continue;
        const members = cl.members.filter((m) => present.has(m.id));
        if (members.length < 2) continue;
        const lead = members.reduce((a, b) =>
          (order.get(b.id) ?? Infinity) < (order.get(a.id) ?? Infinity) ? b : a,
        );
        leadOf.set(lead.id, cl);
        for (const m of members) if (m.id !== lead.id) hideIds.add(m.id);
      }
    }

    const byId = new Map(shown.map((e) => [e.id, e]));
    const othersOf = (cl: Storyline, leadId: number): EventOut[] =>
      cl.members.filter((m) => m.id !== leadId && byId.has(m.id)).map((m) => byId.get(m.id)!);

    let rendered = 0; // lead rows count toward the page
    this.remaining = shown.filter((e) => !hideIds.has(e.id)).length - this.rows;
    for (const e of shown) {
      if (rendered >= this.rows) break;
      if (hideIds.has(e.id)) continue;
      tbody.append(this.rowFor(e));
      rendered += 1;
      const cl = leadOf.get(e.id);
      if (!cl) continue;
      const others = othersOf(cl, e.id);
      const open = this.expanded.has(e.id);
      tbody.append(this.expanderRow(e.id, others, open));
      const openClass = open ? "" : " hidden";
      for (const m of others) {
        const tr = this.rowFor(m);
        tr.className = `story-member${openClass}`;
        tbody.append(tr);
      }
    }
    table.append(tbody);
    return table;
  }

  /** One signal row (also used for storylines' collapsed member rows). */
  private rowFor(e: EventOut): HTMLTableRowElement {
    const tr = document.createElement("tr");
    tr.tabIndex = 0;
    tr.dataset.eventId = String(e.id); // j/k resolves the row back to its event
    if (e.id === this.activeId) tr.classList.add("active");
    const link = e.articles?.[0];
    const subject = link
      ? `<a href="${escapeHtml(link)}" target="_blank" rel="noopener" title="open source article">${escapeHtml(e.subject)}</a>`
      : escapeHtml(e.subject);
    const reasoning = e.reasoning
      ? `<div class="row-reasoning">${escapeHtml(clip(e.reasoning, 170))}</div>`
      : "";
    const surging = (window.__wfSuggestions ?? []).filter((s) => e.tickers.includes(s.ticker));
    const badge = surging.length
      ? `<span class="momentum-badge" title="among the most mentioned tickers right now">${escapeHtml(surging.map((s) => s.ticker).join(", "))} in the news</span>`
      : "";
    const nOrder = (e.second_order_effects ?? []).filter(Boolean).length;
    const chainBadge = nOrder
      ? `<span class="chain-badge" title="open the story to read them">${nOrder} knock-on effect${nOrder > 1 ? "s" : ""}</span>`
      : "";
    // Only a directional call earns colour; the rest of the scale stays grey.
    const tone = e.verdict === "INVEST" ? " up" : e.verdict === "PULL_OUT" ? " down" : "";
    const meta = [
      verdictChip(e.verdict),
      `<span title="the model's stated confidence">${Math.round(e.confidence * 100)}% confident</span>`,
      `${timeAgo(e.timestamp)} ago`,
      citeLink(e),
      chainBadge,
      badge,
      sourceBadge(e.analysis_source),
      e.divergence_flag
        ? '<span class="warn" title="the model and the text disagree on direction">divergent</span>'
        : "",
    ].filter(Boolean);
    tr.innerHTML =
      `<td><div class="fr">` +
      `<b class="fr-score${tone}" title="score, from -5 to +5">${e.signal_score > 0 ? "+" : ""}${e.signal_score}</b>` +
      `<div class="fr-main"><div class="subj">${subject}</div>${reasoning}` +
      `<span class="row-meta">${meta.join(" · ")}</span></div>` +
      `<div class="fr-tk">${followable(e.tickers)}</div></div></td>`;
    for (const chip of tr.querySelectorAll<HTMLButtonElement>(".follow")) {
      chip.addEventListener("click", (ev) => {
        ev.stopPropagation(); // a follow is not a row selection
        const value = chip.dataset.value ?? "";
        chip.disabled = true;
        void follow("ticker", value)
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
    }
    tr.addEventListener("click", () => {
      // Text selection means the user is copying, not clicking. Otherwise the whole
      // row selects — including the headline link, which still opens the article in
      // its own tab, so a click can never land on a row and select nothing.
      if (window.getSelection()?.toString()) return;
      this.markActive(tr, e.id); // j/k continues from wherever the click landed
      this.onSelect(e);
    });
    return tr;
  }

  /** "+N sources" expander shown under a storyline's lead row. */
  private expanderRow(leadId: number, others: EventOut[], open: boolean): HTMLTableRowElement {
    const tr = document.createElement("tr");
    tr.className = "story-expand";
    const td = document.createElement("td");
    const btn = document.createElement("button");
    const sources = new Set<string>();
    for (const m of others) for (const s of m.sources ?? []) sources.add(s);
    const n = sources.size || others.length;
    const label = sources.size
      ? [...sources].slice(0, 4).join(", ")
      : others.map((m) => m.subject).join(" · ");
    btn.textContent = `${open ? "▾" : "▸"} +${n} source${n === 1 ? "" : "s"}`;
    btn.title =
      others.length === 1
        ? "same story, one more source"
        : `same story from ${others.length} more rows — ${label}${sources.size > 4 ? "…" : ""}`;
    btn.className = "story-toggle";
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (open) this.expanded.delete(leadId);
      else this.expanded.add(leadId);
      this.update(this.lastEvents); // re-render: toggles .story-member visibility
    });
    td.append(btn);
    tr.append(td);
    return tr;
  }
}
