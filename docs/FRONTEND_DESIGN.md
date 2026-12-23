# FinScrape Frontend — Design

*The design of the FinScrape SPA (`web/`).*

## Principles

1. **Only what the analysis produced** — every panel shows a verdict, the evidence behind
   it, or how past verdicts turned out. Generic market widgets (quote boards, TV, raw RSS)
   are out of scope.
2. **One view per question** — five tabs, each answering one question, so nothing has to
   be found by scrolling.
3. **Same-origin data** — the SPA calls `/api/*` and `/ws` relative to its host, or
   `VITE_API_BASE` when hosted apart from the API.
4. **Honest numbers** — every hit rate carries its sample size and a 95% Wilson interval;
   calls that moved less than 1% are named as unscored, not hidden.

## Views

| Tab | Question | Panels |
|---|---|---|
| **Today** | What is happening and what should I do? | stories per day, news feed; in the rail: globe, the picked story, scenarios, calls by verdict |
| **My Desk** | What touches what I follow? | followed stories and their results, exposure of held symbols |
| **Tickers** | Which tickers is the news moving? | tickers in the news, chart with the calls naming the symbol, sectors, markets |
| **Track record** | Can I trust the calls? | next-day and vs-SPY (+2/+4 days) hit rates, calibration, every scored call |
| **Sources** | Is the input healthy? | source health, patterns across sources explained in plain words |

The tab lives in the URL hash (`/app/#record`), so a view can be linked. The rail is always
open on Today. On My Desk and Tickers it opens when a story is picked; Track record and
Sources never show it. Below 1100px a picked story opens as a sheet over the page.

```
FinScrape  Today  My Desk  Tickers  Track record  Sources      00:10 UTC  menu
──────────────────────────────────────────────────────────────────────────────
Stories per day (click a day)                          │ Globe
───────────────────────────────────────────────────────┼──────────────────────
News feed: filters                                     │ Story: verdict, why,
 score  headline, reason, source, age        tickers   │ knock-on effects,
 score  headline, reason, source, age        tickers   │ coverage, outcome
 ...                                                   │ (or scenarios + tally)
```

## Layout rules

- `web/src/app/variants.ts` declares each view's panels in order with their column span, or
  `rail: true` for the side rail. Every band sums to 12 columns, and every registered panel
  is in exactly one view; `layout.test.ts` asserts both, and the layout warns at runtime.
- Panels take the height of their content and the page scrolls. Only the scored-calls table
  keeps its own scroll, so its header stays with the rows.
- Below 1100px everything is one column.
- Cross-panel actions are window events: `worldfin:select-symbol` opens Tickers on that
  symbol, `worldfin:select-sector` / `worldfin:select-source` filter the feed and open
  Today.

## Look

The dashboard reads like a news page: rules divide sections instead of boxes, on one flat
surface, in one typeface (Libre Franklin, self-hosted).

- **Colour means something.** Green and red mark an Invest or Pull out call and its result.
  Amber marks a warning. Yellow marks what is selected. Everything else is neutral, so
  Observe and Cautious scores stay grey in the feed.
- `web/src/tokens.css` holds every colour, for the light and the dark theme. The theme
  follows the OS until the reader picks one in the header menu. `a11y/apply.test.ts` holds
  text to WCAG AA in both.
- No gradients, glows, blur, emoji or decorative icons, and no third-party fonts or textures.
- **Words over codes.** `verdictLabel` turns `PULL_OUT` into "Pull out". Copy says what a
  thing does; it does not sell. A feature the hosted server refuses is not advertised.
- `web/scripts/capture-assets.mjs` regenerates the dashboard preview, the share image and
  the app icons from the running app.

## Backend

One backend: the FastAPI `server/` over Postgres (Supabase in production, docker compose or
a native Postgres locally). Locally, `npm run dev` in `web/` serves the SPA on :8080 and
proxies `/api` to the API on :8010.
