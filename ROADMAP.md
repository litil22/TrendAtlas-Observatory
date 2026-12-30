# Roadmap

These are goals, not claims of completed integrations or partnerships.

## Next: trustworthy monitoring
- Improve uncertainty notes, source-specific freshness and feed delivery health.
- Add localization dictionaries with native-speaker review and fixture-based false-positive checks.
- Add provider fixture regression tests and real browser desktop/mobile CI smoke tests.
- Evaluate platform-wide cache and rate limiting for production traffic; document provider request ceilings.

## Authorized coverage
- Verify more supported countries and actual regional identifiers using official provider docs.
- Add new providers only with explicit terms-provided access and redistribution rights. Record rate limits and data license.
- Keep unavailable metrics visibly unavailable. Support secure, authorized aggregate uploads; no invented data or personal data.

## Institutional food-security evidence
- Review and refresh WFP snapshots and USDA WASDE report vintages independently, with explicit licensed coverage and source flags. Do not conflate USDA milled balances, FAOSTAT paddy production or retail prices.
- Refresh the attributed FAOSTAT production snapshot only after a new verified release; consider independently licensed product-level trade and food-balance data without treating production as availability.
- Expand the five-country FEWS NET retail-price pilot only after checking each source document, usage terms, currency/unit codes and actual date coverage. Seek separately authorized supply, household and stock data; regional price levels are not stock or scarcity measurements.
- Consult recognized current IPC and WFP assessment resources, without unauthorized redistribution or inferred crisis classification.
- Include domain review and reproducible provenance checks before any operational use. No partnership or deployment by institutions is implied.

## Evidence and backtesting
- Define compatible units, product taxonomy, geography and observation windows for demand and supply.
- Calibrate with authorized historical samples and compare against actual outcomes.
- Publish evaluation limitations, uncertainty and observed false positives, not speculative precision.

- v1.1 delivered country reference map and bounded refresh. Future work: reviewed per-country admin-1 geometry and genuine source-specific regional observations; separate authoritative coverage metadata. Do not conflate names or geometry with measured regional evidence. Public model-assisted access needs an independent secure authenticated design, provider terms and tested credentials; remains out of scope for the public dashboard.
