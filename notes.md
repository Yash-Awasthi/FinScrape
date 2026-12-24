# Notes

What is known about FinScrape and how it runs. Open work lives in `plan.md`; finished work
lives in git history.

## Where things stand

As of 16 Oct 2026: API, worker and the Pages site all run the 12 Oct changes (logic
fixes, four-view dashboard, Vite+). The Pages project `winfin` lives on the
yashawasthi12032006 Cloudflare account; set `CLOUDFLARE_ACCOUNT_ID` if wrangler caches another.
A fresh clone starts with `make demo` (`docs/DEMO.md` is the walkthrough).

- Production: SPA on Cloudflare Pages, API on Render, Postgres on Supabase. The Cloudflare
  cron Worker `winfin-ingest-cron` is the primary scheduler, backed by the
  `schedule-fallback` Action after the Worker went silent on 1 Nov (GitHub turns off schedules in a
  public repo after 60 days without commits): every `INGEST_EVERY_HOURS` hours it dispatches
  `ingest` (24 by default; switch to 1 a few hours before a demo, which also keeps the API warm), plus `telegram-summary` daily at 02:30 UTC,
  `backup` at 21:20 UTC (an encrypted dump kept 14 days) and `score-week` on Saturdays at
  06:00 UTC. `make ingest-every HOURS=1` switches to hourly for demos, which also pings
  `/health` every 10 minutes so Render never sleeps; at 24 the API cold-starts in 30-50 s.
- Analysis: ingest calls TokenHarbor (deepseek, then mimo) through a queue of
  `OPENAI_API_KEY` and the eight `OPENAI_API_KEYS`: a key that answers 429 (its free 7-day
  allowance is spent) goes to the back, and `llm_key_queue` keeps that order between runs.
  The first key is spent until 9 Oct 09:45 UTC. TokenHarbor refuses requests
  from Render (403 `request_forbidden`), so the API analyses only on click with OpenRouter
  free models (`FINSCRAPE_MODEL`, `FINSCRAPE_MODEL_FALLBACK`) and, when all fail, dispatches
  the `analyze` workflow, at most 20 times an hour.
  On 23 Nov TokenHarbor began answering `403 free_models_disabled` to every ingest
  model; `ai_client` now retries the same prompt on OpenRouter (`FINSCRAPE_OPENROUTER_MODEL`,
  default `deepseek/deepseek-chat`), so ingest writes judged events instead of heuristic ones.
  If every model fails, `analysis/fallback.py` still makes a structured call: 26 event rules set
  direction, figures/scale set magnitude, and named companies or region/sector proxies supply
  tickers. Unrecognised stories and events with no listed expression are dropped instead of
  publishing a sentiment-only 0 OBSERVE. Heuristic events skip the sentiment-divergence clamp,
  since the event rule already determined market direction.
  The LLM reads each page's main text (trafilatura, capped at 6,000 characters), not the
  feed summary or the GDELT slug title: on 3 Oct that took GDELT from ~60 characters to
  4,000-6,000 and world RSS from a median ~200 to ~2,600.
- Sectors: a named S&P 500 company sets the sector; frozen Laya `laya-20261001-1041` labels
  stories that name none. Calls: INVEST at score +3, PULL_OUT at -3, OBSERVE at 0 to +2,
  CAUTIOUS at -1 and -2. The LLM's score is rescaled by magnitude/actionability/novelty
  (`calibrate_signal_score`) so routine stories stop clustering on ±3. A score is capped at ±2
  when the AI and the heuristic disagree on direction, and the previous session's price move no
  longer feeds it.
- Freshness: world RSS is ordered newest-first inside each section before the cycle cap, so the
  budget buys today's news. A blocked feed falls back to Google News' site-scoped RSS for that
  outlet (headline-only). USGS reads the one-day quake feed and ReliefWeb the newest 8 disasters,
  which keeps natural disasters from outnumbering market/geopolitical news.
- Scoring: every call is scored next-day raw and +2 / +4 trading days against SPY, and the
  landing page shows both. `docs/BACKFILL.md` holds the backfill, the weekly jobs and the
  studies behind these choices.
- Telegram: ingest sends INVEST / PULL_OUT alerts through @YashAwasthiBot, and the
  `telegram-summary` Action sends a daily summary.

- Live updates without Redis: the SPA polls `/api/stats` every 60 s while its tab is visible
  and reloads events + correlations only when `last_update` moves (`web/src/live.ts`). A day
  view pauses it; returning to Today resumes the live feed.
- `GET /api/storylines` clusters on a worker thread (a cold Ollama pass no longer blocks the
  event loop) and caches the newest-200 answer for 120 s, keyed on ids plus source/ticker text
  so a coverage merge invalidates it.
- Read routes validate at the boundary: a bad `?date=` is a 422 (not a 500), `/api/correlations`
  bounds its limit, and `/api/candles` only accepts a Yahoo-shaped symbol.
- Correlations: the velocity baseline and the already-emitted keys are read from Postgres
  each run, so the one-shot ingest keeps state. A fixed watch list (topic-mapped tickers
  plus CL=F, NG=F) is priced every run so silent_divergence can fire; a story that names a
  ticker explains its move. Up to three signals per type survive a run.
- Coverage: six geopolitical analysis feeds were added (Foreign Policy, The Diplomat,
  Al-Monitor, International Crisis Group, Atlantic Council, ECFR) and the agriculture detour
  was removed — 37 world feeds total. Production analyses only 6 world articles per cycle
  (`WORLDFIN_WORKER_MAX_ARTICLES`: 20, or 6 while AI is on), so `WorldRSSScraper.collect` round-robins sections
  (security first, then energy, shipping, macro, general) before feeds; registry order no
  longer decides which kinds of news are ever seen. Feeds inside a section rotate by UTC day.
- Geopolitical lens: `/api/events` rows carry `topics` (conflict, energy, sanctions, shipping,
  elections, monetary) and the SPA renders them as filter chips in the signal feed.
  The `new_events` broadcast is annotated the same way, so live and reloaded rows agree.
- Summaries: `/api/ai/analyze` now prompts with the stored reasoning, affected entities,
  second-order effects and key metrics (bounded), instead of only the 12-word subject, and
  forbids inventing facts not in that data. The cache key still changes with the model.
- Live market: `/api/market/quotes` is the Tickers view's tape — indices, US 10Y, crude, gold,
  bitcoin and EUR/USD from one batched 2-day/5-minute yfinance download, cached 60 s. The SPA
  polls it every minute while the view is visible; clicking a tile opens that symbol's chart.
  This is the "live stock market" ask, not farm livestock.
- Source health reads STALE after 25 h (`WORLDFIN_SOURCE_STALE_MIN`, default 1500), to
  match the daily ingest; `scripts/check_prod.py` alerts sooner.
- The council (`/api/ai/council`) is on in production and answered in about a minute on 12 Oct.

## Measured, worth not re-deriving

- Track record on 3 Oct: +2 days vs SPY 53.8% of 874 (Wilson 50% to 57%); +4 days 59.0%
  of 846 (56% to 62%). On 2 Oct: next-day raw 58.5% of 342 decisive calls; by first source
  at +4, gdelt 71% of 291, world_rss 54% of 423, coingecko 34% of 53.
- The 76 calls from 22 to 30 Sep hit 42% at +2 days (Wilson 32% to 53%); at +4 they rose
  from 39% of 18 to 48% of 48 (34% to 62%) by 3 Oct, recovering but still below the record. 42 of them came on 29 Sep, so this is one bad market week, not a trend: defence and
  oil PULL_OUT calls, which lost most there, hit 65% of 182 and 70% of 145 at +4 over the
  whole record. The rest were 7 crypto price alerts and 3 tickers from before grounding
  (World Bank as WB, a Hong Kong IPO story as GEM, SpaceX as SPCX). No threshold change.
- CoinGecko price alerts are not registered as a source; rows kept arriving from an old
  writer until 28 Sep and stay in the record.
- Cold `/api/scenarios?window=200` costs ~73 s, almost all Ollama embedding, once per
  process: `embeddings.embed` is LRU-cached and startup warm-up pays it.
- `_find_duplicate` merges same-story coverage at ingest, so corroboration lives in one
  event's `articles` / `sources`. Storylines group follow-up stories on top of that:
  embeddings where Ollama runs, otherwise `clusters.same_story` (a shared ticker plus half
  the headline's words), which on 12 Oct grouped 200 production events into 178 storylines.
- 12 Oct: 122 `finscrape` modules reached from neither `server/`, `worker/` nor `scripts/`
  (services, trading, the council copy, exchanges, sentiment, edgar, the root `main.py`
  CLI) and the `/api/v1` routers were removed with their tests. `finscrape/engine/scrapling`
  is vendored whole and was left alone.
- Migration 0013 (12 Oct) relabelled score-0 CAUTIOUS rows to OBSERVE and dropped
  `social_posts`; the backup run 38281322368 just before it holds the prior state.
- The LLM's reasoning invents technology angles, so Laya reads article text, never the
  reasoning. Laya's checkpoint has no valid calibration for 11+ options, so it is offered
  ten and low confidence reads as `other`.
- About 4,600 heuristic-era rows stay unanalysed on purpose: re-running them costs about
  4.5 hours of the shared LLM key for roughly 600 useful rows, and scenarios and the
  backtest already skip them.
- Events stored before 30 Sep keep ungrounded tickers; since then LLM tickers survive only
  when a text source finds them or the curated map or SEC title agrees with the name.
- GitHub fired the `13,43 * * * *` ingest schedule every 3 to 6 hours, hence the cron Worker.
- Reddit's JSON API and StockTwits answer 403 everywhere; Reddit RSS answers a GitHub runner
  once, then 429s. Only 6 of 26 Live TV channels play in an embed. The Times of Israel feed
  blocks GitHub runners and was removed.

## Known limits

- The rate limiter and response cache live in process memory; on more than one replica each
  keeps its own counts. The upgrade path is Redis.
- The vendored `finscrape/` tree has its own ruff debt and sits outside `NEW_DIRS`.

## Local hazards

- `tests/server/` truncates its database, so it reads `WORLDFIN_TEST_DATABASE_URL` and
  refuses any database not named `*_test` (locally `worldfin_test` on port 5434).
- The nexus Docker stack holds 8000, 5432, 6379, 3000 and 4173. FinScrape's API runs on 8010
  (`WORLDFIN_PORT=8011` while `adapfit-backend-1` holds 8010); compose publishes Postgres
  on 5433, Redis on 6380, Grafana on 3002; Playwright previews on 4183. The native Postgres
  17 service runs on 5434 and `.env` points `WORLDFIN_DATABASE_URL` there.
- `data/finscrape.db` and `data/portfolio.db` are left from the retired SQLite mode; no
  code reads them.
- Laya (CPU torch) loads ~800 MB on first use and takes ~2 s per article; `FINSCRAPE_LAYA=0`
  turns it off. Ollama must serve `nomic-embed-text`, and runs CPU-only
  (`CUDA_VISIBLE_DEVICES=-1`) or it takes the GPU.
- Windows tasks: `FinScrape DB backup` dumps `worldfin` into `backups/` nightly (newest 14
  kept; `make restore FILE=...`); `FinScrape backfill weekly` rewrites `data/backfill/` on
  Saturdays; `FinScrape Laya daily` is disabled.
- History was rewritten on 30 Sep 2026 and the repository recreated on 1 Oct; the old
  history is in `../fin-scrape-history-backup-20260930.bundle`.
