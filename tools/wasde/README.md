# TrendAtlas USDA WASDE December 2026 snapshot

This isolated artifact provides a reproducible, frozen **marketing-year grain balance** vintage. It is not an application integration or a live demand/shortage feed.

## Source and attribution

United States Department of Agriculture (USDA), World Agricultural Outlook Board (WAOB), *World Agricultural Supply and Demand Estimates (WASDE)*, report 678, released December 10, 2026. [Official report archive](https://esmis.nal.usda.gov/publication/world-agricultural-supply-and-demand-estimates) · [Official report PDF](https://esmis.nal.usda.gov/sites/default/release-files/796182/wasde1226.pdf) · [Machine-readable December 2026 CSV](https://www.usda.gov/sites/default/files/documents/oce-wasde-report-data-2026-12.csv).

The exact CSV was obtained over HTTPS with HTTP 200, `text/csv`, 1,004,373 bytes; SHA-256 `042bceb8c895c6fe73e567c741b8c1011ff9db32bc4981f38ec161f1f14dd138`. The extractor accepts only this single pinned vintage and bounds reads to 2 MiB plus one sentinel byte. A changed hash, size, report metadata, malformed row, missing metric, or duplicate metric (even an identical duplicate) prevents publication. The complete CSV is not bundled or redistributed.

The artifact selects only published numerical facts from the USDA's federal-government report. U.S. federal government works are generally public domain under 17 U.S.C. §105; see [USDA National Agricultural Library policy](https://www.nal.usda.gov/web-policies-and-important-links) and [USDA guidance on government work](https://www.ars.usda.gov/ott/templates-agreements/). The report synthesizes federal and other data sources, so this artifact does not claim rights to underlying third-party materials, creative assets, trademarks, USDA marks, or the whole source site. Source credit is retained and no USDA endorsement is implied. The derived data are separate from the application's software license.

## Exact selection and semantics

- Country names are the 31 exact labels in TrendAtlas Observatory v0.8.0 `src/server/index.js` country catalog (no aliases, EU or regional substitutions).
- Only `World Wheat Supply and Use`, `World Corn Supply and Use`, and `World Rice Supply and Use  (Milled Basis)` are accepted. The double space in the published rice CSV is intentional.
- All reported country balances in those tables for `2024/25` (blank original flag, called **unflagged**, not asserted final), `2025/26` (`Est.`), and `2026/27` (`Proj.`) in this vintage are included. Each commodity/market year keeps the original release and status labels.
- Each balance has six independent metrics: beginning stocks, production, imports, total domestic use, exports, ending stocks. All use original `Million Metric Tons`; rice is on a milled basis. `Domestic Total` in wheat/corn and `Total  Domestic` in rice are retained verbatim as `sourceAttribute`. `Domestic Feed` is a subset and intentionally omitted, not substituted for total. No ratios or inferred gaps are generated.
- `value` is numeric for charting, `sourceValue` preserves exact original decimal formatting, including `.00` and `.64`. Missing is never replaced with zero; a reported zero remains a valid fact.
- The records are quantities over local marketing years, which may differ across countries. Estimates and projections can change when USDA publishes later reports. Release date describes the report vintage, not when production or a specific transaction occurred. In particular, domestic use is not observed online customer demand, stocks are not real-time retail inventory, and these fields do not establish scarcity, food insecurity, or shortage. World aggregates and multi-country regions are excluded. Unlisted countries have no independent row in the selected report table; no hidden extrapolation is performed.

## Coverage

| Commodity | Individual TrendAtlas countries in WASDE | Country-year balances | Metrics |
|---|---:|---:|---:|
| Wheat | 9 | 27 | 162 |
| Corn | 7 | 21 | 126 |
| Rice (milled basis) | 10 | 30 | 180 |
| Total | 15 distinct; 26 commodity-country pairs | 78 | 468 |

Each marketing year contains 26 records. The JSON `coverage.byCommodity` gives exact present and not-individually-reported country codes. Country coverage does not imply complete global coverage.

## Reproduction (Python 3.10+, standard library only)

```sh
# Download the pinned source in memory, verify, extract.
python extract_wasde.py

# Use an independently downloaded local copy instead (will also verify hash).
python extract_wasde.py --input /path/to/oce-wasde-report-data-2026-12.csv --output rebuilt.json

# Offline tests against selected facts and synthetic fixture rows.
python -m unittest -v
```

`country-catalog-v08.json` freezes the application country labels. The extractor refuses other vintages: updating the report should be a deliberate versioned change to the exact source provenance and expected coverage, not an implicit live refresh.

## Verification

- 15 automated offline tests passed, including exact title/label selection, no aggregate substitutions, metric completeness, duplicate and conflicting rows, invalid metadata and value rejection, exact source hash verification, and record coverage.
- Independent comparison of flattened JSON rows to raw CSV produced **468/468 exact source tuple matches** with no duplicate occurrences. Exact comparison to the actual v0.8 application country catalog matched all 31 codes and names.
- Independently reproduced the published December (not November comparison) 2026/27 United States six balances in all three tables using the official PDF: [wheat p.19](https://esmis.nal.usda.gov/sites/default/release-files/796182/wasde1226.pdf#page=19), [corn p.23](https://esmis.nal.usda.gov/sites/default/release-files/796182/wasde1226.pdf#page=23), [rice p.25](https://esmis.nal.usda.gov/sites/default/release-files/796182/wasde1226.pdf#page=25). India rice December projection also matches p.25 (59.00 beginning stocks, 144.00 production, 0.00 imports, 125.00 domestic use, 23.00 exports, 55.00 ending stocks million metric tons).
- Re-extraction from the pinned CSV produced byte-identical JSON: SHA-256 `50e195f85d3211ca08835bad9fb7001de894fe0d89ba9f67d72abcaa0039b617`.
