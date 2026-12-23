import "./styles.css";

import { initTheme } from "./theme";

import { api } from "./api";
import { VIEWS, allPanelIds, isView, type ViewId } from "./app/variants";
import { Shell } from "./app/shell";
import { BreakingNewsBanner } from "./components/banner";
import { Freshness } from "./components/freshness";
import { Inspector } from "./components/inspector";
import type { GlobeView } from "./globe/globe";
import type { EventOut } from "./api";
import { RefreshLoop } from "./live";
import { PanelLayoutManager } from "./panels/layout";
import { DeskPanel, ExposurePanel } from "./panels/desk";
import { Panel } from "./panels/panel";
import {
  AccuracyPanel,
  CalendarPanel,
  CandlesPanel,
  CorrelationPanel,
  OutcomesPanel,
  PredictionPanel,
  ScenarioPanel,
  SectorPanel,
  SourceHealthPanel,
  StatsPanel,
  SuggestionsPanel,
} from "./panels/panels";
import { LiveTvPanel } from "./panels/livetv";
import { MarketPanel } from "./panels/market";
import { SignalFeedPanel } from "./panels/signal-feed";
import { parseRoute } from "./app/routes";
import { EventPageView } from "./pages/event";
import { ScenarioPageView } from "./pages/scenario";
import { NotificationsPageView } from "./pages/notifications";
import { AlertsPageView } from "./pages/alerts";
import { installPermalinks } from "./pages/permalink";
import { Store } from "./state";
import { RealtimeClient, wsUrl, type WSMessage } from "./ws";

initTheme();
const store = new Store();
const inspector = new Inspector(() => store.select(null));
const banner = new BreakingNewsBanner();
const freshness = new Freshness();

const views = Object.entries(VIEWS).map(([id, v]) => ({ id, label: v.label }));
const shell = new Shell(
  () => void loadAll(),
  views,
  (id) => showView(id),
);
const layout = new PanelLayoutManager();

const feedPanel = new SignalFeedPanel((e) => store.select(e));
const globePanel = new Panel({ id: "globe", title: "Globe", w: 12 });
const deskPanel = new DeskPanel((e) => store.select(e));
const exposurePanel = new ExposurePanel();
const statsPanel = new StatsPanel();
const datesPanel = new CalendarPanel((day) => void (day ? loadDay(day) : loadAll()));
const scenarioPanel = new ScenarioPanel();
const suggestionsPanel = new SuggestionsPanel();
const candlesPanel = new CandlesPanel(
  () => store.get().events,
  (e) => store.select(e),
);
const sectorPanel = new SectorPanel();
const accuracyPanel = new AccuracyPanel();
const predictionPanel = new PredictionPanel();
const outcomesPanel = new OutcomesPanel();
const sourceHealthPanel = new SourceHealthPanel();
const correlationPanel = new CorrelationPanel();
const marketPanel = new MarketPanel();
const liveTvPanel = new LiveTvPanel();

for (const p of [
  scenarioPanel,
  feedPanel,
  globePanel,
  deskPanel,
  exposurePanel,
  statsPanel,
  datesPanel,
  suggestionsPanel,
  candlesPanel,
  sectorPanel,
  accuracyPanel,
  predictionPanel,
  outcomesPanel,
  sourceHealthPanel,
  correlationPanel,
  marketPanel,
  liveTvPanel,
]) {
  layout.add(p);
}
layout.checkViews(allPanelIds());

const app = document.getElementById("app")!;
shell.mount(app);
shell.bannerSlot.append(freshness.el, banner.el);
layout.mount(shell.grid);
shell.railSlot.append(inspector.el);
layout.rail = shell.railSlot;
const eventPage = new EventPageView();
const scenarioPage = new ScenarioPageView();
const alertsPage = new AlertsPageView();
const notificationsPage = new NotificationsPageView();
shell.content.append(eventPage.el, scenarioPage.el, alertsPage.el, notificationsPage.el);

let currentView: ViewId = "today";

function showView(id: string): void {
  const view: ViewId = isView(id) ? id : "today";
  currentView = view;
  if (view !== "live") liveTvPanel.stop();
  layout.applyVariant(VIEWS[view].slots);
  shell.setView(view);
  if (location.hash !== `#${view}`) history.replaceState(null, "", `#${view}`);
  // Returning to Today leaves a day-filtered feed behind and resumes the live one.
  if (view === "today" && dayScope) {
    dayScope = false;
    void loadAll();
  }
  // The globe only exists on Today: a visitor who lands on Tickers, Track record or
  // Sources never downloads its 1.8MB chunk. It measures its panel on arrival, since
  // the panel has no size while its view is hidden.
  if (view === "today") {
    ensureGlobe();
    requestAnimationFrame(sizeGlobe);
  }
}
// A detail route owns the main area; a tab click leaves it and returns to the grid.
function route(): boolean {
  const r = parseRoute(location.pathname, location.hash);
  if (r) liveTvPanel.stop();
  if (r?.kind === "event") {
    shell.root.classList.add("routed");
    scenarioPage.hide();
    alertsPage.hide();
    notificationsPage.hide();
    void eventPage.load(r.id);
    return true;
  }
  if (r?.kind === "scenario") {
    shell.root.classList.add("routed");
    eventPage.hide();
    alertsPage.hide();
    notificationsPage.hide();
    void scenarioPage.load(r.id);
    return true;
  }
  if (r?.kind === "alerts") {
    shell.root.classList.add("routed");
    eventPage.hide();
    scenarioPage.hide();
    void alertsPage.load();
    return true;
  }
  // The notification centre has no route kind yet (app/routes.ts is another unit's file),
  // so its path is matched here, the same shape as the alerts page.
  if (!r && location.pathname.replace(/\/+$/, "") === "/app/notifications") {
    liveTvPanel.stop();
    shell.root.classList.add("routed");
    eventPage.hide();
    scenarioPage.hide();
    alertsPage.hide();
    void notificationsPage.load();
    return true;
  }
  shell.root.classList.remove("routed");
  eventPage.hide();
  scenarioPage.hide();
  alertsPage.hide();
  notificationsPage.hide();
  return false;
}
window.addEventListener("hashchange", () => {
  if (!route()) showView(location.hash.slice(1));
});
window.addEventListener("popstate", () => {
  if (!route()) showView(location.hash.slice(1));
});

// globe.gl (+three.js) is ~1.8MB — its own chunk, imported on the first Today view
// rather than on module load, so the shell paints before it is even requested.
let globe: GlobeView | null = null;
let markFeedPainted = (): void => {};
const feedPainted = new Promise<void>((resolve) => {
  markFeedPainted = resolve;
  window.setTimeout(resolve, 4000); // a slow or dead API must not cost the globe
});
let globeLoading = false;
function sizeGlobe(): void {
  if (!globe) return;
  const r = globePanel.body.getBoundingClientRect();
  if (r.width && r.height) globe.resize(r.width, r.height);
}
function ensureGlobe(): void {
  // Guard on the current view as well as the instance: the import resolves a moment
  // later, and a fast click to another view should not mount a globe off-screen.
  if (globe || globeLoading || currentView !== "today") return;
  globeLoading = true;
  // Building the outlines holds the main thread, so the feed gets painted first.
  void feedPainted
    .then(() => import("./globe/globe"))
    .then(({ GlobeView }) => {
      globeLoading = false;
      if (currentView !== "today") return;
      globePanel.body.replaceChildren();
      globe = new GlobeView(globePanel.body, (e) => store.select(e));
      sizeGlobe();
      globe.setEvents(store.get().events);
    });
}
window.addEventListener("resize", sizeGlobe);

// The globe re-creates its meshes on setEvents — only feed it when the event
// array actually changed (loads / WS pushes), never on row clicks/selection.
let lastGlobeEvents: EventOut[] | null = null;
let lastSelectedId: number | null = null;
let hadSelection = false;
store.subscribe((s) => {
  shell.setConnection(s.connection);
  const hasSelection = s.selected !== null;
  if (hasSelection !== hadSelection) {
    hadSelection = hasSelection;
    shell.root.classList.toggle("has-selection", hasSelection);
    requestAnimationFrame(sizeGlobe); // the globe gives the story some of its height
  }
  if (s.events !== lastGlobeEvents) {
    lastGlobeEvents = s.events;
    feedPanel.update(s.events);
    globe?.setEvents(s.events);
  }
  if (s.stats) {
    statsPanel.update(s.stats);
    freshness.update(s.stats);
  }
  correlationPanel.update(s.correlations);
  banner.update(s.correlations);
  if (s.selected && s.selected.id !== lastSelectedId) {
    lastSelectedId = s.selected.id;
    inspector.show(s.selected);
  } else if (!s.selected && lastSelectedId !== null) {
    lastSelectedId = null;
    inspector.reset();
    feedPanel.clearActive();
  }
});

// j/k walks the feed, Esc clears. Ignored while typing or while the palette is open,
// so the command bar and the chart's symbol input keep their keys.
window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if ((e.target as HTMLElement | null)?.closest("input, textarea, select")) return;
  if (!document.querySelector(".palette.hidden")) return;
  if (e.key === "j") {
    e.preventDefault();
    feedPanel.moveSelection(1);
  } else if (e.key === "k") {
    e.preventDefault();
    feedPanel.moveSelection(-1);
  } else if (e.key === "Escape") {
    store.select(null);
  }
});

async function loadAll(): Promise<void> {
  // A full load means the live feed, not a calendar day.
  dayScope = false;
  exposurePanel.update([]);
  // The free host has one CPU: what is on screen asks first, the other views after it.
  const visible = new Set(VIEWS[currentView].slots.map((s) => s.id));
  const own = [
    deskPanel,
    scenarioPanel,
    marketPanel,
    suggestionsPanel,
    sectorPanel,
    accuracyPanel,
    predictionPanel,
    outcomesPanel,
    sourceHealthPanel,
  ];
  const first = Promise.allSettled(own.filter((p) => visible.has(p.cfg.id)).map((p) => p.load()));
  // allSettled: one missing backend endpoint must never blank the whole load.
  const [events, stats, correlations, dates] = await Promise.allSettled([
    api.events({ limit: 200 }),
    api.stats(),
    api.correlations(),
    api.dates(),
  ]);
  if (events.status === "fulfilled") store.setEvents(events.value);
  // One frame to render the rows, one more for the browser to paint them.
  requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(markFeedPainted, 50)));
  if (stats.status === "fulfilled") {
    store.setStats(stats.value);
    refresher.note(stats.value);
  }
  if (correlations.status === "fulfilled") store.setCorrelations(correlations.value);
  if (dates.status === "fulfilled") datesPanel.update(dates.value);
  // Momentum badges and storyline collapse need these before the feed's last render.
  const [suggestions, storylines] = await Promise.allSettled([
    api.suggestions(10),
    api.storylines(),
  ]);
  window.__wfSuggestions = (suggestions.status === "fulfilled" && suggestions.value) || [];
  window.__wfStorylines = (storylines.status === "fulfilled" && storylines.value) || [];
  feedPanel.update(store.get().events);
  // The chart opens on the most-covered ticker rather than a fixed symbol.
  const top = window.__wfSuggestions[0]?.ticker;
  if (top) candlesPanel.setSymbol(top);
  await Promise.allSettled([first, candlesPanel.load()]);
  await Promise.allSettled(own.filter((p) => !visible.has(p.cfg.id)).map((p) => p.load()));
}

async function loadDay(day: string): Promise<void> {
  // Polling must not overwrite a calendar view with the latest feed.
  dayScope = true;
  try {
    store.setEvents(await api.events({ date: day, limit: 200 }));
    store.setCorrelations(await api.correlations(day));
  } catch (err) {
    console.error("day load failed", err);
  }
}

function onMessage(msg: WSMessage): void {
  if (msg.type === "init" && msg.events) store.setEvents(msg.events);
  else if (msg.type === "new_events" && msg.events) store.addEvents(msg.events);
  if (msg.stats) {
    store.setStats(msg.stats);
    refresher.note(msg.stats);
  }
}

(window as unknown as { __wfEvents?: EventOut[] }).__wfEvents = [];
store.subscribe((s) => {
  (window as unknown as { __wfEvents?: EventOut[] }).__wfEvents = s.events;
});
// Any ticker chip opens the Tickers view with that symbol charted.
window.addEventListener("worldfin:select-symbol", () => showView("tickers"));
// Sector chips and source rows filter the feed, which lives on Today.
window.addEventListener("worldfin:select-sector", () => showView("today"));
window.addEventListener("worldfin:select-source", () => showView("today"));
window.addEventListener("worldfin:search-events", (e) => {
  const q = (e as CustomEvent<string>).detail;
  const hit = store
    .get()
    .events.find(
      (ev) =>
        ev.subject.toLowerCase().includes(q) || ev.tickers.some((t) => t.toLowerCase().includes(q)),
    );
  if (hit) {
    showView("today");
    store.select(hit);
  }
});
// The prediction panel's calibration grows as outcomes score themselves.
window.setInterval(() => {
  if (predictionPanel.el.offsetParent) void predictionPanel.load();
}, 60_000);
// The market tape is intraday, so it refreshes every minute while its view is visible.
window.setInterval(() => {
  if (!document.hidden && marketPanel.el.offsetParent) void marketPanel.load();
}, 60_000);
const rt = new RealtimeClient(wsUrl(), onMessage, (status) => store.setConnection(status));

// Worker-ingested events never reach WS clients without Redis, so poll the cheap
// stats endpoint and reload only when a write actually landed. Paused on hidden
// tabs and on a calendar day; a visible tab polls immediately when it comes back.
let dayScope = false;
const refresher = new RefreshLoop(
  () => api.stats(),
  async (stats) => {
    // Ask only for rows newer than the newest id already on screen, then merge: the
    // 60 s poll should not re-download 200 unchanged events (plan M3.3). An empty
    // feed has no id to ask from, so the first poll falls back to the full window.
    const known = store.get().events.reduce((max, e) => Math.max(max, e.id), 0);
    const [events, correlations] = await Promise.all([
      api.events(known ? { since_id: known, limit: 200 } : { limit: 200 }),
      api.correlations(),
    ]);
    store.setStats(stats);
    if (known) store.addEvents(events);
    else store.setEvents(events);
    store.setCorrelations(correlations);
  },
);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void refresher.tick();
});

if (!route()) {
  showView(location.hash.slice(1) || installPermalinks().view);
  void loadAll();
}
rt.connect();
refresher.start();
