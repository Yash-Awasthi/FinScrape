import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { CHANNELS, embedUrl } from "../data/channels";
import { LiveTvPanel } from "./livetv";

type Handler = (event: string, data: { fatal: boolean }) => void;

const hls = vi.hoisted(() => ({
  made: [] as Array<{ url: string; destroyed: boolean; on: Map<string, Handler> }>,
  supported: true,
}));

vi.mock("hls.js", () => ({
  default: class {
    static Events = { ERROR: "error", MANIFEST_PARSED: "parsed" };
    static isSupported = () => hls.supported;
    private rec = { url: "", destroyed: false, on: new Map<string, Handler>() };
    constructor() {
      hls.made.push(this.rec);
    }
    on(event: string, fn: Handler) {
      this.rec.on.set(event, fn);
    }
    loadSource(url: string) {
      this.rec.url = url;
    }
    attachMedia() {}
    destroy() {
      this.rec.destroyed = true;
    }
  },
}));

const both = CHANNELS.find((c) => c.hls && c.youtube)!;
const streamOnly = CHANNELS.find((c) => c.hls && !c.youtube)!;
const embedOnly = CHANNELS.find((c) => !c.hls && c.youtube)!;

let panel: LiveTvPanel;
const pressed = () =>
  [...panel.el.querySelectorAll<HTMLElement>('.tv-pick[aria-pressed="true"]')].map(
    (b) => b.dataset.channel,
  );

beforeEach(() => {
  hls.made.length = 0;
  hls.supported = true;
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  panel = new LiveTvPanel();
});

describe("the channel list", () => {
  it("gives every channel an https source and a unique name", () => {
    expect(new Set(CHANNELS.map((c) => c.name)).size).toBe(CHANNELS.length);
    for (const c of CHANNELS) {
      expect(c.hls ?? c.youtube, c.name).toBeTruthy();
      expect(c.site).toMatch(/^https:/);
      if (c.hls) expect(c.hls).toMatch(/^https:.+\.m3u8$/);
      if (c.youtube) expect(c.youtube).toMatch(/^UC[\w-]{22}$/);
    }
  });

  it("loads nothing until a channel is picked", () => {
    expect(panel.el.querySelectorAll(".tv-pick")).toHaveLength(CHANNELS.length);
    expect(panel.el.querySelector("video, iframe")).toBeNull();
    expect(hls.made).toHaveLength(0);
  });
});

describe("playing", () => {
  it("plays the broadcaster's stream and marks the channel", async () => {
    await panel.play(both);
    expect(hls.made[0].url).toBe(both.hls);
    expect(panel.el.querySelectorAll("video")).toHaveLength(1);
    expect(pressed()).toEqual([both.name]);
  });

  it("uses the YouTube embed when there is no stream", async () => {
    await panel.play(embedOnly);
    expect(panel.el.querySelector("iframe")!.src).toBe(embedUrl(embedOnly.youtube!));
    expect(hls.made).toHaveLength(0);
  });

  it("falls back to YouTube on a fatal error only", async () => {
    await panel.play(both);
    hls.made[0].on.get("error")!("error", { fatal: false });
    expect(panel.el.querySelector("iframe")).toBeNull();
    hls.made[0].on.get("error")!("error", { fatal: true });
    expect(panel.el.querySelector("video")).toBeNull();
    expect(panel.el.querySelector("iframe")!.src).toBe(embedUrl(both.youtube!));
    expect(hls.made[0].destroyed).toBe(true);
  });

  it("says so and links to the broadcaster when nothing plays", async () => {
    await panel.play(streamOnly);
    hls.made[0].on.get("error")!("error", { fatal: true });
    expect(panel.el.querySelector(".tv-note")!.textContent).toContain("isn't answering");
    expect(panel.el.querySelector<HTMLAnchorElement>(".tv-status a")!.href).toBe(streamOnly.site);
  });

  it("gives up on a stream that never starts", async () => {
    vi.useFakeTimers();
    try {
      await panel.play(streamOnly);
      vi.advanceTimersByTime(20_000);
      expect(panel.el.querySelector(".tv-note")!.textContent).toContain("isn't answering");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps one player, and a late error from the old channel changes nothing", async () => {
    await panel.play(both);
    await panel.play(streamOnly);
    hls.made[0].on.get("error")!("error", { fatal: true });
    expect(hls.made[0].destroyed).toBe(true);
    expect(panel.el.querySelectorAll("video, iframe")).toHaveLength(1);
    expect(pressed()).toEqual([streamOnly.name]);
  });

  it("plays natively where MediaSource is missing", async () => {
    hls.supported = false;
    await panel.play(both);
    expect(panel.el.querySelector("video")!.src).toBe(both.hls);
  });

  it("stops the stream when the view is left", async () => {
    await panel.play(both);
    panel.stop();
    expect(hls.made[0].destroyed).toBe(true);
    expect(panel.el.querySelector("video, iframe")).toBeNull();
    expect(pressed()).toEqual([]);
  });
});
