"""Small synthetic fixtures for the offline production extractor."""
import csv
import importlib.util
import io
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import zipfile

spec = importlib.util.spec_from_file_location('extract_production', Path(__file__).with_name('extract-production.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
COLUMNS = ['Area Code','Area Code (M49)','Area','Item Code','Item Code (CPC)','Item','Element Code','Element','Year Code','Year','Unit','Value','Flag','Note']

def fixture(year=2024, flag='A', value='123.5', **kwargs):
    row = dict(zip(COLUMNS, ['100',"'356",'India','56',"'0112",'Maize (corn)','5510','Production',str(year),str(year),'t',value,flag,'']))
    row.update(kwargs)
    return row

class ExtractTests(unittest.TestCase):
    def extract(self, rows):
        with TemporaryDirectory() as temp:
            path = Path(temp) / 'fixture.zip'
            out = io.StringIO()
            writer = csv.DictWriter(out, fieldnames=COLUMNS)
            writer.writeheader()
            writer.writerows(rows)
            with zipfile.ZipFile(path,'w') as z:
                z.writestr(module.MEMBER,out.getvalue())
            return module.extract(path,'2025-12-31','2026-12-30',2024)
    def test_quantities_only_official_flags_and_absence(self):
        d = self.extract([fixture(2023,'A','0'),fixture(2024,'X','999'),fixture(2022,'E','888'),fixture(2021,'M','')])
        self.assertEqual(d['series']['IN']['maize'],[
            {'year':2020,'value':None,'flag':None,'status':'not_in_source'},
            {'year':2021,'value':None,'flag':'M','status':'source_missing'},
            {'year':2022,'value':None,'flag':'E','status':'withheld_non_official'},
            {'year':2023,'value':0,'flag':'A','status':'reported'},
            {'year':2024,'value':None,'flag':'X','status':'withheld_non_official'}])
    def test_conflicts_or_unknown_flags_fail(self):
        for rows in ([fixture(),fixture()], [fixture(flag='?')], [fixture(value='NaN')], [fixture(value='-1')], [fixture(**{'Unit':'kg'})], [fixture(**{'Area Code (M49)':"'999"})], [fixture(Note='review me')]):
            with self.subTest(rows=rows),self.assertRaises(ValueError):
                self.extract(rows)

if __name__ == '__main__':
    unittest.main()
