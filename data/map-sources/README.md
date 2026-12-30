# Third-party reference geography and subdivision names

Natural Earth official v5.1.2, commit f1890d9f152c896d250a77557a5751a93d494776, 1:50m admin-0 map units and tiny countries: https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-details/. Public-domain vector data: https://www.naturalearthdata.com/about/terms-of-use/. Generalized source de facto control representation, not sovereign recognition, survey boundaries or measured market geography.

Debian iso-codes source snapshot: https://salsa.debian.org/iso-codes-team/iso-codes. Original JSON files and exact notice/license included in this directory. No current administrative-status assertion. Name-only subdivision data and its generated JS remain LGPL-2.1-or-later; original TrendAtlas application code retains MIT. The original source snapshot and build recipe are distributed for reproducibility. Source file SHA-256 checks and map metadata are included in the generation scripts and ../map-metadata.json. Raw files are not served by the dashboard Worker.

From repository root:
```
python3 tools/build_iso_codes.py
python3 tools/build_world_map.py
python3 tools/build_subdivision_names.py
npm run build
```

## Admin-1 reference pilot

Natural Earth official [10m admin-1 states/provinces](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/), version 5.1.1, 2022 archive; public domain, beta, generalized source de facto boundaries. Original official download https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_admin_1_states_provinces.zip ; SHA256 efc59726337323058f9446210adc96673179cd344e053666ee3d28cb58ba2b05 ; 14,909,524 bytes. Raw archive deliberately not bundled; download separately to data/map-sources/ne_10m_admin_1_states_provinces.zip and verify SHA. Build-only pinned dependency: python3 -m pip install --no-deps -r tools/admin1-requirements-build.txt ; python3 tools/build_admin1.py ; npm run build ; npm test. Offline CI checks generated country hashes/counts/geometry and caveats, no remote download. The generator verifies raw archive digest/version and uses separately licensed ISO data for code-presence flags only.

11 countries, 292 source shapes: IN36, AF34 (32 distinct codes; AF-PAR and AF-URU duplicate; AF-DAY/PAN absent), BD7 (incomplete current divisions), NP14 historical zones (explicit opt-in, not current provinces), US51, CA13, BR27, JP47, DE16, NG37, SS10. No regional data join or inferred measurements.

### Expanded v1.3 pilot

41 country-local assets, 1,007 source polygons, total generated JSON 1,892,112 bytes (651,608 bytes individual gzip). Offline tests verify all asset hashes/counts and bounds. The source inventory `../admin1-source-inventory.json` enumerates 4,596 archived source records across source and reference groups, 239 assigned ISO areas with source records, and 41 published pilot countries. Presence in inventory does not imply current geometry, complete correct codes, or an evidence layer. The browser fetches only a selected country's generated file when opening the reference disclosure, not the full source archive or inventory.
