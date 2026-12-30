#!/usr/bin/env python3
"""Extract the pinned December 2026 USDA WASDE country-level vintage."""

import argparse
import csv
import hashlib
import io
import json
import re
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path
from urllib.request import Request, urlopen

URL = 'https://www.usda.gov/sites/default/files/documents/oce-wasde-report-data-2026-12.csv'
SHA256 = '042bceb8c895c6fe73e567c741b8c1011ff9db32bc4981f38ec161f1f14dd138'
SIZE = 1_004_373
MAX_BYTES = 2 * 1024 * 1024
REPORT_NUMBER = '678'
REPORT_DATE = 'December 2026'
RELEASE_DATE = '2026-12-10'
RELEASE_TIME = '12:00:00.0000000'
COLUMNS = (
    'WasdeNumber', 'ReportDate', 'ReportTitle', 'Attribute',
    'ReliabilityProjection', 'Commodity', 'Region', 'MarketYear', 'ProjEstFlag',
    'AnnualQuarterFlag', 'Value', 'Unit', 'ReleaseDate', 'ReleaseTime',
    'ForecastYear', 'ForecastMonth',
)
TABLES = {
    'World Wheat Supply and Use': ('Wheat', 'Domestic Total'),
    'World Corn Supply and Use': ('Corn', 'Domestic Total'),
    'World Rice Supply and Use  (Milled Basis)': ('Rice', 'Total  Domestic'),
}
STOCKS_AND_FLOWS = {
    'Beginning Stocks': 'beginningStocks', 'Production': 'production',
    'Imports': 'imports', 'Exports': 'exports', 'Ending Stocks': 'endingStocks',
}
METRICS = ('beginningStocks', 'production', 'imports', 'domesticUse', 'exports', 'endingStocks')
PERIODS = {'2024/25': '', '2025/26': 'Est.', '2026/27': 'Proj.'}
STATUS = {'': 'unflagged', 'Est.': 'estimate', 'Proj.': 'projection'}
UNIT = 'Million Metric Tons'
EXPECTED_COUNTRIES = {
    'Wheat': {'AR', 'AU', 'BR', 'CA', 'IN', 'JP', 'NG', 'GB', 'US'},
    'Corn': {'AR', 'BR', 'CA', 'JP', 'MX', 'ZA', 'US'},
    'Rice': {'BR', 'IN', 'ID', 'JP', 'MX', 'NG', 'PH', 'TH', 'US', 'VN'},
}
SOURCE = {
    'publisher': 'United States Department of Agriculture, World Agricultural Outlook Board',
    'name': 'World Agricultural Supply and Demand Estimates (WASDE)',
    'wasdeNumber': REPORT_NUMBER,
    'reportDate': REPORT_DATE,
    'releaseDate': RELEASE_DATE,
    'releaseTime': RELEASE_TIME,
    'forecastYear': '2026',
    'forecastMonth': '12',
    'sourceUrl': URL,
    'sourceBytes': SIZE,
    'sourceSha256': SHA256,
    'publicationUrl': 'https://esmis.nal.usda.gov/publication/world-agricultural-supply-and-demand-estimates',
    'reportPdfUrl': 'https://esmis.nal.usda.gov/sites/default/release-files/796182/wasde1226.pdf',
    'sourceCoverage': 'Selected annual country-level balances from a single December 2026 report vintage.',
    'rightsNote': 'Derived from published USDA federal-government numerical facts. U.S. government works are generally public domain in the United States (17 U.S.C. § 105); no claim is made for third-party material, USDA logos, or other material beyond these selected facts.',
    'rightsReference': 'https://www.nal.usda.gov/web-policies-and-important-links',
    'interpretationLimit': 'Historical/estimated/projected marketing-year quantities, not live supply, stock-on-shelf, customer demand, shortage, scarcity, or retail availability. Rice is on a milled basis; local marketing-year definitions can differ.',
}


def load_catalog(path):
    payload = json.loads(Path(path).read_text(encoding='utf-8'))
    entries = payload['countries']
    if not isinstance(entries, dict) or not entries:
        raise ValueError('expected a nonempty country mapping')
    if any(not re.fullmatch(r'[A-Z]{2}', code) or not isinstance(name, str) or not name
           for code, name in entries.items()):
        raise ValueError('invalid country code/name')
    if len(set(entries.values())) != len(entries):
        raise ValueError('country labels are ambiguous')
    return entries


def download():
    """Read at most 2 MiB and verify the expected immutable source vintage."""
    with urlopen(Request(URL, headers={'User-Agent': 'TrendAtlas WASDE snapshot extractor'}), timeout=30) as response:
        if response.status != 200 or response.geturl() != URL:
            raise ValueError('unexpected USDA response or redirect')
        if response.headers.get_content_type() != 'text/csv':
            raise ValueError('unexpected USDA response type')
        data = response.read(MAX_BYTES + 1)
    return verify_source(data)


def verify_source(data):
    if len(data) > MAX_BYTES or len(data) != SIZE:
        raise ValueError(f'Unexpected source length: {len(data)}; expected {SIZE}')
    digest = hashlib.sha256(data).hexdigest()
    if digest != SHA256:
        raise ValueError(f'Unexpected source SHA-256: {digest}')
    return data


def read_rows(data):
    with io.StringIO(data.decode('utf-8-sig'), newline='') as stream:
        reader = csv.DictReader(stream, strict=True)
        if tuple(reader.fieldnames or ()) != COLUMNS:
            raise ValueError(f'Unexpected CSV headers: {reader.fieldnames}')
        rows = list(reader)
    if any(None in row or any(v is None for v in row.values()) for row in rows):
        raise ValueError('Malformed CSV row (missing or excess columns)')
    return rows


def parse_value(raw):
    # USDA values preserve two-decimal source precision, including '.00' and '.64'.
    if not re.fullmatch(r'(?:\d+)?\.\d{2}', raw):
        raise ValueError(f'Unexpected WASDE numeric syntax: {raw!r}')
    amount = Decimal(raw)
    if not amount.is_finite() or amount < 0:
        raise ValueError(f'Invalid cereal balance: {raw!r}')
    # Numeric access for charts plus a lossless original source string.
    return float(amount)


def extract_rows(rows, catalog):
    """Pure extraction; duplicates, incomplete groups and invalid metadata fail closed."""
    by_name = {name: code for code, name in catalog.items()}
    groups = {}
    for row in rows:
        title = row['ReportTitle']
        if title not in TABLES or row['Region'] not in by_name:
            continue  # No partial name matches, no regional or world aggregates.
        commodity, domestic_label = TABLES[title]
        attributes = {**STOCKS_AND_FLOWS, domestic_label: 'domesticUse'}
        if row['Attribute'] not in attributes:
            continue  # Domestic Feed is a subset, not a stand-in for domestic total.
        expected = {
            'WasdeNumber': REPORT_NUMBER, 'ReportDate': REPORT_DATE,
            'ReleaseDate': RELEASE_DATE, 'ReleaseTime': RELEASE_TIME,
            'ForecastYear': '2026', 'ForecastMonth': '12',
            'Commodity': commodity, 'AnnualQuarterFlag': 'Annual',
            'ReliabilityProjection': '', 'Unit': UNIT,
        }
        for field, want in expected.items():
            if row[field] != want:
                raise ValueError(f'Unexpected {field}: {row[field]!r} for {title}/{row["Region"]}')
        period = row['MarketYear']
        flag = row['ProjEstFlag']
        if period not in PERIODS or flag != PERIODS[period]:
            raise ValueError(f'Unexpected marketing year/projection flag: {period!r}/{flag!r}')
        code = by_name[row['Region']]
        key = (code, commodity, period)
        record = groups.setdefault(key, {
            'countryCode': code, 'countryName': catalog[code], 'sourceRegion': row['Region'],
            'commodity': commodity, 'reportTitle': title, 'unit': row['Unit'],
            'marketYear': period, 'projEstFlag': flag, 'periodStatus': STATUS[flag],
            'annualQuarterFlag': row['AnnualQuarterFlag'], 'reportDate': row['ReportDate'],
            'releaseDate': row['ReleaseDate'], 'wasdeNumber': row['WasdeNumber'], 'metrics': {},
        })
        metric = attributes[row['Attribute']]
        if metric in record['metrics']:
            raise ValueError(f'Duplicate metric {key}/{metric}: {record["metrics"][metric]["sourceValue"]!r} vs {row["Value"]!r}')
        record['metrics'][metric] = {
            'sourceAttribute': row['Attribute'], 'sourceValue': row['Value'],
            'value': parse_value(row['Value']),
        }
    records = []
    for key, record in sorted(groups.items()):
        if set(record['metrics']) != set(METRICS):
            missing = sorted(set(METRICS) - set(record['metrics']))
            raise ValueError(f'Incomplete balance {key}: missing {missing}')
        record['metrics'] = {metric: record['metrics'][metric] for metric in METRICS}
        records.append(record)
    return records


def validate_vintage(records):
    keys = {(r['countryCode'], r['commodity'], r['marketYear']) for r in records}
    expected = {(code, commodity, period) for commodity, codes in EXPECTED_COUNTRIES.items()
                for code in codes for period in PERIODS}
    if keys != expected or len(records) != len(expected):
        raise ValueError(f'Unexpected vintage coverage: missing={sorted(expected-keys)}, unexpected={sorted(keys-expected)}')
    if sum(len(r['metrics']) for r in records) != 468:
        raise ValueError('Unexpected selected metric count')


def build_snapshot(data, catalog):
    verify_source(data)
    rows = read_rows(data)
    if len(rows) != 5054:
        raise ValueError(f'Unexpected USDA source row count: {len(rows)}')
    records = extract_rows(rows, catalog)
    validate_vintage(records)
    countries_by_commodity = defaultdict(set)
    for record in records:
        countries_by_commodity[record['commodity']].add(record['countryCode'])
    countries = {r['countryCode'] for r in records}
    coverage = {
        'catalogVersion': 'TrendAtlas Observatory v0.8.0',
        'catalogCountries': len(catalog), 'countriesCovered': len(countries),
        'commodityCountryPairs': sum(map(len, countries_by_commodity.values())),
        'balanceRecords': len(records), 'metricRows': sum(len(r['metrics']) for r in records),
        'groupsPerPeriod': dict(sorted(Counter(r['marketYear'] for r in records).items())),
        'byCommodity': {commodity: {
            'countriesPresent': sorted(codes), 'countriesNotIndividuallyReported': sorted(set(catalog)-codes),
        } for commodity, codes in sorted(countries_by_commodity.items())},
    }
    return {'schemaVersion': 1, 'source': SOURCE, 'coverage': coverage, 'records': records}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', type=Path, help='Local exact USDA CSV; omitted to download bounded official vintage')
    parser.add_argument('--catalog', type=Path, default=Path(__file__).with_name('country-catalog-v08.json'))
    parser.add_argument('--output', type=Path, default=Path(__file__).with_name('wasde-2026-12.json'))
    args = parser.parse_args()
    if args.input:
        with args.input.open('rb') as f:
            data = verify_source(f.read(MAX_BYTES+1))
    else:
        data = download()
    snapshot = build_snapshot(data, load_catalog(args.catalog))
    args.output.write_text(json.dumps(snapshot, indent=2, ensure_ascii=False, allow_nan=False)+'\n', encoding='utf-8')
    print(f'Wrote {len(snapshot["records"])} balances / {snapshot["coverage"]["metricRows"]} metrics to {args.output}')


if __name__ == '__main__':
    main()
