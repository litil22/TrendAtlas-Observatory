from datetime import datetime,timezone
import json
import pathlib
import unittest
from merge_snapshots import merge
from extract import SourceError

ROOT=pathlib.Path(__file__).resolve().parent
class MergeTests(unittest.TestCase):
    def test_real_source_vintages_preserved(self):
        bdnp=json.loads((ROOT.parents[1]/'data/wfp-source-snapshots/bd-np.json').read_text())
        af=json.loads((ROOT.parents[1]/'data/wfp-source-snapshots/af.json').read_text())
        result=merge([bdnp,af],datetime.now(timezone.utc))
        self.assertEqual(set(result['countries']),{'BD','NP','AF'})
        self.assertEqual(len(result['countries']['AF']['rows']),201)
        self.assertEqual(result['countries']['AF']['latestObservation'],'2026-05-15')
        self.assertEqual(result['countries']['BD']['retrievedAt'],bdnp['retrievedAt'])
        self.assertEqual(result['countries']['AF']['retrievedAt'],af['retrievedAt'])
        self.assertEqual(result['retrievedAt'],bdnp['retrievedAt'])
        self.assertEqual(result['countries']['AF']['rows'],af['countries']['AF']['rows'])
    def test_duplicate_and_wrong_license_fail(self):
        af=json.loads((ROOT.parents[1]/'data/wfp-source-snapshots/af.json').read_text())
        with self.assertRaises(SourceError):merge([af,af],datetime.now(timezone.utc))
        with self.assertRaises(SourceError):merge([{**af,'license':'unknown'}],datetime.now(timezone.utc))

if __name__=='__main__':unittest.main()
