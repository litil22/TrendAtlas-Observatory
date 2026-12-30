import unittest,json,pathlib,hashlib
from extract import make_cells,AREAS,ITEMS,ELEMENTS
P=pathlib.Path(__file__).resolve().parents[2]/'data/fbs-2026-12.json'
class PublicTest(unittest.TestCase):
 def test_pinned(self):
  self.assertEqual(hashlib.sha256(P.read_bytes()).hexdigest(),'ce61e9bddaa3ddfadc4af15eeab8a9c005bdda5b6e99fe243dc16908490384c7')
 def test_synthetic_flag_handling(self):
  base=['2',"'004",'Afghanistan','2511','S2511','Wheat and products','5301','Domestic supply quantity','2024','2024','1000 t','42','E','']
  for flag,value,status,expected in [('E','42','estimated',42),('I','42','withheld_imputed',None),('E','-2','withheld_negative_source_quantity',None),('X','42','withheld_external',None)]:
   row=base.copy();row[11]=value;row[12]=flag
   _,cells=make_cells([row]);target=next(x for x in cells if x['iso2']=='AF' and x['fbsCode']=='S2511' and x['elementCode']=='5301' and x['year']==2024)
   self.assertEqual((target['status'],target['value']),(status,expected))
  with self.assertRaises(ValueError):make_cells([base,base])
 def test_public_rows(self):
  d=json.loads(P.read_bytes());self.assertEqual(len(d['cells']),len(AREAS)*len(ITEMS)*len(ELEMENTS)*3)
  self.assertTrue(all(r['value'] is None for r in d['cells'] if r['sourceFlag'] not in ('A','E')))
if __name__=='__main__':unittest.main()
