// App shell: header (brand, view tabs, live clock, connection dot, refresh) + banner slot.

import "./mobile.css";
import { animateViewChange } from "./motion";
import { toggleTheme } from "../theme";
import { escapeHtml } from "../util";
import { offlineNotice } from "../components/view-state";
import { actionBar } from "../components/actions";
import type { WSStatus } from "../ws";

export class Shell {
  readonly root: HTMLElement;
  readonly content: HTMLElement;
  readonly grid: HTMLElement;
  readonly railSlot: HTMLElement;
  readonly bannerSlot: HTMLElement;
  private dot: HTMLElement;
  private clock: HTMLElement;
  private tabs: HTMLElement;
  // Set by installPalette so the overflow menu can open the same search.
  private openPalette: () => void = () => {};
  // The socket dropping must not blank the view; the last data stays and this strip explains it.
  private offline: HTMLElement | null = null;

  constructor(
    onRefresh: () => void,
    views: Array<{ id: string; label: string }>,
    onView: (id: string) => void,
  ) {
    this.root = document.createElement("div");
    this.root.className = "app";

    const header = document.createElement("header");
    header.className = "app-head";

    const brand = document.createElement("a");
    brand.className = "brand";
    brand.href = "/";
    brand.title = "About FinScrape";
    brand.textContent = "FinScrape";

    this.clock = document.createElement("time");
    this.clock.className = "clock";

    this.dot = document.createElement("span");
    this.dot.className = "conn-dot";
    this.dot.setAttribute("role", "status");
    this.dot.setAttribute("aria-label", "realtime connecting");
    this.dot.title = "realtime connection";

    // One primary action for the view; search and link-copy live in the overflow.
    const actions = actionBar({
      primary: {
        label: "\u21bb",
        title: "Refresh feed and panels",
        className: "refresh",
        run: onRefresh,
      },
      secondary: [
        {
          label: "Search events",
          title: "Search or chart a symbol (Ctrl+K)",
          run: () => this.openPalette(),
        },
        {
          label: "Copy view link",
          title: "Copy this view's address",
          run: () => void navigator.clipboard?.writeText(window.location.href),
        },
        {
          label: "Light or dark",
          title: "Switch between the light and dark theme",
          run: () => void toggleTheme(),
        },
        {
          label: "Alert rules",
          title: "Get a Telegram message when a story matches",
          run: () => window.location.assign("/app/alerts"),
        },
        {
          label: "Notifications",
          title: "Alerts that have fired",
          run: () => window.location.assign("/app/notifications"),
        },
      ],
    });

    this.tabs = document.createElement("nav");
    this.tabs.className = "tabs";
    this.tabs.setAttribute("aria-label", "views");
    for (const v of views) {
      const a = document.createElement("a");
      a.href = `#${v.id}`;
      a.dataset.view = v.id;
      a.textContent = v.label;
      a.addEventListener("click", (e) => {
        e.preventDefault();
        onView(v.id);
      });
      this.tabs.append(a);
    }

    const left = document.createElement("div");
    left.className = "head-left";
    left.append(brand, this.tabs);

    const right = document.createElement("div");
    right.className = "head-right";
    right.append(this.clock, this.dot, actions);
    header.append(left, right);

    this.bannerSlot = document.createElement("div");
    this.bannerSlot.className = "banner-slot";

    this.content = document.createElement("main");
    this.content.className = "app-main";
    // Panels scroll; the inspector rail sticks beside them.
    this.grid = document.createElement("div");
    this.grid.className = "app-grid";
    this.railSlot = document.createElement("div");
    this.railSlot.className = "app-rail";
    this.content.append(this.grid, this.railSlot);

    this.root.append(header, this.bannerSlot, this.content);
    this.startClock();
    this.installPalette();
  }

  setView(id: string): void {
    const previous = this.content.dataset.view ?? null;
    this.content.dataset.view = id;
    animateViewChange(this.content, previous, id);
    for (const a of this.tabs.querySelectorAll<HTMLElement>("a")) {
      if (a.dataset.view === id) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
  }

  setConnection(status: WSStatus): void {
    this.dot.dataset.status = status;
    this.dot.setAttribute("aria-label", `realtime ${status}`);
    const down = status === "closed";
    if (down && !this.offline) {
      this.offline = offlineNotice();
      // Prepend: the freshness banner already owns the slot's later children.
      this.bannerSlot.prepend(this.offline);
    } else if (!down && this.offline) {
      this.offline.remove();
      this.offline = null;
    }
  }

  private startClock(): void {
    const tick = () => {
      this.clock.textContent = new Date().toUTCString().slice(17, 25) + " UTC";
    };
    tick();
    setInterval(tick, 1000);
  }

  // ⌘K / Ctrl+K palette: chart any symbol, or find an event by subject or ticker.
  private installPalette(): void {
    const overlay = document.createElement("div");
    overlay.className = "palette hidden";
    const input = document.createElement("input");
    input.setAttribute("aria-label", "Search stories or chart a symbol");
    input.placeholder = "chart XOM · or search events…";
    const results = document.createElement("div");
    results.className = "palette-results";
    overlay.append(input, results);

    const run = (raw: string): void => {
      const cmd = raw.trim();
      if (!cmd) return;
      overlay.classList.add("hidden");
      input.value = "";
      const [verb, ...rest] = cmd.split(/\s+/);
      const arg = rest.join(" ").toUpperCase();
      const lower = verb.toLowerCase();
      if (lower === "chart" && arg) {
        window.dispatchEvent(new CustomEvent("worldfin:select-symbol", { detail: arg }));
      } else {
        window.dispatchEvent(
          new CustomEvent("worldfin:search-events", { detail: cmd.toLowerCase() }),
        );
      }
    };

    // live suggestions from the events store
    const suggest = (): void => {
      const q = input.value.toLowerCase().trim();
      const events =
        (window as unknown as { __wfEvents?: Array<{ subject: string; tickers: string[] }> })
          .__wfEvents ?? [];
      const hits = events
        .filter((e) => !q || e.subject.toLowerCase().includes(q))
        .slice(0, 6)
        .map((e) => `<button type="button" class="palette-item">${escapeHtml(e.subject)}</button>`)
        .join("");
      results.innerHTML = hits;
    };
    results.addEventListener("click", (e) => {
      const item = (e.target as HTMLElement).closest<HTMLElement>(".palette-item");
      if (item) run(item.textContent ?? "");
    });
    input.addEventListener("input", suggest);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") run(input.value);
    });

    this.root.append(overlay);
    this.openPalette = () => {
      overlay.classList.remove("hidden");
      input.focus();
      input.select();
      suggest();
    };
    window.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        this.openPalette();
      } else if (e.key === "Escape") {
        overlay.classList.add("hidden");
      }
    });
  }

  mount(parent: HTMLElement): void {
    parent.append(this.root);
  }
}
