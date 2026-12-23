import { describe, expect, it } from "vite-plus/test";

import { plotRows, windowLabel } from "./rates";
import { SNAPSHOT_ACCURACY, SNAPSHOT_CALLS } from "./snapshot";

// plan m1.4.3: no rate on the landing page without n, the window it covers and an
// interval. plotRows is the whole surface for that rule.

const rate = (scored: number, ci95: [number, number] | null = [0.45, 0.73]) => ({
  scored,
  hit_rate: 0.6,
  ci95,
});

describe("landing rates", () => {
  it("draws a horizon with its sample size and interval", () => {
    const rows = plotRows({ ...rate(42), vs_spy: { d4: rate(40) } });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({ label: "Next day", rate: 0.6, n: 42, ci95: [0.45, 0.73] });
    expect(rows[1].label).toContain("After 4 days");
  });

  it("draws nothing below the minimum sample", () => {
    expect(plotRows(rate(29))).toEqual([]);
    expect(plotRows(rate(30))).toHaveLength(1);
  });

  it("draws nothing without an interval", () => {
    expect(plotRows(rate(400, null))).toEqual([]);
  });

  it("names a missing window rather than inventing one", () => {
    expect(windowLabel(undefined)).toBe("no scored calls yet");
    expect(windowLabel({ from: null, to: null })).toBe("no scored calls yet");
    expect(windowLabel({ from: "2026-11-01T00:00:00", to: null })).toBe("2026-11-01 to now");
  });
});

describe("the saved copy", () => {
  it("holds the three horizons and a window", () => {
    expect(plotRows(SNAPSHOT_ACCURACY)).toHaveLength(3);
    expect(windowLabel(SNAPSHOT_ACCURACY.window)).toBe("2026-06-24 to 2026-11-01");
  });

  it("shows misses as well as hits", () => {
    expect(new Set(SNAPSHOT_CALLS.map((c) => c.correct4))).toEqual(new Set([true, false]));
  });
});
