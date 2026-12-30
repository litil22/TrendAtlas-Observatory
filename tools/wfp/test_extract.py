import csv
import io
import unittest
from datetime import date
from extract import FIELDS, SourceError, bounded_read, checked_url, extract, verify_metadata


def fixture(*overrides):
    row={'date':'2026-11-15','admin1':'Sample','admin2':'Sample','market':'Market','market_id':'7','latitude':'','longitude':'','category':'cereals and tubers','commodity':'Rice (coarse)','commodity_id':'60','unit':'KG','priceflag':'actual','pricetype':'Retail','currency':'BDT','price':'57','usdprice':'0.46'}
    output=io.StringIO()
    writer=csv.DictWriter(output,fieldnames=FIELDS)
    writer.writeheader()
    for patch in overrides: writer.writerow({**row,**patch})
    return output.getvalue().encode()

class SnapshotTests(unittest.TestCase):
    def test_cap(self):
        self.assertEqual(bounded_read(io.BytesIO(b'abc'),3),b'abc')
        with self.assertRaises(SourceError): bounded_read(io.BytesIO(b'abcd'),3)
    def test_window_and_exact_subtypes(self):
        data=fixture({}, {'date':'2026-07-15'}, {'date':'2026-10-15','commodity':'Wheat flour','commodity_id':'58'}, {'priceflag':'aggregate'}, {'pricetype':'Wholesale'})
        result=extract(data,date(2026,12,31))
        self.assertEqual(result['latestObservation'],'2026-11-15')
        self.assertEqual(result['windowStart'],'2026-08-18')
        self.assertEqual([r['commodity'] for r in result['rows']],['Wheat flour','Rice (coarse)'])
        self.assertEqual(result['rows'][0]['productFamily'],'wheat')
    def test_duplicate_handling(self):
        result=extract(fixture({},{}),date(2026,12,31))
        self.assertEqual(result['identicalDuplicates'],1)
        self.assertEqual(len(result['rows']),1)
        with self.assertRaises(SourceError): extract(fixture({}, {'price':'58'}),date(2026,12,31))
    def test_missing_and_invalid(self):
        result=extract(fixture({}, {'price':''}, {'currency':''}, {'market_id':''}, {'date':'invalid'}, {'date':'2030-01-01'}),date(2026,12,31))
        self.assertEqual(result['invalidSelectedRows'],5)
        self.assertEqual(len(result['rows']),1)
        with self.assertRaises(SourceError): extract(fixture({'price':''}),date(2026,12,31))
    def test_bad_shape(self):
        with self.assertRaises(SourceError): extract(b'country,price\nBD,57\n',date(2026,12,31))
    def test_redirect_allowlist(self):
        root='https://s3.us-east-1.amazonaws.com/hdx-production-filestore/resources/'
        self.assertEqual(checked_url(root+'abc/sample.csv','abc'),root+'abc/sample.csv')
        with self.assertRaises(SourceError): checked_url(root+'wrong/sample.csv','abc')
        with self.assertRaises(SourceError): checked_url('https://example.invalid/sample.csv','abc')
        with self.assertRaises(SourceError): checked_url(root+'abc/sample.csv')
    def test_source_metadata(self):
        resource={'id':'abc','format':'CSV','size':30,'url':'https://data.humdata.org/dataset/test/resource/abc/download/test.csv'}
        result={'success':True,'result':{'name':'test','license_title':'Creative Commons Attribution for Intergovernmental Organisations (CC BY-IGO)','license_url':'http://creativecommons.org/licenses/by/3.0/igo/legalcode','resources':[resource]}}
        self.assertEqual(verify_metadata(result,'test','abc'),resource)
        with self.assertRaises(SourceError): verify_metadata(result,'test','missing')
        result['result']['license_url']='https://example.invalid/copyright'
        with self.assertRaises(SourceError): verify_metadata(result,'test','abc')

if __name__=='__main__': unittest.main()
