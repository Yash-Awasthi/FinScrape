// The dashboard has six views. Each tiles the 12-column grid band by band in the
// order listed; every band sums to 12 and every registered panel sits in exactly one
// view. `layout.test.ts` asserts both, because a mistake hides a panel silently.

export interface PanelSlot {
  id: string;
  w: number;
  /** Sits in the side rail with the picked story instead of the main column. */
  rail?: true;
}

export type ViewId = "today" | "live" | "desk" | "tickers" | "record" | "sources";

export const VIEWS: Record<ViewId, { label: string; slots: PanelSlot[] }> = {
  today: {
    label: "Today",
    slots: [
      // Pick a day, read its stories; where they happened and what they add up to
      // sit beside them.
      { id: "calendar", w: 12 },
      { id: "feed", w: 12 },
      { id: "globe", w: 12, rail: true },
      { id: "scenarios", w: 12, rail: true },
      { id: "stats", w: 12, rail: true },
    ],
  },
  live: {
    label: "Live TV",
    slots: [{ id: "livetv", w: 12 }],
  },
  desk: {
    label: "My Desk",
    slots: [
      // The followed feed first; the tally beside it is a counter, not a recommendation.
      { id: "desk", w: 8 },
      { id: "exposure", w: 4 },
    ],
  },
  tickers: {
    label: "Tickers",
    slots: [
      { id: "market", w: 12 },
      { id: "suggestions", w: 4 },
      { id: "candles", w: 8 },
      { id: "sectors", w: 12 },
    ],
  },
  record: {
    label: "Track record",
    slots: [
      { id: "accuracy", w: 6 },
      { id: "prediction", w: 6 },
      { id: "outcomes", w: 12 },
    ],
  },
  sources: {
    label: "Sources",
    slots: [
      { id: "sources", w: 6 },
      { id: "correlations", w: 6 },
    ],
  },
};

export function isView(id: string): id is ViewId {
  return id in VIEWS;
}

export function allPanelIds(): string[] {
  return Object.values(VIEWS).flatMap((v) => v.slots.map((s) => s.id));
}
