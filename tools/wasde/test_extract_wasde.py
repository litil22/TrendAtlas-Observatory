"""Offline tests for selection, data quality failure behavior, and vintage facts."""
import csv
import io
import json
import unittest
from pathlib import Path

from extract_wasde import (
    COLUMNS, METRICS, REPORT_NUMBER, RELEASE_DATE, RELEASE_TIME, REPORT_DATE,
    TABLES, UNIT, extract_rows, parse_value, read_rows, verify_source, load_catalog,
    validate_vintage,
)

HERE = Path(__file__).parent
CATALOG = load_catalog(HERE / 'country-catalog-v08.json')
WHEAT = 'World Wheat Supply and Use'
CORN = 'World Corn Supply and Use'
RICE = 'World Rice Supply and Use  (Milled Basis)'


def fixture(title=WHEAT, region='India', year='2026/27', flag='Proj.'):
    """Synthetic data only, not a USDA release."""
    commodity, domestic = TABLES[title]
    base = dict(zip(COLUMNS, [REPORT_NUMBER, REPORT_DATE, title, '', '', commodity, region,
                               year, flag, 'Annual', '', UNIT, RELEASE_DATE, RELEASE_TIME, '2026', '12']))
    attrs = [('Beginning Stocks', '1.00'), ('Production', '2.00'), ('Imports', '.00'),
             (domestic, '3.00'), ('Exports', '.10'), ('Ending Stocks', '.20')]
    return [{**base, 'Attribute': attr, 'Value': value} for attr, value in attrs]


class ExtractorTests(unittest.TestCase):
    def test_preserves_source_labels_and_zero(self):
        record, = extract_rows(fixture(), CATALOG)
        self.assertEqual(record['countryCode'], 'IN')
        self.assertEqual(record['countryName'], 'India')
        self.assertEqual(record['sourceRegion'], 'India')
        self.assertEqual(record['commodity'], 'Wheat')
        self.assertEqual(tuple(record['metrics']), METRICS)
        self.assertEqual(record['metrics']['imports'], {'sourceAttribute':'Imports','sourceValue':'.00','value':0.0})
        self.assertEqual(record['periodStatus'], 'projection')
        self.assertEqual(record['unit'], UNIT)
        self.assertEqual(record['releaseDate'], RELEASE_DATE)

    def test_rice_milled_basis_and_exact_domestic_label(self):
        record, = extract_rows(fixture(RICE), CATALOG)
        self.assertEqual(record['reportTitle'], RICE)
        self.assertEqual(record['metrics']['domesticUse']['sourceAttribute'], 'Total  Domestic')
        self.assertEqual(record['commodity'], 'Rice')

    def test_excludes_regional_aggregates_and_wrong_table(self):
        unrelated = [{**r, 'ReportTitle': 'World Coarse Grain Supply and Use'} for r in fixture()]
        aggregates = fixture(region='Southeast Asia') + fixture(region='European Union') + fixture(region='World')
        self.assertEqual(extract_rows(unrelated + aggregates, CATALOG), [])
        self.assertEqual(extract_rows(aggregates + fixture(), CATALOG)[0]['sourceRegion'], 'India')

    def test_feed_is_not_domestic_total(self):
        rows = fixture()
        rows.append({**rows[0], 'Attribute': 'Domestic Feed', 'Value': '999.00'})
        record, = extract_rows(rows, CATALOG)
        self.assertEqual(record['metrics']['domesticUse']['value'], 3.0)

    def test_rejects_identical_duplicate_and_conflicting_duplicate(self):
        for changed in ('1.00', '10.00'):
            with self.subTest(changed=changed), self.assertRaisesRegex(ValueError, 'Duplicate metric'):
                rows = fixture()
                extract_rows(rows + [{**rows[0], 'Value': changed}], CATALOG)

    def test_rejects_missing_metrics_and_invalid_domestic_label(self):
        with self.assertRaisesRegex(ValueError, 'Incomplete balance'):
            extract_rows(fixture()[:-1], CATALOG)
        rice = [{**r, 'Attribute':'Domestic Total'} if r['Attribute']=='Total  Domestic' else r for r in fixture(RICE)]
        with self.assertRaisesRegex(ValueError, 'domesticUse'):
            extract_rows(rice, CATALOG)

    def test_rejects_bad_metadata(self):
        for field, value in [('WasdeNumber','677'), ('ReleaseDate','2026-11-10'), ('Unit','Million Bushels'),
                             ('Commodity','Coarse Grain'), ('AnnualQuarterFlag','I'), ('ReliabilityProjection','average')]:
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, field):
                rows=fixture()
                extract_rows([{**rows[0], field:value}, *rows[1:]], CATALOG)

    def test_historical_flag_is_not_projection_or_final_claim(self):
        records = extract_rows(fixture(year='2024/25',flag='') + fixture(year='2025/26',flag='Est.') + fixture(), CATALOG)
        self.assertEqual([(r['marketYear'],r['projEstFlag'],r['periodStatus']) for r in records],
                         [('2024/25','','unflagged'),('2025/26','Est.','estimate'),('2026/27','Proj.','projection')])
        with self.assertRaisesRegex(ValueError, 'projection flag'):
            extract_rows(fixture(year='2025/26',flag='Proj.'), CATALOG)

    def test_numeric_syntax_rejects_untrusted_values(self):
        for raw in ('nan', 'Infinity', '1,000.00', '1.0', '-1.00', '', ' 1.00'):
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                parse_value(raw)
        self.assertEqual(parse_value('.64'), 0.64)

    def test_csv_header_and_row_width(self):
        with self.assertRaisesRegex(ValueError, 'headers'):
            read_rows(b'wrong,header\n1,2\n')
        text=io.StringIO(newline=''); writer=csv.DictWriter(text, fieldnames=COLUMNS)
        writer.writeheader(); writer.writerows(fixture())
        self.assertEqual(read_rows(text.getvalue().encode()), fixture())
        with self.assertRaisesRegex(ValueError, 'Malformed CSV row'):
            read_rows((','.join(COLUMNS)+'\nmissing\n').encode())

    def test_pinned_length_and_hash(self):
        with self.assertRaisesRegex(ValueError, 'length'):
            verify_source(b'bad')
        with self.assertRaisesRegex(ValueError, 'SHA-256'):
            verify_source(b'\0'*1_004_373)

    def test_pinned_coverage_rejects_incomplete_vintage(self):
        with self.assertRaisesRegex(ValueError, 'coverage'):
            validate_vintage(extract_rows(fixture(), CATALOG))


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self.snapshot = json.loads((HERE.parents[1] / 'data' / 'wasde-2026-12.json').read_text())

    def test_frozen_coverage_and_countries(self):
        coverage = self.snapshot['coverage']
        self.assertEqual((coverage['catalogCountries'],coverage['countriesCovered'],coverage['commodityCountryPairs'],coverage['balanceRecords'],coverage['metricRows']), (31,15,26,78,468))
        validate_vintage(self.snapshot['records'])
        self.assertTrue(all(r['countryCode'] in CATALOG for r in self.snapshot['records']))
        self.assertTrue(all(r['unit']==UNIT for r in self.snapshot['records']))
        for item in coverage['byCommodity'].values():
            self.assertFalse(set(item['countriesPresent']) & set(item['countriesNotIndividuallyReported']))
            self.assertEqual(set(item['countriesPresent']) | set(item['countriesNotIndividuallyReported']), set(CATALOG))

    def test_usda_pdf_december_2026_projection_rows(self):
        # Independent published PDF checks, pages 19 (wheat), 23 (corn), 25 (rice).
        expected = {'Wheat':(25.04,41.74,4.08,30.10,20.41,20.35),
                    'Corn':(53.22,403.71,0.64,329.71,80.65,47.21),
                    'Rice':(1.86,5.01,1.58,4.70,2.48,1.27)}
        rows={r['commodity']:r for r in self.snapshot['records'] if r['countryCode']=='US' and r['marketYear']=='2026/27'}
        self.assertEqual(set(rows),set(expected))
        for commodity, values in expected.items():
            with self.subTest(commodity=commodity):
                self.assertEqual(tuple(rows[commodity]['metrics'][metric]['value'] for metric in METRICS), values)

    def test_no_duplicate_source_values(self):
        keys=set()
        for record in self.snapshot['records']:
            for name, metric in record['metrics'].items():
                key=(record['countryCode'],record['commodity'],record['marketYear'],name)
                self.assertNotIn(key,keys)
                keys.add(key)
                self.assertEqual(parse_value(metric['sourceValue']),metric['value'])
        self.assertEqual(len(keys),468)


if __name__ == '__main__':
    unittest.main()
