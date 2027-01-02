# TrendAtlas Observatory

**Open consumer signal intelligence, built for evidence rather than hype.**

TrendAtlas brings public country-level Google Trending Now RSS observations and World Bank all-merchandise trade context into a responsive, provenance-focused dashboard. It lets creators, researchers and retailers inspect candidate topics, discover categories, compare feed coverage, export records, inspect independent reported local retail food prices where supported, and optionally calculate a gap using **their own** comparable aggregate demand and supply observations.

## Run locally

Requires Node 20+ (no dependencies or API keys).

```sh
npm run build
npm test
npm start
```

Open http://127.0.0.1:8080. The website starts with live public selected-country feeds and unknown or loading states. Demo is explicit only, never a fallback. The API retains its existing default for backwards compatibility. Manual or default-on, pausable one-minute dashboard checks reuse the upstream selected-source snapshot for at least five minutes; denial backoff can be longer. Only the selected country and manually requested comparison country are fetched per user action. In environments requiring a configured HTTP proxy, Node 24 supports `NODE_USE_ENV_PROXY=1`; no proxy or credentials are bundled.

## Core distinctions

- **Search activity, not sales:** publishers' approximate traffic buckets are displayed as supplied, not converted to exact counts or used to identify individual people.
- **Heuristic consumer categories:** apparel, footwear, food/drink, beauty, electronics, and home. Classification uses selected multilingual keywords. Broad trending RSS is not a complete product dataset. No match does not mean no demand.
- **Trade context:** World Bank annual merchandise imports, in current USD, covers all merchandise, not product-level inventory. Publication year and source retrieval timestamp are different.
- **Optional supply gap:** local-only upload of a user-authorized aggregate CSV with `country,product,period,unit,demand,supply`. Each row must already contain compatible geography, item, period and unit; positive demand minus supply only, floored at zero. No missing values inferred. Browser-local computation, no server uploads. Source data must be validated independently.
- **No verified sales or social feed:** social media and UN Comtrade require official authorization/configuration before integration. No scraping or fake data. Live failure always means unavailable; never falls back to demo values.
- No inferred user location, advertising tracking, personal data, city-level inventory, predictive scores, claims of nationwide representativeness, or purchase recommendations.

## API (v1)

Read-only GET endpoints, same origin:

```text
/api/v1/catalog
/api/v1/snapshot?country=IN&mode=demo
/api/v1/snapshot?country=IN&mode=live
/api/v1/export.csv?country=IN&mode=demo
```

Snapshot returns schemaVersion, country, mode, retrieval time, categorized observations, annual trade context and source ledger. Invalid country/mode fails with 400; unsupported method with 405. CSV defends against spreadsheet formula injection. Browser exports honor current filters. Source requests use constrained fixed HTTPS endpoints, redirect refusal, eight-second timeouts, one MB response ceiling, request coalescing and five-minute per-process cache. A production high-volume deployment should add platform-level request throttles and persistent cache before broad promotion; no upstream SLA is claimed.

## Deploy

Run `npm run build` to generate `dist/`. Self-contained Worker entry `dist/server/index.js` exports a standard fetch handler and embeds its own static assets (no secrets, DB, install, or runtime package). Static files are also emitted at `dist/index.html`, `dist/style.css`, `dist/app.js`, `dist/gap.js`, `dist/history.js`. A static-only host will not support the API; deploy the worker as well. Node server uses the same worker bundle. Configure platform network egress, cache and rate limits per provider rules before production.

## Sources and terms

- [Google Trends RSS export](https://support.google.com/trends/answer/3076011), [attribution](https://support.google.com/trends/answer/4365538), [methodology limitations](https://support.google.com/trends/answer/4365533). Data source: Google Trends (https://www.google.com/trends).
- [World Bank Indicators API](https://datahelpdesk.worldbank.org/knowledgebase/articles/889392-about-the-indicators-api-documentation), [Developer overview](https://datahelpdesk.worldbank.org/knowledgebase/articles/889386-developer-information-overview). Indicator TM.VAL.MRCH.CD.WT. Source data subject to its respective provider terms.
- [UN Comtrade](https://comtradeplus.un.org/) not connected; product-level trade research requires an appropriate authorized integration.
- [Reddit access policy](https://support.reddithelp.com/hc/en-us/articles/42728983564564-Responsible-Builder-Policy) not connected. No unofficial social access.

MIT license applies to original source code, **not** third-party datasets or marks.

## Project layout

- `src/server/index.js` public API, adapters, classification, synthetic dataset
- `src/public/` dashboard, supply-gap parser, accessible layout
- `build.mjs` self-contained reproducible Worker build
- `server.mjs` local HTTP launcher
- `tests/` unit and API tests
- `QUALITY.md` evidence and known limits

Not affiliated with World Monitor or the data providers. Original code, design and functionality.

### Continuous monitoring (opt-in)

Enable auto-refresh while in live mode to update only the selected country once per five minutes while the tab is visible. Hidden tabs and demo mode stop the timer. A next-refresh indicator and source retrieval timestamps show what was actually fetched. The browser retains at most 20 successful **search-feed coverage counts** per country in local storage, deduplicated by retrieval timestamp; demo and failed feeds never enter the history. Counts are not historical demand, individual queries, customer counts, or national popularity. Clear local history using the dedicated dashboard button. Nothing from this history is uploaded.

UN Comtrade integration remains disabled; consult the [UN Comtrade data-use policy](https://uncomtrade.org/docs/policy-on-comtrade-data-use/) for licensing and redistribution before any authorized implementation.

### Coverage map and regional evidence (v0.3)

The world map uses [Natural Earth public-domain 1:110m land](https://www.naturalearthdata.com/about/terms-of-use/) as a coastline-only backdrop, with one approximate selectable marker per configured country/area. It displays **feed coverage, not demand, customer counts, or verified availability**. No political boundaries are drawn. Region and market dropdowns are available for accessibility and dense geographic areas.

Browser-local subregion import accepts normalized `region,interest` CSV rows from a legitimately obtained Google Trends Explore export, with the original query, country/area and period explicitly supplied by the user. Relative values are 0–100, `<1`, or blank (unavailable); duplicates and invalid values are rejected. It makes no live subregion request or inferred location and uploads nothing. User imports are not independently verified.

Additional deploy assets: `dist/land.svg`, `dist/map.js`, `dist/subregion.js`; all embedded in the Worker. Source geometry and attribution are retained in `data/`.

### Food security context (v0.4)

An independent, explicitly opt-in module retrieves historical annual estimates of:
- [Prevalence of undernourishment (% of population), SN.ITK.DEFC.ZS](https://data.worldbank.org/indicator/SN.ITK.DEFC.ZS)
- [Prevalence of moderate or severe food insecurity (% of population), SN.ITK.MSFI.ZS](https://data.worldbank.org/indicator/SN.ITK.MSFI.ZS)

Source: Food and Agriculture Organization of the United Nations (FAO), distributed through World Bank World Development Indicators (CC BY 4.0, see source metadata). A valid 0–100 percentage and reference year are presented separately from the source retrieval timestamp. Each unavailable observation returns null, and no crisis data is invented in demo mode. Two fixed provider requests per selected area, coalesced and cached per process for one hour; only an explicit food-context request triggers them. This is historical socioeconomic context, **not** real-time food availability, inventory, food-shortage detection, acute food insecurity classification, predictions, or operational emergency intelligence. Search interest and food security measures are never combined into a composite.

Authoritative additional assessment references: [IPC acute food insecurity classification](https://www.ipcinfo.org/ipcinfo-website/ipc-overview-and-classification-system/ipc-acute-food-insecurity-classification/) and [WFP HungerMap](https://www.wfp.org/stories/wfp-launches-hungermap-live). These are links only; there is no ingestion, affiliation, partnership, or endorsement. Institutional decisions need validated local household, price, supply and stock evidence, with appropriately licensed data and professional review.

```text
/api/v1/food-security?country=IN
/api/v1/openapi.json
```

The OpenAPI 3.1 description documents catalog, snapshot, CSV export and food-security routes, query parameters, response schemas, observation times, source retrieval times and evidence limitations.


### Market-level retail food prices (v0.5–v0.7)

The opt-in local price pilot uses the public [FEWS NET Data Warehouse API](https://help.fews.net/fdw/fews-net-api) for **five independently licensed price markets**, with an inclusive rolling 90-day window. Select a retail price country (independent of the 31-area consumer search map), enable live mode and request a supported product. Ten fixed country/product combinations had eligible positive source observations in the 2026-12-30 validation window: Kenya (maize, bread); Nigeria (maize, rice, bread); Ethiopia (maize, rice); South Sudan (maize); Democratic Republic of the Congo (maize, rice). The source can return no eligible records later; non-listed pairs return not_covered without making a remote call. It is queried only on explicit request; ten country/product combinations are the only remote price queries. A per-worker 1 MB response limit, 12-second deadline, no redirects, request coalescing and one-hour cache (five minutes on failed retrieval) protect the upstream. No account token or user metadata is transmitted.

The five exact allowed FEWS NET-origin source documents correspond to these publisher-listed Creative Commons Attribution (CC BY) datasets on the Humanitarian Data Exchange (Kenya monthly, all others weekly):
- [Kenya monthly staple food price dataset](https://data.humdata.org/dataset/fewsnet_staple_food_price_data_for_kenya_monthly_125)
- [Nigeria weekly staple food price dataset](https://data.humdata.org/dataset/fewsnet_staple_food_price_data_for_nigeria_weekly_282)
- [Additional Nigeria weekly listing](https://data.humdata.org/dataset/fewsnet_staple_food_price_data_for_nigeria_weekly_6837)
- [Ethiopia weekly staple food price dataset](https://data.humdata.org/dataset/fewsnet_staple_food_price_data_for_ethiopia_weekly_6041)
- [South Sudan weekly staple food price dataset](https://data.humdata.org/dataset/fewsnet_staple_food_price_data_for_south_sudan_weekly_6857)
- [Democratic Republic of the Congo weekly staple food price dataset](https://data.humdata.org/dataset/fewsnet_staple_food_price_data_for_congo__the_democratic_republic_of_the_weekly_6511)

FEWS NET's [data and information use and attribution policy](https://help.fews.net/fdp/data-and-information-use-and-attribution-policy) permits its APIs to facilitate access through other websites, requires acknowledgement (including downstream reuse), and explicitly restricts third-party data according to original-source terms. The adapter admits only the five validated FEWS NET-origin source documents, not other providers or livestock data returned by the broader dataset. Dataset metadata identifies CC BY; see the linked current terms and source metadata before reuse. Source: Famine Early Warning Systems Network (FEWS NET), https://fews.net/. No endorsement, logos, trademarks, affiliation or official US government status implied. Application code is MIT, source observations are not. Source links, dataset, license, terms, transformations, access time and observation dates travel with API responses.

This module returns the most recent eligible record per identical market ID, product variant/code, package unit, currency, price type, origin and source; duplicates collapse and conflicting latest values for a series are excluded. Dates, market country, expected currency, package measure and source document are validated; invalid/mismatched records are rejected. At most 120 series, with eligible/rejected/conflict counts and truncation explicitly reported. In v0.6, expand each row’s **Reported history** to inspect the observed dates and prices for that exact series in the same 90-day source response; each dot has its real calendar position, no connecting line or interpolated dates. An isolated point cannot establish price change. Different packages, variants and source classifications stay separate. Same-date duplicates collapse; conflicting historical dates are omitted and disclosed, while a conflicting latest date still suppresses its entire series rather than reverting to an older quote. The API adds per-row observations (including original market/region labels), conflictingDates and a response-level conflictingObservations count. v0.7 expands geography and verifies each product-country pair; per-request API limits, query frequency and licensing checks are unchanged. Displayed price is the actual reported price for the original package, not necessarily a kilogram. We do not convert currencies or units, average across markets, derive inflation, or infer stock, household need, national demand, scarcity or acute food insecurity from prices. FEWS NET coverage is selected monitored market locations, not a country census. Missing, non-covered and unavailable states remain distinct; no synthetic price values.

```text
/api/v1/market-prices?country=KE&product=maize
/api/v1/market-prices?country=NG&product=rice
/api/v1/market-prices?country=ET&product=rice
/api/v1/market-prices?country=SS&product=maize
/api/v1/market-prices?country=CD&product=rice
```

The OpenAPI schema documents the reference-date, package and provenance fields. FEWS NET collection frequency is stated as in the source catalog; the returned period date is authoritative and is kept separately from the retrieval timestamp. Future country and commodity additions require operator validation, licensing and coverage review; no global coverage is implied by this pilot.

### Historical national crop production (v0.8)

The **Annual crop production** panel is a static, versioned evidence snapshot, independent of the 31-area search dashboard, five-market retail price module and synthetic demo. It is based on FAOSTAT's official [Crops and livestock products (QCL) catalog](https://data.fao.org/catalog/iso/d24a448b-3b62-4c09-8c1d-4a39bb599876) and [official bulk manifest](https://bulks-faostat.fao.org/production/datasets_E.json). The QCL archive revision is **2025-12-31**, acquired **2026-12-30**, covering the years 2020–2024 in this subset. These dates are not interchangeable. FAOSTAT's current authenticated API requires credentials, so the app uses the explicitly public bulk release and makes **no external production requests**.

Scope: 18 selected non-EU countries (India, US, Brazil, Australia, Canada, Argentina, Japan, Indonesia, Mexico, Philippines, Thailand, Viet Nam, South Africa, Kenya, Nigeria, Ethiopia, South Sudan and Democratic Republic of the Congo), maize (corn), rice (paddy basis) and wheat, five years. The original unit is tonnes (t), element code 5510 Production; these are national harvested quantities, not retail availability, current local supply, imports, inventory, sales, demand or shortage. No extrapolation, currency conversion, aggregation or inferred zero.

The edition retains **206 original official figures** (FAOSTAT flag A), 39 non-official source-flag rows with quantities withheld (E estimated, I imputed, X external), and 25 absent source rows (null; never assume zero). The conservative inclusion rules avoid known third-party caveats for Eurostat and OIV; no EU countries, wine or non-primary product series are selected. If an upstream official row is zero it remains zero; no non-official or absent quantity enters charts. Some country/crop pairs have no official values across the reference period. The status and source flag disclose why.

API: `/api/v1/annual-production?country=IN&product=rice`. The catalog exposes independent country/crop codes, source release and acquisition date, reference years and coverage. OpenAPI defines the original units, flags and missing states. Example: a documented 2024 India rice production official figure of 217,867,864.16 t, not a current food availability figure.

Source data is **not MIT**; FAO licenses the dataset [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) with [Statistical Database Terms](https://www.fao.org/contact-us/terms/db-terms-of-use/en/). Use for research, statistics and evidence, not commercial promotion or implied endorsement. Citation: FAO. 2025. FAOSTAT: Crops and livestock products (QCL). Accessed on 30 December 2026. https://data.fao.org/catalog/iso/d24a448b-3b62-4c09-8c1d-4a39bb599876. Licence: CC-BY-4.0. See `data/README.md` for extraction details.

### Country & commodity evidence explorer (v0.9)

The research workspace assembles five independent source signals for one explicitly chosen country/area and commodity, with a 34-area selection catalog (the union of existing search and price/production areas, **not** uniform source coverage). The supported selections are maize/corn, rice, wheat and bread. Clicking Load independent evidence retrieves only relevant allowlisted public sources using their existing caches, byte/time limits and request coalescing; no new provider, no automatic refresh, no demo values. A source may be unavailable even for an eligible country. Retained timestamps indicate source access, observation/reference period, and request/assembly time separately.

- Consumer search: English lexical commodity matches in the current keyword-filtered Google Trends Trending Now RSS sample, up to 50 returned titles, with approximate traffic buckets when present. A name or unrelated meaning may match. No matches are not zero demand, and traffic is not customers, sales or purchase intent. The consumer classifier recognizes the four listed commodities.
- Local retail: up to 120 latest exact-series prices, original currency/package, market and region, product code/variant/origin, observation date, source document/license and access time. The complete 90-day history stays available through the full-source link. A reference older than 14 days for weekly or 62 days for monthly collections is marked older than two collection intervals; that is an evidence-age reminder, not proof a price is invalid. Separate units are never converted or averaged.
- Annual crop production: the attributed v0.8 FAOSTAT historical snapshot, with original tonnes, official and withheld/missing flags, reference years, source revision and acquisition date. Bread is not a primary crop; no production value from other commodities is substituted.
- Merchandise imports: all-goods annual country context only, not commodity-specific flows. Food security: two independent annual population indicators, not commodity-level or acute shortage estimates. Both preserve annual reference years and original units, and can be partially unavailable. Invalid or future annual year strings are rejected.
- No source is requested for a non-covered country/commodity pair. Price-only added countries are not treated as verified consumer/trade/food-security coverage. There is no cross-source score, shortage inference, stock count, supply/demand estimate, ranking or conversion.

The UI includes independent source status cards, expandable evidence rows, provenance links and downloads of the exact loaded snapshot in JSON or CSV without requerying a provider. Formula-prefix escaping mitigates common spreadsheet injection patterns (including fullwidth symbols and leading controls), but is not universal protection across spreadsheet programs or save/reopen transformations; JSON is the lossless format for programmatic use. See [OWASP CSV injection](https://community.owasp.org/attacks/CSV_Injection). Data values, status-only rows, section scope, section access and original provenance are exported; unavailable/withheld fields remain blank with explicit status and notes.

API endpoints (each request assembles evidence from the current cached/eligible sources):
```text
/api/v1/evidence?country=NG&commodity=rice
/api/v1/evidence.csv?country=NG&commodity=rice
```
API responses carry source links, exact units, reference period, source access/revision and assembly time, source flags and coverage; the CSV carries per-section status even if there are no observation rows. All source data retains its original license/terms. The existing source-specific APIs and research datasets remain independent and accessible.

### WFP retail history and USDA WASDE report vintage (v1.0)

The research workspace now has seven distinct source sections across a **37-area selection union**. Source coverage remains independent: 31 configured search/trade/food-security areas, 5 FEWS NET countries with 10 verified retail pairs, 18 FAOSTAT historical production countries, 3 additional WFP historical retail countries and 15 individually reported WASDE countries. Research commodity choices distinguish maize/corn, rice, wheat grain, **wheat flour**, and bread. Missing source coverage is never substituted. Both added sources are frozen included snapshots, not live; no additional runtime upstream calls.

**WFP/HDX:** Bangladesh and Nepal actual retail observations, acquired 2026-12-30T19:23:39.308783+00:00, fixed source window 2026-08-18 through 2026-11-15. 659 exact native observations and 223 individual market/product series. Coarse and medium-grain rice are separate; wheat flour is **not wheat grain**. Native BDT/NPR per KG price, original decimal text, exact market, district/region, product ID, subtype, dates and actual retail flag retained. [CC BY 3.0 IGO](https://creativecommons.org/licenses/by/3.0/igo/) with [Bangladesh](https://data.humdata.org/dataset/wfp-food-prices-for-bangladesh) and [Nepal](https://data.humdata.org/dataset/wfp-food-prices-for-nepal) attribution. Source hashes and extraction instructions in `tools/wfp/README.md`. Older than 60 days is marked; no USD conversions or cross-source, currency or subtype averages.

**USDA WASDE:** Report 678, released December 10, 2026; acquired December 30, 2026 19:22:37 UTC. 15 individually reported countries, 26 country/grain pairs, 78 three-period marketing-year balances, 468 original numeric metrics. Six fields: beginning stocks, production, imports, total domestic use, exports, ending stocks. 2024/25 blank original flag is unflagged (not asserted final), 2025/26 Est., 2026/27 Proj. Exact metric labels and original decimal text, including reported zero, retained. Original Million Metric Tons on local marketing-year basis. WASDE rice is **milled basis**, separate from FAOSTAT historical primary rice paddy production and WFP retail variants; no cross-source mixed metrics or shortages. Marketing-year stocks are not live retail inventory; domestic use is not observed customer demand. No regional aggregate substitution. Selected federal-government numerical facts only, [USDA rights information](https://www.nal.usda.gov/web-policies-and-important-links), no claim to third-party rights or endorsement. See `tools/wasde/README.md` for original source/report links, hashes and validation.

```text
/api/v1/wfp-prices?country=BD&product=wheat_flour
/api/v1/wfp-prices?country=NP&product=rice
/api/v1/wasde?country=IN&product=rice
/api/v1/evidence?country=BD&commodity=wheat_flour
/api/v1/evidence.csv?country=IN&commodity=rice
```

Source panels, API schemas and exports retain separate source access/reference dates, original value texts, units and provenance. CSV sourceValue preserves exact WFP/USDA text; flag preserves actual retail, estimate/projection or blank original marking, with status explaining meaning. Missing is never zero, projection is never measured actual.

### Optional private model-assisted evidence review

The public observatory never asks for model API keys, calls a paid model, or presents model output as measured data. An experimental, separate single-operator loopback gateway is in [tools/ai-local](tools/ai-local/README.md). Default model access is disabled; an operator may opt in locally using an environment variable with their own credentials. Its bounded model request selects only identifiers of already verified USDA WASDE facts; model outputs are validated and cannot supply new quantities. The model adapters have offline mock tests only; actual provider access, model availability, and costs have not been verified. Do not expose or proxy this sample publicly.

## Global reference map and selected-source refresh (v1.1)

- All 249 assigned ISO alpha-2 countries/territories/areas are selectable by name or code. 244 have generalized Natural Earth polygon geometry, Gibraltar/Tuvalu/Vatican have representative points only, and Bouvet Island/U.S. Outlying Islands are selector-only. Hover or keyboard focus identifies the area, click/touch selects. No inferred location, claim of national sovereignty, or demand heatmap.
- **Geography is not evidence coverage.** The cross-source explorer configures 37 areas; consumer search/trade/food-security context covers 31. Map selection updates only independently supported selectors. Unsupported countries display no coverage, do not request a feed, and existing other panels retain their explicit country labels. Source availability, product and time coverage vary. See [reference geography sources and terms](data/map-sources/README.md).
- Optional lazy subdivision name-only reference: 5,046 entries for 200 areas from pinned Debian iso-codes snapshot (LGPL-2.1-or-later). No claim of current boundaries or actual province-level quantities. FEWS/WFP source-documented market/region/district labels stay separate. Raw source and transformation scripts are distributed under their original terms.
- Consumer refresh remains opt-in every five minutes in a visible, online tab; selected FEWS NET price panel has its own manual Refresh and opt-in one-minute eligibility timer. Healthy selected price requests are at most hourly, matching provider cache policy; failures back off (including Retry-After), switching selection aborts old requests, hidden/offline tabs pause. Cached observations retain their source timestamp; distinct last completed check, source retrieval, observation date and freshness status. A one-minute eligibility check does not imply a new source observation. Frozen WFP/FAO/USDA snapshots are never auto-polled.
- The optional private local model-review sample has no dependency on public dashboard runtime, no public API key input, no automatic calls, no new measured data and no live provider verification.

## v1.2: reference provinces and Afghanistan historical prices

The separate lazy reference map includes 292 source polygons in 11 countries: India 36, Afghanistan 34, Bangladesh 7, Nepal 14 former zones (explicit legacy opt-in only), US 51, Canada 13, Brazil 27, Japan 47, Germany 16, Nigeria 37, South Sudan 10. Natural Earth admin-1 v5.1.1 (2022), public-domain generalised beta data. No current legal boundaries or measured regional evidence join. Afghanistan duplicate codes and Bangladesh incomplete divisions are explicit; Nepal former zones are not current provinces. See [map source and reproduction details](data/map-sources/README.md).

WFP Afghanistan adds 201 actual native AFN/KG retail observations, all dated May 15, 2026, not current prices. 31 wheat grain ID84 source region labels, 34 each rice high/low, flour high/low and bread. A separate source-reported region filter does not join to administrative polygons, aggregate prices or infer stock, demand, consumption or shortages. Merged 860 WFP observations retain each country's retrieval date and observation window. CC BY 3.0 IGO. News ingestion is unconnected: GDELT ArtList returned 503, documented FAO RSS and USDA NASS checks 403, ReliefWeb requires approved appname. Source links only, no fabricated news.

### v1.3 dashboard usability and reference geography

Selected consumer summary and source status appear before the long map, with accessible direct section links and map-specific evidence jump links. A selected map area changes only supported independent panels; choosing the same country retains previously loaded observations. Unknown/failed results clear the old consumer label and data; late responses are aborted/ignored, requests have a 20-second client timeout, and exports remain disabled while unavailable or pending. Demo is explicitly selected, never a fallback. Optional state/province reference opens lazily and loads only the selected supported country. Short UI transitions respect reduced-motion.

Reference map expansion: 41 countries with 1,007 generalized admin1 source polygons. Natural Earth 2022 public-domain source inventory identifies 239 assigned ISO areas with source records (4,596 raw source records overall, including 2 nonassigned source groups); only 41 are published in this bounded pilot. Do not infer current legal boundaries, province-level quantities, or regional administrative completeness. No raw 14.9MB archive bundled; exact original source URL/hash and deterministic generator documented.

## v1.3 annual World Development Indicators context

The included WDI source-ID-2 snapshot was independently reconciled against raw official API catalog and bulk receipts (same bulk SHA across repeated acquisitions), and four individual indicator/economy requests matched exact values. 217 nonaggregate World Bank economy entries, 208 with at least one published value, 532 reported and 119 missing cells across three indicators (207 annual merchandise imports, 168 undernourishment, 157 moderate/severe food insecurity). 215 match assigned ISO map codes; World Bank codes XK (Kosovo) and JG (combined Channel Islands) are additional economy choices, not map areas. Both currently have no rows in this snapshot. Cross-source research union is 218 choices including Taiwan from the prior catalogue, consumer live feeds remain 31. Geographical map remains 249 ISO area choices.

Annual reference periods are indicator-specific (imports 2016–2025; undernourishment 2018–2024; food insecurity 2017–2024). WDI release date 2026-12-16, retrieved 2026-12-30T20:02:15+00:00. Historical, no current demand, product-specific/region-level imports, household identification, shortage or stock inference. Published 2.5% undernourishment may signify below 2.5%; no numeric substitution. CC BY 4.0, World Bank and underlying WTO/FAO source attribution and terms preserved. Acquisition receipts, raw bounded replies and offline reconciliation extractor in tools/wdi. Verified snapshot SHA c3c4724b3415d39e4a8ed4554293523ed624c4eac5f11a3192729f44d83136ee.

Endpoint: `/api/v1/wdi-context?country=AF` (includes 3 historical observations, original reference years and source fields). WDI-only economies get the separately identified frozen annual trade/food rows in `/api/v1/evidence`; the 31 configured consumer/live context markets retain original live-feed behavior, failures never fall back to WDI values. Separate WDI panel available for all included economies, even where none reported. No new live upstream calls or automatic refresh introduced.

Optional browser QA: run from repository root with a compatible sandbox-enabled Chromium and Python Playwright: `CHROMIUM_PATH=/path/to/chromium python3 tools/browser/qa_v13.py`. Mock unavailable network receipts explicitly; static evidence is the actual pinned included source. No external browser requests.

## v1.4 Global Market Intelligence

TrendAtlas's public dashboard and dedicated [Full Map](https://trendatlas-litil.buddingart256.chatgpt.site/map) are designed for independent evidence exploration. Map-only view hides the analysis panel while preserving interactive country selection, zoom/recenter, keyboard navigation and exit. A strict black/white theme uses red branding, separate neutral source-status markers, and small labelled high/low crop indicators. Country hover names and static crop summaries do not send network requests. For countries with at least two official, same-year FAOSTAT primary crop production observations, highest/lowest refer only to those reported crops in tonnes; they are not demand, stock or shortage estimates.

Google Trending Now official selector documents 125 configured country/area choices (31 prior, 94 additional). Six new RSS endpoints (KR, PK, EG, SA, TR, BD) were actually checked on Dec 30 2026, and remaining new configurations are not yet live-tested. These are source coverage configurations, not guaranteed retrieval. New consumer markets request only the selected Google RSS endpoint, not dynamic trade data. No all-country polling; source errors are explicit and never return synthetic values. The older 31-market live annual context remains separate. The independent pinned WDI national annual evidence offers 217 economies, and the research selector has 218 options. See tools/trends for exact receipt, terms, mapping and tests.

Canonical URLs, robots.txt, sitemap.xml, descriptive page metadata and semantic navigation are provided. Search engine inclusion and ranking are not guaranteed. Per-country admin1 payloads are individually compressed in the existing Worker bundle, decompressed on demand with standard web APIs; unchanged original bytes, weak ETags, conditional GET/HEAD, local assets and bounded caching preserve the existing routes without assuming a static asset binding.

Optional integrated browser QA: CHROMIUM_PATH=/path/to/chromium python3 tools/browser/qa_v14.py (requires sandbox-capable Chromium and Python Playwright); mock live receipts, actual pinned source assets.

## v1.5 national annual food balances (FAOSTAT FBS)

Independent historical product-group balance panel, `/api/v1/food-balances?country=AF&product=S2511`, and an eighth independent research evidence section for the related broad maize/rice/wheat groups. The standalone FBS panel also supports barley and raw-equivalent sugar. Country selectors link only if source coverage exists; no broad group is substituted for exact flour or bread. Existing source-specific datasets, units, and geographic coverage remain separate.

26 selected national areas, five FBS groups, 2022–2024, five balance elements. 1,950 public cells: 388 source E estimated domestic supply quantities, 1,528 imputed values withheld, 32 source absences, two negative source E anomalies withheld. No source A official value in this snapshot; no actual import/export/production/food quantity available under the strict public policy. 129 latest calendar-year 2024 estimates. Afghanistan wheat-and-products 2024 domestic supply quantity is 8,652 thousand tonnes, E estimate; imports unavailable. Do not treat food availability as consumption, domestic supply as sales, or any figure as present-day inventory or shortage.

Source FAOSTAT FBS release edition 2026-12-21, retrieved 2026-12-30T20:15:11.635683+00:00. FAO. 2026. FAOSTAT: Food Balances (2010-). Accessed on 30 December 2026. https://www.fao.org/faostat/en/#data/FBS. Licence: CC-BY-4.0, subject to [FAO statistical database terms](https://www.fao.org/contact-us/terms/db-terms-of-use/). Noncommercial evidence and education, no enterprise promotion or FAO endorsement. [Source catalogue](https://data.fao.org/catalog/iso/2f264bb6-1238-459a-bf8b-0e2d0a16804a), [methodology](https://files-faostat.fao.org/production/FBS/New%20FBS%20methodology.pdf). Exact source receipt, original code lists, manifest, filtered data hash and bounded streaming reproduction script at tools/fbs; no private raw selection distributed. Frozen data is not polled and never masquerades as a live update.

The v1.5 presentation is map-first: compact heading, grouped controls, visible world map before explanatory pathways. The selected live dashboard mode checks every 60 seconds by default while visible and online; an unchanged cached source receipt retains its original retrieval timestamp, and the completed dashboard-check time is separately displayed. Manual refresh shares the same selected-country source cache and single-flight requests. No full-page reload, bulk queries, or frozen source polls. The decorative brand dot is aligned to the main wordmark line with a continuous subtle pulse; selected live-mode control light indicates mode only, not freshness. Source status pulses only during fetching. Reduced-motion disables the pulse.

### v1.5.1 automatic dashboard checks

On initial real-mode page load, the consumer minute-check control is checked by default; uncheck to pause. First check waits until the initial selected request completes. Demo, hidden and offline views pause; no overlap or bulk polling. Map-only does not poll. The selected-source server cache (at least five minutes for healthy feeds and longer on backoff), original observation/retrieval times and independent static historical evidence are unchanged. FEWS price polling remains separately opt-in.

## v1.6: world population and food-energy evidence

Immediate map-first workspace with actual selected consumer receipt and up to three latest returned topic headlines alongside the full global map. Default-on minute checks (pause control) keep upstream five-minute minimum cache and backoff. Missing or failed source is shown as unavailable, demo is explicitly labelled and map-only does not poll.

Separate world aggregate panel follows the map: independent 2010=100 annual UN WPP population and FAOSTAT total food-energy supply series, common years 2010–2024. 2024 population 116.238734 (medium projection; 8,161,972,572 persons July 1); 2024 food energy 125.122425 (FAO E estimate, 8977034030.110001 million kcal); FAO separately published per-capita 3024.16 kcal/person/day, with its own denominator. Not a shortage score or actual intake. Red and green represent only the explicitly labelled series, not good/bad outcomes; plot ends at 2024.

A separate green modeled current-year birth counter uses the exact UTC civil-year duration, WPP medium scenario projected annual births and elapsed fraction of the year. 2026 projected births 132,503,469, average ~4.20/sec; not live observed births and not population net change. Pause control, visibility pause and reduced-motion slower updates. No fabricated red food clock or projection. Read-only `/api/v1/world-pop-food` returns the attributed immutable public normalized dataset with 15 overlap years and 151 historical/projected population years. Exact source provenance and public reproduction/test guidance in tools/world-pop-food; private raw and source archives excluded.

### v1.6.1 Hindi consumer keyword precision

The food/drink, apparel and footwear keyword catalogue includes selected Hindi/Devanagari staple foods, garments and footwear, including orthographic variants (e.g., गेहूँ/गेहूं, कुर्ती, कमीज़, जूतों, स्नीकर्स). Match-only normalization uses NFKC and recognizes an optional join control inside a Devanagari virama-letter conjunct. Unicode letters, combining marks, digits, connector punctuation and join controls prevent a keyword matching inside an unrelated word or glued mixed-script token (e.g. चावला, दालचीनी, जूतेवाला, shirtक). ASCII English terms use the same safer boundary; existing other-language substring strategy remains unchanged. Explicit phrases such as खाना बनाने की विधि and मक्के की रोटी are accepted, but broad standalone खाना and potentially ambiguous मक्का are not. Punctuation-separated words retain multi-category matches; alternate spellings must be explicitly listed. This is a conservative lexical rule, not a Hindi morphological analyzer, intent classifier, general translation system or sales forecast. Proper names and contextual ambiguity can still yield false positives/negatives. Input title (XML-decoded source text), dates, approximate traffic bucket, country and source provenance remain unchanged and unmatched topics are excluded rather than assigned a false category. Keyword matches do not establish demand.

To reproduce real local built-API UI smoke tests without contacting providers: CHROMIUM_PATH=/path/to/chromium python3 tools/browser/qa_v161.py. This test uses a controlled RSS fixture, real backend classifier and existing desktop/mobile category controls; it does not establish current public endpoint availability.

### v1.6.2 map-only corner control

The dashboard heading reads **Global Market Live Update**, with explicit live public-feed checks and dated historical-source context. The small four-corner icon inside the map's top-right edge opens the dedicated enlarged view directly (`/map?country=PK&view=map-only`, for example), retaining the selected ISO code. No separate visible header Full Map button. The inward four-corner icon returns to the dashboard with the selected country, including changes made in the enlarged view. Visible map-only mode hides dashboard panels, detail inspector, admin reference and header; zoom/pan/reset, native all-area country selector, map legend and keyboard map navigation remain available. Icon-only 42px targets have accessible names and tooltips. This is an enlarged map-only page, not a claim of native browser/OS fullscreen. No upstream feed requests are triggered by map-only mode. Actual local mobile/desktop interaction test: `CHROMIUM_PATH=/path/to/chromium python3 tools/browser/qa_v162.py`.

### Eurostat monthly commodity imports (v1.6.4)

This independent frozen pilot includes all 27 EU member-state national reporters and HS4 products 1001 (wheat and meslin), 1005 (maize or corn), 1006 (rice) from [Eurostat Comext DS-045409](https://ec.europa.eu/eurostat/databrowser/view/ds-045409/default/table?lang=en). Four monthly reference periods August–November 2026; 186 of 324 source-published values, 138 missing. All reporters have August and September values; eight have October values; November is not yet reported for any. Greece is GR (not EL); Austria is HS4 only, not CN8. The original 100 kg net-mass unit is retained as exact decimal text; tonnes = source quantity ÷10, no other unit conversion or interpolation. Reporter labels and source dates are retained. WORLD partner includes intra- and extra-EU trade; do not sum national totals into a regional aggregate. Source-published data may include estimation and revision even without a flag. Flagged observations are withheld, missing values are never zero, and genuine source-supplied zeros are preserved. This is not live demand, supply, inventory or shortage. The snapshot is independent of the one-minute consumer feed refresh.
 
Source: Eurostat. Selected subset and unit conversion by TrendAtlas; Eurostat is not responsible for the modifications. [Copyright notice and data reuse terms](https://ec.europa.eu/eurostat/help/copyright-notice); [methodology](https://ec.europa.eu/eurostat/cache/metadata/en/ext_go_detail_sims.htm). Austria’s declaring-country CN8 detail and non-EU reporter data are not included. No endorsement. United States Census commodity APIs now require an activated key; the public USDA monthly workbook could not be accessed in this environment. No US commodity figures are fabricated.

The bounded public source query, source update and access times, original country/product labels, raw-response SHA-256 and coverage travel with `/api/v1/monthly-imports`. The extractor is in `tools/eurostat/extract.py`. Use `python3 tools/eurostat/test_public.py` for offline synthetic regression tests; re-running the extractor may obtain revised data, so review rights and provenance before publishing any update.

### India mandi price explorer (v1.6.5)
Use the map's India quick link or source catalog to open the local-only explorer. Import a lawfully obtained AGMARKNET CSV limited to supported grains in INR/quintal, filter by state and commodity, and clear it without uploading. It preserves the distinct market, variety, grade, date, min/max/modal and raw decimal strings. It rejects malformed, non-grain, contradictory and duplicate rows in full. It does not estimate supply, demand, population or inventory. Source: [India OGD DMI mandi prices](https://www.data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi), [GODL India](https://data.gov.in/Godl), [DMI SOP](https://www.agmarknet.gov.in/DailyDataEntry/Docs/SOP_DEO.pdf#page=6). Bulk export requires the portal's own access workflow, API use a registered key. Public preview alone cannot establish a verified data feed; no fetched or demo records are bundled. User must confirm source units; local file is not independently verified.

### UK overseas grain imports (v1.6.6)
Select the UK map quick link or `#ukImportsPanel`. This frozen HMRC OTS October 2026 publication contains August–October records for HS4 1001, 1005 and 1006, EU import flow 1 versus non-EU flow 3. 1,269 published detailed records aggregate to 233 partner-month-grain-flow rows across 63 reported partners and 18 flow totals. Sums reproduce the official API grouping independently. Net mass (reported kg) and statistical value (GBP) are separate variables, not consumer prices or demand. Four source records have positive value with zero coded mass; affected sums remain visible with a partial-weight warning. Unreported/suppressed commodities or partners may be absent; no zero imputation or complete national total claim. Source [HMRC October 2026 OTS](https://www.uktradeinfo.com/trade-data/overseas/2026/uk-overseas-trade-in-goods-statistics-october-2026/), [API docs](https://www.uktradeinfo.com/api-documentation), [terms](https://www.uktradeinfo.com/terms-and-conditions), [OGL v3](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/), Crown copyright. Exact raw receipts and reproducible transformation in `tools/hmrc/`; API path `/api/v1/uk-grain-imports`.
