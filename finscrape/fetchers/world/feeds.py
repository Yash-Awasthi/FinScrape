"""World / geopolitics feed registry — the `Feed` shape + a seed set.

Each Feed carries the
non-copyrightable facts we need for trust scoring: source `tier` and
`propaganda_risk`. URLs are public RSS endpoints (facts), NOT copied from
worldmonitor source (AGPL). This is a representative SEED subset across tiers;
extend toward the full set as needed — nothing here is load-bearing on count.

Tiers (the correlation engine's source types): wire | gov | intel | mainstream
| market | tech | other.
"""

from __future__ import annotations

from dataclasses import dataclass, field

VALID_TIERS = ("wire", "gov", "intel", "mainstream", "market", "tech", "other")
VALID_RISK = ("low", "medium", "high")


@dataclass(frozen=True)
class Feed:
    key: str  # unique, stable id (used as the source tag)
    url: str
    name: str
    tier: str
    region: str = "global"
    propaganda_risk: str = "low"
    topics: tuple[str, ...] = field(default_factory=tuple)

    def __post_init__(self) -> None:
        if self.tier not in VALID_TIERS:
            raise ValueError(f"{self.key}: bad tier {self.tier!r}")
        if self.propaganda_risk not in VALID_RISK:
            raise ValueError(
                f"{self.key}: bad propaganda_risk {self.propaganda_risk!r}"
            )


# Seed registry. Public RSS endpoints; tier/risk are our own classification.
FEEDS: tuple[Feed, ...] = (
    # --- gov / IGO ---
    Feed(
        "un_news",
        "https://news.un.org/feed/subscribe/en/news/all/rss.xml",
        "UN News",
        "gov",
        propaganda_risk="low",
        topics=("geopolitics", "humanitarian"),
    ),
    Feed(
        "eu_commission",
        "https://ec.europa.eu/commission/presscorner/api/rss?language=en",
        "European Commission",
        "gov",
        region="europe",
    ),
    Feed(
        "ecb_press",
        "https://www.ecb.europa.eu/rss/press.html",
        "ECB Press",
        "gov",
        region="europe",
        topics=("monetary", "economy"),
    ),
    Feed(
        "fed_press",
        "https://www.federalreserve.gov/feeds/press_all.xml",
        "Federal Reserve Press",
        "gov",
        region="us",
        topics=("monetary", "economy"),
    ),
    Feed(
        "boe_news",
        "https://www.bankofengland.co.uk/rss/news",
        "Bank of England News",
        "gov",
        region="uk",
        topics=("monetary", "economy"),
    ),
    Feed(
        "boj_whatsnew",
        "https://www.boj.or.jp/en/rss/whatsnew.xml",
        "Bank of Japan",
        "gov",
        region="asia",
        topics=("monetary", "economy"),
    ),
    Feed(
        "rbi_press",
        "https://www.rbi.org.in/pressreleases_rss.xml",
        "Reserve Bank of India Press Releases",
        "gov",
        region="asia",
        topics=("monetary", "economy"),
    ),
    Feed(
        "wto_news",
        "https://www.wto.org/library/rss/latest_news_e.xml",
        "WTO News",
        "gov",
        topics=("trade", "economy"),
    ),
    Feed(
        "eia_today",
        "https://www.eia.gov/rss/todayinenergy.xml",
        "EIA Today in Energy",
        "gov",
        region="us",
        topics=("energy",),
    ),
    Feed(
        "iaea_news",
        "https://www.iaea.org/feeds/topnews",
        "IAEA Top News",
        "gov",
        topics=("energy", "geopolitics"),
    ),
    # --- commodities / shipping ---
    Feed(
        "oilprice",
        "https://oilprice.com/rss/main",
        "OilPrice.com",
        "market",
        topics=("energy", "markets"),
    ),
    Feed(
        "gcaptain",
        "https://gcaptain.com/feed/",
        "gCaptain",
        "market",
        topics=("shipping", "conflict"),
    ),
    Feed(
        "splash247",
        "https://splash247.com/feed/",
        "Splash247",
        "market",
        region="asia",
        topics=("shipping",),
    ),
    Feed(
        "mining_com",
        "https://www.mining.com/feed/",
        "MINING.com",
        "market",
        topics=("materials", "markets"),
    ),
    Feed(
        "world_grain",
        "https://www.world-grain.com/rss/articles",
        "World Grain",
        "market",
        topics=("agriculture", "trade"),
    ),
    # --- intel / analysis ---
    Feed(
        "defense_one",
        "https://www.defenseone.com/rss/all/",
        "Defense One",
        "intel",
        region="us",
        topics=("defense", "security"),
    ),
    Feed(
        "war_on_the_rocks",
        "https://warontherocks.com/feed/",
        "War on the Rocks",
        "intel",
        topics=("defense", "strategy"),
    ),
    # Dedicated geopolitics/foreign-policy analysis. The wires report what happened;
    # these explain why it matters, which is the signal the prediction layer needs.
    Feed(
        "foreign_policy",
        "https://foreignpolicy.com/feed/",
        "Foreign Policy",
        "intel",
        topics=("geopolitics", "security"),
    ),
    Feed(
        "the_diplomat",
        "https://thediplomat.com/feed/",
        "The Diplomat",
        "intel",
        region="asia",
        topics=("geopolitics", "security"),
    ),
    Feed(
        "al_monitor",
        "https://www.al-monitor.com/rss",
        "Al-Monitor",
        "intel",
        region="mena",
        topics=("geopolitics", "energy"),
    ),
    Feed(
        "crisis_group",
        "https://www.crisisgroup.org/rss",
        "International Crisis Group",
        "intel",
        topics=("conflict", "security"),
    ),
    Feed(
        "atlantic_council",
        "https://www.atlanticcouncil.org/feed/",
        "Atlantic Council",
        "intel",
        topics=("geopolitics", "security"),
    ),
    Feed(
        "ecfr",
        "https://www.ecfr.eu/rss",
        "European Council on Foreign Relations",
        "intel",
        region="europe",
        topics=("geopolitics", "security"),
    ),
    # --- mainstream ---
    Feed(
        "bbc_world",
        "https://feeds.bbci.co.uk/news/world/rss.xml",
        "BBC World",
        "mainstream",
        region="uk",
    ),
    Feed(
        "guardian_world",
        "https://www.theguardian.com/world/rss",
        "The Guardian World",
        "mainstream",
        region="uk",
    ),
    Feed(
        "aljazeera",
        "https://www.aljazeera.com/xml/rss/all.xml",
        "Al Jazeera",
        "mainstream",
        region="mena",
        propaganda_risk="medium",
    ),
    Feed(
        "npr_world",
        "https://feeds.npr.org/1004/rss.xml",
        "NPR World",
        "mainstream",
        region="us",
    ),
    Feed(
        "dw_world",
        "https://rss.dw.com/rdf/rss-en-world",
        "Deutsche Welle",
        "mainstream",
        region="europe",
    ),
    Feed(
        "france24",
        "https://www.france24.com/en/rss",
        "France 24",
        "mainstream",
        region="europe",
    ),
    # --- wire (via aggregators where direct RSS is gated) ---
    Feed(
        "reuters_world_gnews",
        "https://news.google.com/rss/search?q=when:24h+source:reuters+world&hl=en-US&gl=US&ceid=US:en",
        "Reuters (world, via Google News)",
        "wire",
        propaganda_risk="low",
    ),
    Feed(
        "ap_gnews",
        "https://news.google.com/rss/search?q=when:24h+source:%22Associated+Press%22&hl=en-US&gl=US&ceid=US:en",
        "Associated Press (via Google News)",
        "wire",
        propaganda_risk="low",
    ),
    # --- market / finance (geopolitics-adjacent) ---
    Feed(
        "cnbc_world",
        "https://www.cnbc.com/id/100727362/device/rss/rss.html",
        "CNBC World",
        "market",
        region="us",
        topics=("markets", "economy"),
    ),
    Feed(
        "ft_world",
        "https://www.ft.com/world?format=rss",
        "Financial Times World",
        "market",
        region="uk",
        topics=("markets", "geopolitics"),
    ),
    Feed(
        "economist_finance",
        "https://www.economist.com/finance-and-economics/rss.xml",
        "The Economist — Finance & Economics",
        "market",
        region="uk",
        topics=("markets", "economy"),
    ),
    Feed(
        "marketwatch_top",
        "https://feeds.content.dowjones.io/public/rss/mw_topstories",
        "MarketWatch Top Stories",
        "market",
        region="us",
        topics=("markets",),
    ),
    Feed(
        "cnbc_finance",
        "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664",
        "CNBC Finance",
        "market",
        region="us",
        topics=("markets", "economy"),
    ),
    Feed(
        "scmp_news",
        "https://www.scmp.com/rss/91/feed",
        "South China Morning Post",
        "mainstream",
        region="asia",
        propaganda_risk="medium",
        topics=("geopolitics", "economy"),
    ),
    # --- governments ---
    Feed(
        "whitehouse_news",
        "https://www.whitehouse.gov/news/feed/",
        "White House News",
        "gov",
        region="us",
        propaganda_risk="medium",
        topics=("geopolitics",),
    ),
    Feed(
        "whitehouse_actions",
        "https://www.whitehouse.gov/presidential-actions/feed/",
        "White House Presidential Actions",
        "gov",
        region="us",
        topics=("trade", "geopolitics"),
    ),
    Feed(
        "us_state_dept",
        "https://www.state.gov/rss-feed/press-releases/feed/",
        "US State Department",
        "gov",
        region="us",
        propaganda_risk="medium",
        topics=("geopolitics",),
    ),
    Feed(
        "us_war_dept",
        "https://www.war.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=1&Site=945&max=10",
        "US Department of War",
        "gov",
        region="us",
        propaganda_risk="medium",
        topics=("defense",),
    ),
    Feed(
        "ustr",
        "https://ustr.gov/rss.xml",
        "US Trade Representative",
        "gov",
        region="us",
        topics=("trade",),
    ),
    Feed(
        "uk_fcdo",
        "https://www.gov.uk/government/organisations/foreign-commonwealth-development-office.atom",
        "UK Foreign Office",
        "gov",
        region="uk",
        topics=("geopolitics",),
    ),
    Feed(
        "uk_mod",
        "https://www.gov.uk/government/organisations/ministry-of-defence.atom",
        "UK Ministry of Defence",
        "gov",
        region="uk",
        topics=("defense",),
    ),
    Feed(
        "uk_no10",
        "https://www.gov.uk/government/organisations/prime-ministers-office-10-downing-street.atom",
        "UK Prime Minister's Office",
        "gov",
        region="uk",
        propaganda_risk="medium",
        topics=("geopolitics",),
    ),
    Feed(
        "bis_press",
        "https://www.bis.org/doclist/all_pressrels.rss",
        "Bank for International Settlements",
        "gov",
        topics=("monetary", "economy"),
    ),
    # --- Russia and Ukraine ---
    Feed(
        "tass",
        "https://tass.com/rss/v2.xml",
        "TASS",
        "wire",
        region="russia",
        propaganda_risk="high",
        topics=("geopolitics",),
    ),
    Feed(
        "moscow_times",
        "https://www.themoscowtimes.com/rss/news",
        "The Moscow Times",
        "mainstream",
        region="russia",
        topics=("geopolitics",),
    ),
    Feed(
        "meduza",
        "https://meduza.io/rss/en/all",
        "Meduza",
        "mainstream",
        region="russia",
        topics=("geopolitics",),
    ),
    Feed(
        "kyiv_independent",
        "https://kyivindependent.com/news-archive/rss/",
        "The Kyiv Independent",
        "mainstream",
        region="europe",
        propaganda_risk="medium",
        topics=("conflict",),
    ),
    Feed(
        "ukrinform",
        "https://www.ukrinform.net/rss/block-lastnews",
        "Ukrinform",
        "wire",
        region="europe",
        propaganda_risk="medium",
        topics=("conflict",),
    ),
    # --- China and East Asia ---
    Feed(
        "cgtn_world",
        "https://www.cgtn.com/subscribe/rss/section/world.xml",
        "CGTN World",
        "mainstream",
        region="asia",
        propaganda_risk="high",
        topics=("geopolitics",),
    ),
    Feed(
        "cgtn_china",
        "https://www.cgtn.com/subscribe/rss/section/china.xml",
        "CGTN China",
        "mainstream",
        region="asia",
        propaganda_risk="high",
        topics=("geopolitics", "economy"),
    ),
    Feed(
        "taipei_times",
        "https://www.taipeitimes.com/xml/index.rss",
        "Taipei Times",
        "mainstream",
        region="asia",
        topics=("geopolitics",),
    ),
    Feed(
        "yonhap",
        "https://en.yna.co.kr/RSS/news.xml",
        "Yonhap",
        "wire",
        region="asia",
        topics=("economy",),
    ),
    Feed(
        "japan_times",
        "https://www.japantimes.co.jp/feed/",
        "The Japan Times",
        "mainstream",
        region="asia",
    ),
    Feed(
        "nikkei_asia",
        "https://asia.nikkei.com/rss/feed/nar",
        "Nikkei Asia",
        "market",
        region="asia",
        topics=("markets", "economy"),
    ),
    # --- South and South-East Asia, Oceania ---
    Feed(
        "thehindu_intl",
        "https://www.thehindu.com/news/international/feeder/default.rss",
        "The Hindu International",
        "mainstream",
        region="asia",
        topics=("geopolitics",),
    ),
    Feed(
        "thehindu_national",
        "https://www.thehindu.com/news/national/feeder/default.rss",
        "The Hindu National",
        "mainstream",
        region="asia",
    ),
    Feed(
        "indian_express_world",
        "https://indianexpress.com/section/world/feed/",
        "The Indian Express World",
        "mainstream",
        region="asia",
    ),
    Feed(
        "economic_times",
        "https://economictimes.indiatimes.com/rssfeedstopstories.cms",
        "The Economic Times",
        "market",
        region="asia",
        topics=("markets", "economy"),
    ),
    Feed(
        "mint",
        "https://www.livemint.com/rss/news",
        "Mint",
        "market",
        region="asia",
        topics=("markets", "economy"),
    ),
    Feed(
        "cna_world",
        "https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6311",
        "CNA World",
        "mainstream",
        region="asia",
    ),
    Feed(
        "straits_times_world",
        "https://www.straitstimes.com/news/world/rss.xml",
        "The Straits Times World",
        "mainstream",
        region="asia",
    ),
    Feed(
        "abc_australia",
        "https://www.abc.net.au/news/feed/51120/rss.xml",
        "ABC News Australia",
        "mainstream",
        region="oceania",
    ),
    # --- Europe ---
    Feed(
        "lemonde_en",
        "https://www.lemonde.fr/en/rss/une.xml",
        "Le Monde in English",
        "mainstream",
        region="europe",
    ),
    Feed(
        "euronews",
        "https://www.euronews.com/rss?level=theme&name=news",
        "Euronews",
        "mainstream",
        region="europe",
    ),
    Feed(
        "sky_world",
        "https://feeds.skynews.com/feeds/rss/world.xml",
        "Sky News World",
        "mainstream",
        region="uk",
    ),
    # --- Middle East ---
    Feed(
        "jerusalem_post",
        "https://www.jpost.com/rss/rssfeedsfrontpage.aspx",
        "The Jerusalem Post",
        "mainstream",
        region="mena",
        propaganda_risk="medium",
        topics=("conflict",),
    ),
    Feed(
        "haaretz",
        "https://www.haaretz.com/srv/haaretz-latest-headlines",
        "Haaretz",
        "mainstream",
        region="mena",
        topics=("conflict",),
    ),
    Feed(
        "irna",
        "https://en.irna.ir/rss",
        "IRNA",
        "wire",
        region="mena",
        propaganda_risk="high",
        topics=("geopolitics",),
    ),
    Feed(
        "arab_news",
        "https://www.arabnews.com/rss.xml",
        "Arab News",
        "mainstream",
        region="mena",
        propaganda_risk="medium",
        topics=("geopolitics",),
    ),
    Feed(
        "the_national_uae",
        "https://www.thenationalnews.com/arc/outboundfeeds/rss/?outputType=xml",
        "The National",
        "mainstream",
        region="mena",
        propaganda_risk="medium",
        topics=("geopolitics",),
    ),
    Feed(
        "middle_east_eye",
        "https://www.middleeasteye.net/rss",
        "Middle East Eye",
        "mainstream",
        region="mena",
        propaganda_risk="medium",
        topics=("conflict",),
    ),
    Feed(
        "anadolu_world",
        "https://www.aa.com.tr/en/rss/default?cat=world",
        "Anadolu Agency",
        "wire",
        region="mena",
        propaganda_risk="medium",
        topics=("geopolitics",),
    ),
    # --- Africa and Latin America ---
    Feed(
        "allafrica",
        "https://allafrica.com/tools/headlines/rdf/latest/headlines.rdf",
        "allAfrica",
        "mainstream",
        region="africa",
    ),
    Feed(
        "mercopress",
        "https://en.mercopress.com/rss/",
        "MercoPress",
        "mainstream",
        region="latam",
        topics=("trade",),
    ),
    Feed(
        "agencia_brasil",
        "https://agenciabrasil.ebc.com.br/en/rss/ultimasnoticias/feed.xml",
        "Agencia Brasil",
        "wire",
        region="latam",
        propaganda_risk="medium",
        topics=("economy",),
    ),
    # --- North America ---
    Feed(
        "nyt_world",
        "https://rss.nytimes.com/services/xml/rss/nyt/World.xml",
        "The New York Times World",
        "mainstream",
        region="us",
    ),
    Feed(
        "wapo_world",
        "https://feeds.washingtonpost.com/rss/world",
        "The Washington Post World",
        "mainstream",
        region="us",
    ),
    Feed(
        "wsj_world",
        "https://feeds.content.dowjones.io/public/rss/RSSWorldNews",
        "The Wall Street Journal World",
        "market",
        region="us",
        topics=("geopolitics",),
    ),
    Feed(
        "bloomberg_markets",
        "https://feeds.bloomberg.com/markets/news.rss",
        "Bloomberg Markets",
        "market",
        region="us",
        topics=("markets", "economy"),
    ),
    Feed(
        "bloomberg_politics",
        "https://feeds.bloomberg.com/politics/news.rss",
        "Bloomberg Politics",
        "market",
        region="us",
        topics=("geopolitics",),
    ),
    Feed(
        "cbs_world",
        "https://www.cbsnews.com/latest/rss/world",
        "CBS News World",
        "mainstream",
        region="us",
    ),
    Feed(
        "fox_world",
        "https://moxie.foxnews.com/google-publisher/world.xml",
        "Fox News World",
        "mainstream",
        region="us",
        propaganda_risk="medium",
    ),
    Feed(
        "politico_us",
        "https://rss.politico.com/politics-news.xml",
        "Politico",
        "mainstream",
        region="us",
    ),
    Feed(
        "the_hill",
        "https://thehill.com/homenews/feed/",
        "The Hill",
        "mainstream",
        region="us",
    ),
    Feed(
        "axios",
        "https://api.axios.com/feed/",
        "Axios",
        "mainstream",
        region="us",
    ),
    Feed(
        "upi_world",
        "https://rss.upi.com/news/world_news.rss",
        "UPI World",
        "wire",
        region="us",
    ),
    Feed(
        "cbc_world",
        "https://www.cbc.ca/webfeed/rss/rss-world",
        "CBC World",
        "mainstream",
        region="canada",
    ),
)

_BY_KEY = {f.key: f for f in FEEDS}

# Coarse sections for the analysis budget. The worker enriches only a handful of
# articles per cycle (`WORLDFIN_WORKER_MAX_ARTICLES`), so registry order must not
# decide which kinds of news ever get seen. `collect` round-robins sections, and
# rotates feeds inside each one by day so no single outlet owns a section's slot.
SECTION_ORDER = ("security", "energy", "shipping", "macro", "general")


def section_of(key: str) -> str:
    """The analysis bucket a feed key belongs to (safe default: general)."""
    feed = _BY_KEY.get(key)
    if feed is None:
        return "general"
    topics = set(feed.topics)
    if "energy" in topics:
        return "energy"
    if "shipping" in topics:
        return "shipping"
    if topics & {"defense", "security", "geopolitics", "conflict", "strategy"}:
        return "security"
    if topics & {"monetary", "economy", "trade"}:
        return "macro"
    return "general"


def feed_urls() -> dict[str, str]:
    """{key: url} — the shape RSSScraperSource expects."""
    return {f.key: f.url for f in FEEDS}


def get_feed(key: str) -> Feed | None:
    return _BY_KEY.get(key)


def tier_of(key: str, default: str = "other") -> str:
    f = _BY_KEY.get(key)
    return f.tier if f else default


def propaganda_risk_of(key: str, default: str = "medium") -> str:
    f = _BY_KEY.get(key)
    return f.propaganda_risk if f else default
