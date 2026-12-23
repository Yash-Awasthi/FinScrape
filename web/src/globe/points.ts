// Pure event→globe-point mapping (no globe.gl/WebGL import, so it's unit-testable).

import { type EventOut, verdictColor } from "../api";
import { verdictLabel } from "../verdict-chip";

export interface GlobePoint {
  id: number;
  lat: number;
  lng: number;
  color: string;
  label: string;
  size: number;
  event: EventOut;
}

export function toPoints(events: EventOut[]): GlobePoint[] {
  return events
    .filter((e) => e.lat != null && e.lon != null)
    .map((e) => ({
      id: e.id,
      lat: e.lat as number,
      lng: e.lon as number,
      color: verdictColor(e.verdict),
      label: `${verdictLabel(e.verdict)} ${e.signal_score >= 0 ? "+" : ""}${e.signal_score} — ${e.subject}`,
      // bar height: stronger signals rise higher; zero-score events stay nubs
      size: 0.015 + Math.min(0.35, Math.abs(e.signal_score) / 12),
      event: e,
    }));
}
