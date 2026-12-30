# TrendAtlas Observatory

**Open consumer signal intelligence, built for evidence rather than hype.**

TrendAtlas brings public country-level Google Trending Now RSS observations and World Bank all-merchandise trade context into a responsive, provenance-focused dashboard. It lets creators, researchers and retailers inspect candidate topics, discover categories, compare feed coverage, export records, and optionally calculate a gap using **their own** comparable aggregate demand and supply observations.

## Run locally

Requires Node 20+ (no dependencies or API keys).

```sh
npm run build
npm test
npm start
```

Open http://127.0.0.1:8080. The application starts in explicitly synthetic demo mode, then lets you opt into live feeds. Refresh reuses a cached source snapshot for five minutes. Only the selected country and manually requested comparison country are fetched per user action. In environments requiring a configured HTTP proxy, Node 24 supports `NODE_USE_ENV_PROXY=1`; no proxy or credentials are bundled.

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
