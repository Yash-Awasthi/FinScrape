// Thin globe.gl wrapper: events as colored 3D columns by lat/lon,
// altitude from |signal_score|, color from verdict, click selects. The land is drawn
// from bundled outlines, so no texture is fetched from a third party.

import Globe, { type GlobeInstance } from "globe.gl";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import countries from "world-atlas/countries-110m.json";
import type { EventOut } from "../api";
import { THEME_EVENT } from "../theme";
import { cssVar, resolveColor } from "../tokens";
import { type GlobePoint, toPoints } from "./points";

const atlas = countries as unknown as Topology<{ countries: GeometryCollection }>;
const LAND = feature(atlas, atlas.objects.countries).features;

interface FlatMaterial {
  color: { set(color: string): void };
  emissive: { set(color: string): void };
  emissiveIntensity: number;
  shininess: number;
}

export class GlobeView {
  private globe: GlobeInstance;
  private events: EventOut[] = [];

  constructor(container: HTMLElement, onSelect: (e: EventOut) => void) {
    this.globe = new Globe(container)
      .showAtmosphere(false)
      .polygonsData(LAND)
      .polygonAltitude(0.006)
      .polygonCapCurvatureResolution(10)
      .polygonsTransitionDuration(0)
      .pointLat("lat")
      .pointLng("lng")
      .pointColor("color")
      // points render as 3D columns: altitude IS the bar height
      .pointAltitude("size")
      .pointRadius(0.7)
      .pointLabel("label")
      .onPointClick((p: object) => onSelect((p as GlobePoint).event));
    this.globe.pointOfView({ lat: 26, lng: 32, altitude: 1.75 });
    this.paint();
    window.addEventListener(THEME_EVENT, () => {
      this.paint();
      this.setEvents(this.events);
    });

    const controls = this.globe.controls() as {
      autoRotate: boolean;
      autoRotateSpeed: number;
      enableZoom: boolean;
    };
    // The wheel scrolls the page; a drag turns the globe.
    controls.enableZoom = false;
    // The globe never stops turning, so respect the OS setting that asks it to. The
    // listener keeps a mid-session change honest instead of requiring a reload.
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const applyMotion = (): void => {
      controls.autoRotate = !motion.matches;
      controls.autoRotateSpeed = 0.3;
    };
    applyMotion();
    motion.addEventListener("change", applyMotion);
  }

  private paint(): void {
    const token = (name: string): string => resolveColor(cssVar(name));
    // Emissive only, so the sea is exactly the token: a map, not a lit marble.
    const ocean = this.globe.globeMaterial() as unknown as FlatMaterial;
    ocean.color.set("black");
    ocean.emissive.set(token("--ocean"));
    ocean.emissiveIntensity = 1;
    ocean.shininess = 0;
    this.globe
      .backgroundColor(token("--bg"))
      .polygonCapColor(() => token("--land"))
      .polygonSideColor(() => token("--land"))
      .polygonStrokeColor(() => token("--coast"));
  }

  setEvents(events: EventOut[]): void {
    this.events = events;
    this.globe.pointsData(toPoints(events).map((p) => ({ ...p, color: resolveColor(p.color) })));
  }

  resize(w: number, h: number): void {
    this.globe.width(w).height(h);
  }
}
