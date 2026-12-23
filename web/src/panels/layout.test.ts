import { describe, expect, it, vi } from "vite-plus/test";

import { VIEWS, allPanelIds } from "../app/variants";
import { PanelLayoutManager } from "./layout";
import { Panel } from "./panel";

const panel = (id: string) => new Panel({ id, title: id, w: 6 });

describe("VIEWS", () => {
  it("puts each panel in exactly one view", () => {
    const ids = allPanelIds();
    expect(ids).toHaveLength(new Set(ids).size);
  });

  it.each(Object.entries(VIEWS))("%s fills whole 12-column rows", (_, view) => {
    // Bands lay out in order; a band that does not sum to 12 leaves a ragged gap.
    let row = 0;
    for (const slot of view.slots) {
      expect(slot.w).toBeGreaterThan(0);
      expect(slot.w).toBeLessThanOrEqual(12);
      row = (row + slot.w) % 12;
    }
    expect(row).toBe(0);
  });
});

describe("applyVariant", () => {
  it("shows the listed panels and hides the rest", () => {
    const layout = new PanelLayoutManager();
    layout.add(panel("a"));
    layout.add(panel("b"));
    layout.applyVariant([{ id: "a", w: 6 }]);
    expect(layout.get("a")!.el.style.display).toBe("");
    expect(layout.get("b")!.el.style.display).toBe("none");
  });
});

describe("the rail", () => {
  it("moves a rail slot beside the grid and back again", () => {
    const layout = new PanelLayoutManager();
    layout.rail = document.createElement("div");
    const a = layout.add(panel("a"));
    layout.applyVariant([{ id: "a", w: 12, rail: true }]);
    expect(a.el.parentElement).toBe(layout.rail);
    layout.applyVariant([{ id: "a", w: 12 }]);
    expect(a.el.parentElement).toBe(layout.el);
  });

  it("keeps rail slots in the grid when there is no rail", () => {
    const layout = new PanelLayoutManager();
    const a = layout.add(panel("a"));
    layout.applyVariant([{ id: "a", w: 12, rail: true }]);
    expect(a.el.parentElement).toBe(layout.el);
  });
});

describe("checkViews", () => {
  it("warns about a registered panel no view shows", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const layout = new PanelLayoutManager();
    layout.add(panel("shown"));
    layout.add(panel("forgotten"));
    layout.checkViews(["shown"]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("forgotten"));
    warn.mockRestore();
  });

  it("warns about a view naming a panel that does not exist", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const layout = new PanelLayoutManager();
    layout.add(panel("real"));
    layout.checkViews(["real", "ghost"]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("ghost"));
    warn.mockRestore();
  });
});
