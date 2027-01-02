import unittest
import json
from extract import normalize, AXES

def sample(values=None, flags=None):
    dims={k:{"category":{"index":{x:i for i,x in enumerate(v)},"label":{x:x for x in v}}} for k,v in AXES.items()}
    dims["flow"]["category"]["label"]["1"]="IMPORT"
    return {"id":list(AXES),"size":[len(v) for v in AXES.values()],"dimension":dims,"updated":"2026-12-16T11:00:00+0100","value":values if values is not None else {},"status":flags if flags is not None else {}}
def run(doc):
    return normalize(json.dumps(doc).encode(),"2026-12-31T00:00:00Z")
class ImportSnapshotTest(unittest.TestCase):
    def test_empty(self):
        r=run(sample());self.assertEqual(r["coverage"]["missing"],324)
    def test_zero(self):
        r=run(sample({"0":0}));self.assertEqual(r["rows"][0]["tonnes"],"0")
    def test_decimal_conversion(self):
        r=run(sample({"0":3593346.08}));self.assertEqual(r["rows"][0]["tonnes"],"359334.608")
    def test_flags_withheld(self):
        r=run(sample({"0":5},{"0":"e"}));self.assertIsNone(r["rows"][0]["tonnes"]);self.assertEqual(r["rows"][0]["status"],"flagged_withheld")
    def test_last(self):
        r=run(sample({"323":25}));self.assertEqual((r["rows"][-1]["country"],r["rows"][-1]["product"],r["rows"][-1]["period"],r["rows"][-1]["tonnes"]),("SK","1006","2026-11","2.5"))
    def test_negative_rejected(self):
        with self.assertRaises(ValueError):run(sample({"0":-4}))
    def test_bad_axis(self):
        s=sample();s["id"].reverse()
        with self.assertRaises(ValueError):run(s)
    def test_bad_index(self):
        with self.assertRaises(ValueError):run(sample({"324":1}))
    def test_greece_reporter_cell(self):
        r=run(sample({"134":1496822.34}));self.assertEqual((r["rows"][134]["country"],r["rows"][134]["period"],r["rows"][134]["tonnes"]),("GR","2026-10","149682.234"))
    def test_bad_status(self):
        with self.assertRaises(ValueError):run(sample({"0":1},{"0":7}))
if __name__=="__main__":unittest.main()
