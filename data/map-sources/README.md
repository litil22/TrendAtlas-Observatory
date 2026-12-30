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
