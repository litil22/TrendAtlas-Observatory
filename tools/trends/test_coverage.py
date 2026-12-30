import unittest,json
from pathlib import Path
class CoverageTest(unittest.TestCase):
 def setUp(self):self.data=json.loads(Path('consumer-coverage.json').read_text());self.rows=self.data['countries'];self.by={x['geo']:x for x in self.rows}
 def test_selector_and_iso_codes(self):
  self.assertEqual(len(self.rows),125)
  self.assertEqual(len(self.by),125)
  self.assertTrue(all(len(x['iso3'])==3 and x['selectorListed'] and len(x['geo'])==2 for x in self.rows))
  self.assertEqual(sum(x['existingConfigured'] for x in self.rows),31)
  self.assertFalse({'CN','AF','SS','-1'} & self.by.keys())
  self.assertTrue({'HK','TW','PS','CD','PR','PK','BD','KR'} <= self.by.keys())
 def test_verified_exact_request_identity(self):
  verified=[x for x in self.rows if x['feedVerification']=='sample-verified']
  self.assertEqual({x['geo'] for x in verified},set('KR PK EG SA TR BD'.split()))
  for x in verified:
   s=x['sample'];target='https://trends.google.com/trending/rss?geo='+x['geo']
   self.assertEqual(s['url'],target);self.assertEqual(s['channelLink'],target);self.assertEqual(s['finalUrl'],target)
   self.assertEqual(s['httpStatus'],200);self.assertEqual(s['items'],10);self.assertEqual(s['itemsWithPublicationDate'],10);self.assertEqual(s['itemsWithTrafficBucket'],10)
   self.assertIsNone(s['channelLastBuildDate'])
 def test_no_promotion_or_quantity_inference(self):
  self.assertEqual(sum(x['feedVerification']=='not-sampled-in-this-audit' for x in self.rows),119)
  self.assertFalse(any(x['sample'] is not None for x in self.rows if x['feedVerification']=='not-sampled-in-this-audit'))
  self.assertTrue(all(not {'buyers','demand','supply','inventory','current'} & x.keys() for x in self.rows))
if __name__=='__main__':unittest.main(verbosity=2)
