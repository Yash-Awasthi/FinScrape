// Rates for the landing page. A rate without n, a window and an interval is a claim the
// record cannot support (plan m1.4.3), so a row missing any of them is not drawn at all.
// They live here, not in landing.ts, so the rule is testable without a DOM.

export interface Rate {
  scored: number;
  hit_rate: number;
  sample?: string;
  ci95?: [number, number] | null;
}

export interface AccuracyLike extends Rate {
  window?: { from: string | null; to: string | null };
  vs_spy?: Partial<Record<"d2" | "d4", Rate>>;
}

export interface PlotRow {
  label: string;
  rate: number;
  n: number;
  ci95: [number, number];
}

/** The span the scored calls cover, so a rate is never quoted without a date range. */
export function windowLabel(window?: { from: string | null; to: string | null }): string {
  if (!window?.from) return "no scored calls yet";
  return `${window.from.slice(0, 10)} to ${window.to?.slice(0, 10) ?? "now"}`;
}

/** One row per horizon that has both an interval and at least `minSample` scored calls. */
export function plotRows(acc: AccuracyLike, minSample = 30): PlotRow[] {
  const horizons: Array<[string, Rate | undefined]> = [
    ["Next day", acc],
    ["After 2 days, against the S&amp;P 500", acc.vs_spy?.d2],
    ["After 4 days, against the S&amp;P 500", acc.vs_spy?.d4],
  ];
  return horizons.flatMap(([label, r]) =>
    r?.ci95 && r.scored >= minSample
      ? [{ label, rate: r.hit_rate, n: r.scored, ci95: r.ci95 }]
      : [],
  );
}
