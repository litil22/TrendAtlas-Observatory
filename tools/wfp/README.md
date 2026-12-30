# WFP/HDX historical retail snapshot

Source: World Food Programme, Food Prices data via OCHA Humanitarian Data Exchange. [CC BY 3.0 IGO](https://creativecommons.org/licenses/by/3.0/igo/) was verified against publisher-listed HDX metadata. Source guide: https://hdx-hapi.readthedocs.io/en/latest/data_usage_guides/food_security_nutrition_and_poverty/#food-prices-market-monitor. No endorsement; data is separate from the application's software license.

- [Bangladesh dataset](https://data.humdata.org/dataset/wfp-food-prices-for-bangladesh), resource 966ab7ac-56d6-4dac-8eba-dfe815d59a52, 5,106,806 bytes, SHA-256 5711cd5ba5c805db75f369ea74e3e177f1a7d0ae4c1ecf5b91b62d0bf48ac537, metadata modified 2026-12-13T08:45:39.228143.
- [Nepal dataset](https://data.humdata.org/dataset/wfp-food-prices-for-nepal), resource 10bae3d7-82bf-4caf-a216-5fb4a8ff6e43, 6,147,379 bytes, SHA-256 5e98f1e76d0b9fd59c2b08f06dcb4a77ceb7838c955e9e7d8fa0676681b367d9, metadata modified 2026-12-27T09:01:33.228810.

Frozen acquisition 2026-12-30T19:23:39.308783+00:00. Fixed source observation window 2026-08-18–2026-11-15 (latest source date), not a rolling window from browser requests. 659 actual Retail/KG observations, 434 Bangladesh and 225 Nepal; 223 exact market/product series including Bangladesh coarse rice 55, wheat flour 93, Nepal rice subtype 50 and wheat flour 25. Native BDT/NPR price strings, markets, district/region, product IDs, subtypes and dates retained. No conversion/averaging/inference. Wheat flour requires a distinct selection, never substituted for grain. Original source USD field remains in the original derived artifact for reproducibility but is not exposed as converted price evidence in the API/dashboard.

The extractor accepts fixed-source HDX metadata/resource IDs, validates license and restricted resource redirects, bounds reads, rejects invalid/future dates and conflicting duplicate identities. The application additionally restricts exact local currency, KG, actual Retail and subtype. To reproduce or update, separately review official dates, terms, observations, hashes and coverage; output must be a new artifact, not relabeled current.

```sh
python3 tools/wfp/extract.py --output /path/to/new-wfp-snapshot.json
python3 tools/wfp/test_extract.py
```

Original BD/NP snapshot data/wfp-source-snapshots/bd-np.json SHA-256 913a585bbbab16ff3266d8e3e7b04c58b8eb38d3bac63bea6589d7ecefcbe2f9. Original full CSVs are not packaged. No customer demand, retail stock, shortage or crisis classification.

## Afghanistan extension

Official [AF dataset](https://data.humdata.org/dataset/wfp-food-prices-for-afghanistan), resource 03e6ce5d-03a2-4e60-8d04-afa39c5972f4, retrieved 2026-12-30T19:44:09.592518+00:00. Original individual derived snapshot data/wfp-source-snapshots/af.json hash bb1703794f74adbce986d298e1df404bdf8697afc477e8f594c65131c860bb0c. All 201 rows observed 2026-05-15, fixed window Feb15–May15, 34 original source province labels. 31 wheat grain series, 34 each flour low/high, rice low/high, bread. Native AFN/KG, stale beyond 60 days. Original source details and hashes in individual artifact. No geographic boundary join or regional aggregation. Merged data/wfp-prices-2026-12.json hash 9578b18f61af3dc64a64fc09d3742cf2df73ae9e355c6c67b916c49c4c9beebe, 860 observed records. Independent country retrieval time retained; top-level earliest retrieval only.

Run: python3 tools/wfp/extract.py --country AF --output /path/new-af.json ; python3 tools/wfp/merge_snapshots.py data/wfp-source-snapshots/bd-np.json data/wfp-source-snapshots/af.json --output /path/new-merge.json ; python3 tools/wfp/test_merge.py. Assembly time changes on regeneration; observations and original country access timestamps remain exact.
