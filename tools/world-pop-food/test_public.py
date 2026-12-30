import unittest,hashlib,json,pathlib,decimal,calendar
ROOT=pathlib.Path(__file__).resolve().parents[2]
D=json.loads((ROOT/'data/world-pop-food.json').read_bytes())
class PublicTest(unittest.TestCase):
 def test_hashes(self):
  self.assertEqual(hashlib.sha256((ROOT/'data/world-pop-food.json').read_bytes()).hexdigest(),'26ee9e0170fd30eed08c62ee2422a5b969961b314ccf6dc31e3b4f2b571eb140')
  self.assertEqual(hashlib.sha256((ROOT/'tools/world-pop-food/source-receipts.json').read_bytes()).hexdigest(),'baa5d7ccf7df6333569f8b3017484e6db26afc87819b1634d9088929a5886db1')
 def test_indexes(self):
  a=D['comparisonRows'][0]
  for r in D['comparisonRows']:
   self.assertAlmostEqual(r['foodEnergyIndex2010'],float(decimal.Decimal(r['foodEnergyMillionKcalSourceExact'])/decimal.Decimal(a['foodEnergyMillionKcalSourceExact'])*100),places=5)
   self.assertAlmostEqual(r['populationIndex2010'],r['populationPersons']/a['populationPersons']*100,places=5)
   self.assertEqual(r['foodSourceFlag'],'E')
  self.assertEqual(D['comparisonRows'][-1]['year'],2024)
 def test_projection_calendar(self):
  for r in D['populationRows']:
   self.assertEqual(r['daysInYear'],366 if calendar.isleap(r['year']) else 365)
   self.assertAlmostEqual(r['averageBirthsPerSecond'],r['birthsPersons']/r['daysInYear']/86400,places=5)
if __name__=='__main__':unittest.main()
