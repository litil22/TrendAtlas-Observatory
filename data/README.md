# Natural Earth basemap
Source: Natural Earth, 1:110m physical land polygons.
- Upstream: https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson
- Terms: https://www.naturalearthdata.com/about/terms-of-use/
- Downloaded 2026-12-30 from the official raw GitHub repository.
- Public domain. No political boundaries; only a generalized coastline/land backdrop.
- Build maps lon/lat into equirectangular SVG paths. Marker points are original approximate feed-area positions, not locations of observations, people, or cities. No political endorsement.

# FAOSTAT QCL historical crop production snapshot

The data file `production-qcl.json` contains a selected official-figure subset from FAO's public QCL (Crops and livestock products) release; it is not licensed under this project's MIT code license. FAO [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and [FAO Statistical Database Terms of Use](https://www.fao.org/contact-us/terms/db-terms-of-use/en/) apply. Permitted research/evidence use; no promotional use or implied FAO endorsement. The [catalog metadata](https://data.fao.org/catalog/iso/d24a448b-3b62-4c09-8c1d-4a39bb599876) names potentially restricted Eurostat and OIV data, so only selected non-EU countries and three primary crops are included; external/estimated/imputed quantities are withheld.

- Official manifest: https://bulks-faostat.fao.org/production/datasets_E.json (QCL revision 2025-12-31, archive 33,127 KB as listed).
- Official source ZIP: https://bulks-faostat.fao.org/production/Production_Crops_Livestock_E_All_Data_(Normalized).zip
- Actual archive downloaded 2026-12-30, 33,921,825 bytes, SHA-256 `c5835418c18f9322e7decbd6800f93a216eaae3cdfa31acb08f0518c0c6d6853`, 545,005,770-byte CSV. The large archive is not redistributed with this repo.
- Exact source columns, country FAO/M49 and item/CPC codes, element 5510 Production, original tonnes (t) and 2020–2024 validated. Only flag A quantities surfaced; other row flags retained with null values, missing years explicitly null. Duplicate accepted records cause extraction failure. No interpolation, currency or unit conversion, aggregation or computation of shortages.
- Reproduce: obtain the current official manifest and matching archive after checking terms, revision and size. For the pinned snapshot, download the official archive and confirm hash above before running:

```sh
python3 tools/extract-production.py --source /path/to/QCL.zip --revision 2025-12-31 --accessed 2026-12-30 --through 2024
python3 tools/test_extract_production.py
npm run build
npm test
```

The extractor reads a bounded ZIP and streams the CSV; it has no network access. For a future release, verify the source revision and coverage first, use the actual acquisition date and final covered reference year, review changes in flag coverage, refresh documented hash and tests, and publish a new artifact. Historical source metadata must not be relabeled as live or continually refreshed without acquiring a new official source release.

Citation: FAO. 2025. FAOSTAT: Crops and livestock products (QCL). Accessed on 30 December 2026. https://data.fao.org/catalog/iso/d24a448b-3b62-4c09-8c1d-4a39bb599876. Licence: CC-BY-4.0.

# WFP and USDA source snapshots (v1.0)

- `wfp-prices-2026-12.json`: WFP Food Prices via HDX, CC BY 3.0 IGO, acquired 2026-12-30, fixed source window ending 2026-11-15, 659 original BD/NP actual KG observations; v1.2 merged snapshot contains 860 including AF 201 dated May 15, 2026. Source data retains exact native values and provenance; wheat flour is separate from grain. See `tools/wfp/README.md`.
- `wasde-2026-12.json`: USDA WASDE report 678, 2026-12-10 release, acquired 2026-12-30T19:22:37Z; selected publicly published federal-government numerical facts, exact labels/flags and Million Metric Tons marketing-year values. No claim to third-party rights; see `tools/wasde/README.md`.
- Neither data file is covered by application MIT code license. Source-specific license/rights attribution applies; complete original CSVs not included. Fixed independent snapshots, not interchangeable with FEWS NET or FAOSTAT, not live.

## Global reference geography

`map-metadata.json`, `iso-alpha2.txt` and `map-sources/` record the 249-code reference map and optional subdivision names. Natural Earth v5.1.2 source map units/tiny points are public domain. Debian iso-codes source and generated subdivision name module remain LGPL-2.1-or-later. See map-sources/README.md and included original notices/licenses. These are reference geography, never measured supply/demand or proof of geography-specific source coverage.

## WDI v1.3

`wdi-context-2026-12.json`: exact reconciled source snapshot SHA c3c4724b3415d39e4a8ed4554293523ed624c4eac5f11a3192729f44d83136ee. World Bank WDI source 2, revision Dec16 2026, acquired Dec30 20:02:15 UTC. 217 nonaggregate economy codes, 532 actual historical values and 119 absent cells. 215 assigned ISO map codes, two WB-only entries XK/JG; 208 with actual data. Annual all-merchandise imports and national/economy food-security population indicators, not current market demand. Publisher units, original years, availability and attributions retained. See tools/wdi/README.md for receipts and reconciliation.

## Eurostat monthly grain imports v1.6.4

`eurostat-monthly-imports-2026-12.json`: all 27 EU national reporters, WORLD partner, three HS4 products, Aug–Nov 2026. Source DS-045409 last updated Dec 16, retrieved 31 Dec 2026. 186 source-published / 324 cells; 138 unavailable. Austria HS4, not restricted CN8; no non-EU reporters. Eurostat [reuse notice](https://ec.europa.eu/eurostat/help/copyright-notice) applies instead of code MIT license; source acknowledged, selected subset and tonnes conversion by TrendAtlas; Eurostat is not responsible for modifications. Historical imports only, not demand, supply inventory or shortage.

## India AGMARKNET local import
No market observations are bundled. Users obtain exports from the [official DMI resource](https://www.data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi). Grain price convention [DMI SOP](https://www.agmarknet.gov.in/DailyDataEntry/Docs/SOP_DEO.pdf#page=6); user must verify their selected source file uses INR/quintal. Data is user-provided in memory, not verified, not uploaded. Source data subject to [GODL India](https://data.gov.in/Godl) and source access requirements; no endorsement. Public preview sampled but search fetched a sandbox warning; with no independently verified bulk feed, no preview data republished.

## UK grain imports (v1.6.6)
`hmrc-grain-imports-2026-12.json` contains the August–October 2026 UK OTS published-record snapshot. Source: HM Revenue & Customs, UK Trade Info Overseas Trade Statistics, October 2026 publication vintage, captured December 31, 2026 UTC. [Release](https://www.uktradeinfo.com/trade-data/overseas/2026/uk-overseas-trade-in-goods-statistics-october-2026/), [API](https://www.uktradeinfo.com/api-documentation), [reuse terms](https://www.uktradeinfo.com/terms-and-conditions), [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Crown copyright; calculations by TrendAtlas, no endorsement. Raw query receipts and recomputation in `tools/hmrc/`. It is not complete national trade, live demand, retail prices, stocks or supplies. Four underlying zero-coded mass records with positive GBP values make two groups potentially incomplete by weight; affected rows labeled, source exact kg/GBP strings retained. No source nonzero suppression indices returned; other undisclosed grain may be absent.
