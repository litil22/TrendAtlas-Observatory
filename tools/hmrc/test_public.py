import json,unittest
from pathlib import Path
from extract import extract
class Snapshot(unittest.TestCase):
 def test_exact_output(self):
  d=extract();target=json.loads((Path(__file__).resolve().parents[2]/'data/hmrc-grain-imports-2026-12.json').read_text());self.assertEqual(d,target)
 def test_counts_and_flags(self):
  d=extract();self.assertEqual(d['coverage'],{'sourceRows':1269,'partnerCount':63,'partnerRows':233,'flowRows':18,'zeroNetMassRows':4})
  self.assertEqual(sum(r['sourceRows'] for r in d['partnersData']),1269)
  self.assertEqual(sum(r['zeroNetMassRows'] for r in d['partnersData']),4)
 def test_exact_source_groups(self):
  d=extract();r=next(r for r in d['flowsData'] if r['product']=='1005' and r['period']=='2026-10' and r['flow']==3)
  self.assertEqual((r['reportedNetMassKg'],r['reportedValueGBP']),('183518018','39680882'))
if __name__=='__main__':unittest.main()
