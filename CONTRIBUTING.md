# Contributing
Please report reproducible issues with a source timestamp and anonymized sample where possible. Run npm run build and npm test before PRs; add a fixture regression test for parser changes and explain any source-license implications. Do not add alleged live data, unofficial scraping, arbitrary URL fetching, personal information, tracking or unsupported geography. Label proxy metrics and synthetic samples clearly. Source claims require official provider documentation. Respect maintainer and upstream terms.

## Good first contributions
- Test a category dictionary against a small, properly sourced and anonymized multilingual fixture.
- Add a documented official country/area feed only after verifying provider support and terms.
- Improve mobile keyboard accessibility or add a browser regression test.
- Add a validation test for duplicate, mixed-unit or incorrectly dated aggregate rows.
- Reproduce a source availability edge case without hammering production endpoints.

Please open a scoped issue before major changes, identify which source or screen is affected, and include a minimal reproduction. Avoid sharing private datasets or credentials.
