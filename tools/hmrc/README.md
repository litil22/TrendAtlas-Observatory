# HMRC OTS frozen source reproduction

Official October 2026 publication: https://www.uktradeinfo.com/trade-data/overseas/2026/uk-overseas-trade-in-goods-statistics-october-2026/
API: https://www.uktradeinfo.com/api-documentation
Terms: https://www.uktradeinfo.com/terms-and-conditions
Crown copyright, Open Government Licence v3.0: https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/

Four no-auth API responses received HTTP 200 during the 2026-12-31 UTC capture session. The exact percent-encoded request URLs, bytes and hashes are in receipts.json. No trader identifiers or personal data were requested; the geographic keys are publisher country and port IDs only. The raw records contain only published statistical values and net mass for the selected flows, months, and identified grain codes; all 1,269 returned rows (matching @odata.count, no nextLink) used suppressionIndex=0. Independent OData grouped query (18 cells) matches each sum and source row count, using exact Decimal integer values. Partner names are direct country-dimension labels, not inferred origin. No confidence that all grain imports are captured: suppressed/unclassified entries can fall outside HS4. Four records have positive value but 0 kg; affected aggregate mass is flagged as partial and original values preserved.

Run `python3 extract.py` from this folder to reproduce the JSON and `python3 test_public.py` to verify it. No network requests are made in builds or tests. Do not infer stock, shortages or demand from these observed trade records.
