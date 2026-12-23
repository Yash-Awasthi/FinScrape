import { describe, expect, it, vi } from "vite-plus/test";

import type { Sector } from "../api";
import { CalendarPanel, everyDay, mergeSpellings } from "./panels";

const sector = (name: string, event_count: number, avg_score: number): Sector =>
  ({
    sector: name,
    event_count,
    avg_score,
    top_tickers: [],
    bull_bear_ratio: null,
  }) as unknown as Sector;

const painted = () => new Promise((r) => requestAnimationFrame(() => r(null)));

describe("everyDay", () => {
  it("puts the empty days back, oldest first", () => {
    const days = everyDay([
      { day: "2026-11-02", count: 4 },
      { day: "2026-10-30", count: 7 },
    ]);
    expect(days.map((d) => [d.day, d.count])).toEqual([
      ["2026-10-30", 7],
      ["2026-10-31", 0],
      ["2026-11-01", 0],
      ["2026-11-02", 4],
    ]);
  });
});

describe("mergeSpellings", () => {
  it("adds the counts and weights the average", () => {
    const [first, second] = mergeSpellings([
      sector("energy", 20, 1),
      sector("real_estate", 30, -1),
      sector("real estate", 10, 3),
    ]);
    expect(first).toMatchObject({ sector: "real_estate", event_count: 40, avg_score: 0 });
    expect(second.sector).toBe("energy");
  });
});

describe("CalendarPanel", () => {
  it("loads the picked day and offers the way back", async () => {
    const pick = vi.fn();
    const panel = new CalendarPanel(pick);
    document.body.append(panel.el);
    panel.update([
      { day: "2026-11-01", count: 4 },
      { day: "2026-11-02", count: 2 },
    ]);
    await painted();
    expect(panel.body.querySelector(".cal-latest")).toBeNull();
    panel.body.querySelector<HTMLElement>('[data-day="2026-11-01"]')!.click();
    expect(pick).toHaveBeenLastCalledWith("2026-11-01");
    await painted();
    expect(panel.body.textContent).toContain("Showing 2026-11-01, 4 stories");
    panel.body.querySelector<HTMLElement>(".cal-latest")!.click();
    expect(pick).toHaveBeenLastCalledWith("");
  });
});
