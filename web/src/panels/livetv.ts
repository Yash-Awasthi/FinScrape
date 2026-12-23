// One player for every live channel. Nothing is fetched until a channel is picked, and
// leaving the view stops playback, so a hidden tab never keeps pulling video.

import type Hls from "hls.js";

import { CHANNELS, embedUrl, type Channel } from "../data/channels";
import { Panel } from "./panel";

const START_TIMEOUT_MS = 20_000;

export class LiveTvPanel extends Panel {
  private readonly screen = document.createElement("div");
  private readonly status = document.createElement("p");
  private readonly list = document.createElement("ul");
  private hls: Hls | null = null;
  private timer = 0;
  /** Bumped on every pick and stop: late callbacks from an earlier pick are ignored. */
  private turn = 0;

  constructor() {
    super({ id: "livetv", title: "Live TV", w: 12 });
    this.screen.className = "tv-screen";
    this.status.className = "tv-status muted";
    this.status.setAttribute("role", "status");
    this.list.className = "tv-list";
    this.list.setAttribute("aria-label", "Channels");
    for (const channel of CHANNELS) this.list.append(this.row(channel));

    const left = document.createElement("div");
    left.append(this.screen, this.status);
    const wrap = document.createElement("div");
    wrap.className = "tv";
    wrap.append(left, this.list);
    this.body.replaceChildren(wrap);
    this.stop();
  }

  private row(channel: Channel): HTMLLIElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tv-pick";
    button.dataset.channel = channel.name;
    button.setAttribute("aria-pressed", "false");
    const country = document.createElement("span");
    country.className = "muted";
    country.textContent = channel.country;
    button.append(channel.name, country);
    button.addEventListener("click", () => void this.play(channel));
    const li = document.createElement("li");
    li.append(button);
    return li;
  }

  async play(channel: Channel): Promise<void> {
    this.reset();
    this.mark(channel.name);
    if (channel.hls) await this.playStream(channel, channel.hls);
    else if (channel.youtube) this.playEmbed(channel, channel.youtube);
  }

  stop(): void {
    this.reset();
    this.mark(null);
    this.note("Pick a channel to start watching.");
    this.status.textContent = "";
  }

  private reset(): void {
    this.turn += 1;
    window.clearTimeout(this.timer);
    this.hls?.destroy();
    this.hls = null;
    const video = this.screen.querySelector("video");
    if (video) {
      video.removeAttribute("src");
      video.load(); // drops the connection of a natively played stream
    }
    this.screen.replaceChildren();
  }

  private mark(name: string | null): void {
    for (const b of this.list.querySelectorAll<HTMLButtonElement>(".tv-pick")) {
      b.setAttribute("aria-pressed", String(b.dataset.channel === name));
    }
  }

  private note(text: string): void {
    const p = document.createElement("p");
    p.className = "tv-note muted";
    p.textContent = text;
    this.screen.replaceChildren(p);
  }

  private async playStream(channel: Channel, url: string): Promise<void> {
    const turn = this.turn;
    const failed = (): void => {
      if (turn !== this.turn) return;
      this.reset();
      if (channel.youtube) this.playEmbed(channel, channel.youtube);
      else this.offline(channel);
    };
    this.status.textContent = `Connecting to ${channel.name}…`;

    const video = document.createElement("video");
    video.controls = true;
    video.autoplay = true;
    video.playsInline = true;
    video.setAttribute("aria-label", `${channel.name} live`);
    video.addEventListener("playing", () => {
      if (turn !== this.turn) return;
      window.clearTimeout(this.timer);
      this.live(channel);
    });
    this.screen.replaceChildren(video);
    this.timer = window.setTimeout(failed, START_TIMEOUT_MS);

    try {
      const { default: Hls } = await import("hls.js");
      if (turn !== this.turn) return;
      if (Hls.isSupported()) {
        this.hls = new Hls({ capLevelToPlayerSize: true });
        this.hls.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal) failed();
        });
        this.hls.on(Hls.Events.MANIFEST_PARSED, () => {
          // A browser that refuses autoplay with sound leaves the play button up.
          video.play().catch(() => {
            if (turn !== this.turn) return;
            window.clearTimeout(this.timer);
            this.live(channel);
          });
        });
        this.hls.loadSource(url);
        this.hls.attachMedia(video);
      } else {
        // iPhone Safari has no MediaSource but plays HLS itself.
        video.addEventListener("error", failed);
        video.src = url;
      }
    } catch {
      failed();
    }
  }

  private playEmbed(channel: Channel, id: string): void {
    const frame = document.createElement("iframe");
    frame.src = embedUrl(id);
    frame.title = `${channel.name} live`;
    frame.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    this.screen.replaceChildren(frame);
    this.live(channel, " via YouTube");
  }

  private live(channel: Channel, how = ""): void {
    this.status.replaceChildren(`${channel.name}${how} · `, this.siteLink(channel));
  }

  private offline(channel: Channel): void {
    this.note(`${channel.name} isn't answering right now. Try another channel.`);
    this.status.replaceChildren(this.siteLink(channel));
  }

  private siteLink(channel: Channel): HTMLAnchorElement {
    const a = document.createElement("a");
    a.href = channel.site;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = `Watch on ${new URL(channel.site).hostname.replace(/^www\d?\./, "")}`;
    return a;
  }
}
