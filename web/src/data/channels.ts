// Live news channels. `hls` is the broadcaster's own public stream, used only when its
// servers let other sites play it; `youtube` is the channel id of its live embed.
// A channel with both falls back to YouTube when its stream fails.

export interface Channel {
  name: string;
  country: string;
  site: string;
  hls?: string;
  youtube?: string;
}

export const CHANNELS: Channel[] = [
  {
    name: "DW News",
    country: "Germany",
    site: "https://www.dw.com/en/live-tv/s-100825",
    hls: "https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/master.m3u8",
    youtube: "UCknLrEdhRCp1aegoMqRaCZg",
  },
  {
    name: "Al Jazeera English",
    country: "Qatar",
    site: "https://www.aljazeera.com/live",
    hls: "https://live-hls-apps-aje-fa.getaj.net/AJE/index.m3u8",
    youtube: "UCNye-wNBqNL5ZzHSJj3l8Bg",
  },
  {
    name: "France 24",
    country: "France",
    site: "https://www.france24.com/en/live",
    hls: "https://live.france24.com/hls/live/2037218/F24_EN_HI_HLS/master_5000.m3u8",
    youtube: "UCQfwfsi5VrQ8yKZ-UWmAEFg",
  },
  {
    name: "ABC News Live",
    country: "USA",
    site: "https://abcnews.go.com/Live",
    hls: "https://abcnews-livestreams.akamaized.net/out/v1/42a9b78d0a1f4b6599bbdfb1ae512bc4/abcn-live-01-cmaf-manifest/abcn-live-01-index.m3u8",
  },
  {
    name: "NBC News",
    country: "USA",
    site: "https://www.nbcnews.com/now",
    youtube: "UCeY0bbntWzzVIaj2z3QigXg",
  },
  {
    name: "Bloomberg",
    country: "USA",
    site: "https://www.bloomberg.com/live",
    hls: "https://www.bloomberg.com/media-manifest/streams/us.m3u8",
  },
  {
    name: "TRT World",
    country: "Turkey",
    site: "https://www.trtworld.com/live",
    hls: "https://tv-trtworld.medya.trt.com.tr/master.m3u8",
    youtube: "UC7fWeaHhqgM4Ry-RMpM2YYw",
  },
  {
    name: "Al Arabiya English",
    country: "Saudi Arabia",
    site: "https://english.alarabiya.net/live-stream",
    hls: "https://live.alarabiya.net/alarabiapublish/english/playlist_dvr.m3u8",
  },
  {
    name: "i24NEWS",
    country: "Israel",
    site: "https://www.i24news.tv/en",
    hls: "https://hlspackager.akamaized.net/live/DB/i24_ENGLISH/HLS/i24_ENGLISH.m3u8",
  },
  {
    name: "CGTN",
    country: "China",
    site: "https://www.cgtn.com/tv",
    hls: "https://english-livebkali.cgtn.com/live/encgtn.m3u8",
    youtube: "UCgrNz-aDmcr2uuto8_DL2jg",
  },
  {
    name: "NHK World",
    country: "Japan",
    site: "https://www3.nhk.or.jp/nhkworld/en/live/",
    hls: "https://masterpl.hls.nhkworld.jp/hls/w/live/smarttv.m3u8",
  },
  {
    name: "CNA",
    country: "Singapore",
    site: "https://www.channelnewsasia.com/watch",
    youtube: "UC83jt4dlz1Gjl58fzQrrKZg",
  },
  {
    name: "NDTV 24x7",
    country: "India",
    site: "https://www.ndtv.com/video/live/channel/ndtv24x7",
    hls: "https://ndtv24x7elemarchana.akamaized.net/hls/live/2003678/ndtv24x7/master.m3u8",
  },
  {
    name: "India Today",
    country: "India",
    site: "https://www.indiatoday.in/livetv",
    hls: "https://indiatodaylive.akamaized.net/hls/live/2014320/indiatoday/indiatodaylive/playlist.m3u8",
  },
  {
    name: "ABC News Australia",
    country: "Australia",
    site: "https://www.abc.net.au/news/newschannel",
    hls: "https://abc-news-dmd-streams-1.akamaized.net/out/v1/701126012d044971b3fa89406a440133/index.m3u8",
  },
  {
    name: "Africanews",
    country: "Africa",
    site: "https://www.africanews.com/live/",
    hls: "https://cdn-euronews.akamaized.net/live/eds/africanews-en/25049/index.m3u8",
  },
];

export function embedUrl(channelId: string): string {
  return `https://www.youtube-nocookie.com/embed/live_stream?channel=${encodeURIComponent(channelId)}&autoplay=1`;
}
