import json,unittest,tempfile
from pathlib import Path
from datetime import datetime,timezone
from extract_verified import ROOT,SourceError,build,crosscheck,extract,read_blob,CATALOG_URL,BULK_URL
class VerificationTests(unittest.TestCase):
    def setUp(self):
        _,self.catalog,_=read_blob(ROOT/'country-catalog-raw.json',CATALOG_URL,2*1024*1024)
        self.meta,self.rows,_=read_blob(ROOT/'wdi-all-latest-raw.json',BULK_URL,2*1024*1024)
    def test_actual_source_bytes_and_counts(self):
        data=build(ROOT,datetime(2026,12,30,tzinfo=timezone.utc));self.assertEqual(data['catalogReceipts'][0]['sha256'],'c9acf3932785191a649cbc04c3056af4cf64a236e5c3b49d49be25ddb0440bce');self.assertEqual(data['indicatorReceipts'][0]['sha256'],'9d6a7cc8599584776655d032c0180c15642cd8fc2b89df18da56430e1b331ea2');self.assertEqual(data['areaCount'],217);self.assertEqual(data['excludedAggregates'],79);self.assertEqual(data['excludedNonAreaRows'],119);self.assertEqual(data['aggregateRowsWithBlankCode3'],12);self.assertEqual(len(data['independentPairVerification']),4)
    def test_missing_and_coverage(self):
        data=build(ROOT,datetime(2026,12,30,tzinfo=timezone.utc));self.assertEqual(data['coverage']['TM.VAL.MRCH.CD.WT']['reported'],207);self.assertEqual(data['coverage']['SN.ITK.DEFC.ZS']['reported'],168);self.assertEqual(data['coverage']['SN.ITK.MSFI.ZS']['reported'],157);self.assertEqual(data['areas']['AF']['observations']['TM.VAL.MRCH.CD.WT']['value'],3381000000);self.assertIsNone(data['areas']['CN']['observations']['SN.ITK.MSFI.ZS']['value']);self.assertEqual(data['areas']['CN']['observations']['SN.ITK.MSFI.ZS']['status'],'not_in_source');self.assertIn('not an official ISO',data['areas']['XK']['codeNote']);self.assertIn('combined',data['areas']['JG']['codeNote'])
    def test_disputed_pair_fails_closed(self):
        _,index,*_=extract(self.catalog,self.rows,2026);index[('AFG','TM.VAL.MRCH.CD.WT')]={**index[('AFG','TM.VAL.MRCH.CD.WT')],'value':0}
        with self.assertRaises(SourceError):crosscheck(index,self.meta['lastupdated'],ROOT)
        with self.assertRaises(SourceError):crosscheck(index,'2026-12-15',ROOT)
    def test_duplicate_or_unknown_fails(self):
        actual=next(r for r in self.rows if r['countryiso3code']=='AFG')
        with self.assertRaises(SourceError):extract(self.catalog,self.rows+[actual],2026)
        with self.assertRaises(SourceError):extract(self.catalog,self.rows+[{**actual,'country':{'id':'ZZ'},'countryiso3code':'ZZZ'}],2026)
    def test_pagination_and_byte_cap(self):
        with self.assertRaises(SourceError):read_blob(ROOT/'wdi-all-latest-raw.json',BULK_URL,16)
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/'test.json';path.write_text(json.dumps([{'page':1,'pages':2,'total':3},[{}]]))
            with self.assertRaises(SourceError):read_blob(path,'fixture',1000)

if __name__=='__main__':unittest.main()
