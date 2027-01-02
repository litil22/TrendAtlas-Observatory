"""Normalize the bounded Eurostat Comext monthly import snapshot.
Source-derived data remains under Eurostat's data reuse terms, not the MIT code license.
"""
from decimal import Decimal
import datetime as dt
import hashlib
import json
import pathlib
import urllib.request

URL = "https://ec.europa.eu/eurostat/api/comext/dissemination/statistics/1.0/data/DS-045409?lang=en&freq=M&partner=WORLD&flow=1&indicators=QUANTITY_IN_100KG&sinceTimePeriod=2026-08&untilTimePeriod=2026-11&reporter=AT&reporter=BE&reporter=BG&reporter=HR&reporter=CY&reporter=CZ&reporter=DK&reporter=EE&reporter=FI&reporter=FR&reporter=DE&reporter=GR&reporter=HU&reporter=IE&reporter=IT&reporter=LV&reporter=LT&reporter=LU&reporter=MT&reporter=NL&reporter=PL&reporter=PT&reporter=RO&reporter=SK&reporter=SI&reporter=ES&reporter=SE&product=1001&product=1005&product=1006"
AXES = {"freq":["M"],"reporter":["AT","BE","BG","CY","CZ","DE","DK","EE","ES","FI","FR","GR","HR","HU","IE","IT","LT","LU","LV","MT","NL","PL","PT","RO","SE","SI","SK"],"partner":["WORLD"],"product":["1001","1005","1006"],"flow":["1"],"indicators":["QUANTITY_IN_100KG"],"time":["2026-08","2026-09","2026-10","2026-11"]}

def normalize(raw, retrieved):
    doc=json.loads(raw, parse_float=Decimal)
    if doc.get("id") != list(AXES) or doc.get("size") != [len(v) for v in AXES.values()]:
        raise ValueError("Unexpected cube axes or shape")
    dims=doc["dimension"]
    for k,expected in AXES.items():
        idx=dims[k]["category"]["index"]
        if idx != {x:i for i,x in enumerate(expected)}:
            raise ValueError(f"Unexpected category ordering: {k}")
    if dims["flow"]["category"]["label"]["1"] != "IMPORT":
        raise ValueError("Source flow is not import")
    labels=lambda k:dims[k]["category"]["label"]
    values, flags=doc.get("value"),doc.get("status",{})
    if not isinstance(values,dict) or not isinstance(flags,dict) or any(not k.isdecimal() or int(k)>=len(AXES["reporter"])*len(AXES["product"])*len(AXES["time"]) or str(int(k))!=k for k in set(values)|set(flags)):
        raise ValueError("Expected bounded sparse values and flags")
    rows=[]
    for ri,country in enumerate(AXES["reporter"]):
        for pi,product in enumerate(AXES["product"]):
            for ti,period in enumerate(AXES["time"]):
                key=str(ri*12+pi*4+ti)
                raw_value=values.get(key)
                flag=flags.get(key)
                if flag is not None and not isinstance(flag,str):
                    raise ValueError("Invalid source status")
                status="not_reported" if raw_value is None else "source_published"
                q100kg=tonnes=None
                if flag:
                    status="flagged_withheld"
                elif raw_value is not None:
                    if type(raw_value) not in (int,Decimal) or not Decimal(raw_value).is_finite() or Decimal(raw_value)<0:
                        raise ValueError("Invalid source quantity")
                    q100kg=format(Decimal(raw_value),"f")
                    tonnes=format(Decimal(raw_value)/10,"f")
                rows.append({"country":country,"product":product,"period":period,"sourceQuantity100kg":q100kg,"tonnes":tonnes,"sourceFlag":flag,"status":status})
    return {"schemaVersion":1,"mode":"historical_snapshot","source":{"publisher":"Eurostat","dataset":"DS-045409","catalogUrl":"https://ec.europa.eu/eurostat/databrowser/view/ds-045409/default/table?lang=en","queryUrl":URL,"termsUrl":"https://ec.europa.eu/eurostat/help/copyright-notice","methodologyUrl":"https://ec.europa.eu/eurostat/cache/metadata/en/ext_go_detail_sims.htm","retrievedAt":retrieved,"updatedAt":doc["updated"],"rawSHA256":hashlib.sha256(raw).hexdigest(),"attribution":"Eurostat, DS-045409. Selected subset and unit conversion by TrendAtlas; Eurostat is not responsible for the modifications.","scope":"All 27 EU member-state national reporters, monthly imports from WORLD (intra-EU and extra-EU); HS4 products, source-published net mass in 100 kg units. Source totals may include statistical estimation and revisions. Austrian reporter data is HS4 only, not restricted CN8 detail. Greece uses GR in this source and the ISO map. No demand, inventory, shortage, or live customs measurement. Do not sum countries as a regional total.","transformation":"Metric tonnes = source quantity in 100 kg divided by 10; no aggregation, interpolation or other unit conversions. Flagged values withheld; missing values are not zeros."},"countries":labels("reporter"),"products":labels("product"),"periods":AXES["time"],"coverage":{"total":len(rows),"sourcePublished":sum(r["status"]=="source_published" for r in rows),"missing":sum(r["status"]=="not_reported" for r in rows),"flaggedWithheld":sum(r["status"]=="flagged_withheld" for r in rows)},"rows":rows}

if __name__=="__main__":
    with urllib.request.urlopen(URL,timeout=20) as response:
        if response.status!=200: raise ValueError("Unexpected HTTP status")
        raw=response.read(100001)
    if len(raw)>100000: raise ValueError("Response exceeds fixed snapshot limit")
    result=normalize(raw,dt.datetime.now(dt.timezone.utc).isoformat())
    out=pathlib.Path(__file__).resolve().parents[2]/"data"/"eurostat-monthly-imports-2026-12.json"
    out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
    print(result["source"]["rawSHA256"],result["coverage"])
