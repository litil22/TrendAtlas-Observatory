# TrendAtlas WDI source reconciliation (private staging artifact)

No public changes. A previously supplied competing snapshot is unavailable after a cloud checkpoint rollback and its provenance cannot be inspected. Do not use its disputed numbers. This artifact is derived exclusively from the complete official, keyless World Bank WDI source=2 raw replies saved alongside it. The exact multi-country/multi-indicator response has SHA256 `9d6a7cc8599584776655d032c0180c15642cd8fc2b89df18da56430e1b331ea2`, equal to the digest observed twice before rollback. Catalog SHA256 also matches earlier reads. All four disputed pairs independently fetched from their individual official endpoints have the same WDI revision 2026-12-16, exact WB economy ID, indicator, year, value, flag and decimal as their bulk rows. `extract_verified.py` refuses a mismatch and does not choose among inconsistent observations. Original competing artifact is not reconstructed or silently relabeled.

## Reproduce from archived raw bytes

```sh
python3 -B -m unittest -v
python3 -B extract_verified.py --retrieved-at TIMESTAMP --output NEW.json
```

Use the ISO `retrievedAt` value in `verified-snapshot.json` for identical snapshot reconstruction. All URL and raw byte SHA receipts, source terms, population/import units and reference years are in the output. The data are published annual statistics as of a particular WDI revision, not live data, commodity imports or provincial quantities. No imputed zeros. No source endorsement. Keep the 249-area ISO map separate from the World Bank's nonaggregate area catalog; XK/XKX Kosovo and JG/CHI Channel Islands are World Bank-only groups/codes, not new ISO geometries.

Source policy: [World Bank WDI Dataset Terms](https://www.worldbank.org/ext/en/legal/terms-conditions/datasets); [FAO Statistical Database Terms](https://www.fao.org/contact-us/terms/db-terms-of-use/en); [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Indicator-specific source and attribution in output. Official [WTO all-merchandise imports](https://data.worldbank.org/indicator/TM.VAL.MRCH.CD.WT), [FAO undernourishment](https://data.worldbank.org/indicator/SN.ITK.DEFC.ZS), [FAO moderate/severe food insecurity](https://data.worldbank.org/indicator/SN.ITK.MSFI.ZS).
