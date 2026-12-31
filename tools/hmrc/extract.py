"""Frozen official HMRC publication. Fail closed on missing/flagged/inconsistent rows."""
import hashlib,json,decimal,collections
from pathlib import Path
HERE=Path(__file__).resolve().parent
PERIODS=[202608,202609,202610]
PRODUCTS={'1001':'Wheat and meslin','1005':'Maize or corn','1006':'Rice'}
FLOWS={1:'EU imports',3:'Non-EU imports'}
def load(name,receipts):
 raw=(HERE/(name+'.json')).read_bytes()
 assert len(raw)==receipts[name]['bytes'] and hashlib.sha256(raw).hexdigest()==receipts[name]['sha256']
 d=json.loads(raw,parse_float=decimal.Decimal)
 assert isinstance(d['value'],list) and not d.get('@odata.nextLink')
 return d
def exact(v):
 assert type(v) in (int,decimal.Decimal) and v>=0 and int(v)==v
 return int(v)
def extract():
 receipts=json.loads((HERE/'receipts.json').read_text())
 flows={x['FlowTypeId']:x['FlowTypeDescription'].strip() for x in load('flows',receipts)['value']}
 assert flows[1]=='EU Imports' and flows[3]=='Non-EU Imports'
 countries={}
 for x in load('country',receipts)['value']:
  i=x['CountryId'];n=x['CountryName'];assert type(i)==int and i not in countries and n
  countries[i]=n
 d=load('detail',receipts);assert d['@odata.count']==len(d['value'])==1269
 seen=set();groups=collections.defaultdict(lambda:[0,0,0,0]);partners=collections.defaultdict(lambda:[0,0,0,0])
 for row in d['value']:
  m,f,p,s=(row['MonthId'],row['FlowTypeId'],row['Commodity']['Hs4Code'],row['SuppressionIndex'])
  assert m in PERIODS and f in FLOWS and p in PRODUCTS and s==0
  c=row['CountryId'];assert c in countries and c>0
  cn=row['Commodity']['Cn8Code'];assert len(cn)==8 and cn.startswith(p) and int(cn)==row['CommodityId']
  key=tuple(row[k] for k in ['MonthId','FlowTypeId','SuppressionIndex','CommodityId','CommoditySitcId','CountryId','PortId'])
  assert key not in seen;seen.add(key)
  kg=exact(row['NetMass']);gbp=exact(row['Value'])
  assert gbp>0
  for v in (groups[m,f,p],partners[m,f,p,c]):
   v[0]+=kg;v[1]+=gbp;v[2]+=1;v[3]+=int(kg==0)
 a=load('grain-ots',receipts)
 expected={(m,f,p) for m in PERIODS for f in FLOWS for p in PRODUCTS};assert len(a['value'])==18 and set(groups)==expected
 checked=set()
 for x in a['value']:
  k=x['MonthId'],x['FlowTypeId'],x['Commodity']['Hs4Code'];assert x['SuppressionIndex']==0 and k not in checked and k in expected
  assert groups[k][:3]==[exact(x['TotalNetMass']),exact(x['TotalValue']),exact(x['Records'])];checked.add(k)
 assert checked==expected
 def formatrow(key,v):
  m,f,p=key[:3];kg,gbp,count,zero=v
  r={'period':str(m)[:4]+'-'+str(m)[4:],'flow':f,'product':p,'reportedNetMassKg':str(kg),'reportedValueGBP':str(gbp),'sourceRows':count,'zeroNetMassRows':zero}
  if len(key)==4:r.update(partnerId=key[3],partner=countries[key[3]])
  return r
 names={c:countries[c] for _,_,_,c in partners};assert len(names)==63
 return {'schemaVersion':1,'mode':'historical_snapshot','reporter':'GB','source':{'provider':'HM Revenue & Customs (HMRC), UK Trade Info','dataset':'Overseas Trade Statistics, October 2026 publication vintage','url':'https://www.uktradeinfo.com/trade-data/overseas/2026/uk-overseas-trade-in-goods-statistics-october-2026/','apiDocs':'https://www.uktradeinfo.com/api-documentation','terms':'https://www.uktradeinfo.com/terms-and-conditions','license':'Open Government Licence v3.0, Crown copyright','licenseUrl':'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/','retrievedAt':'2026-12-31T13:24:36Z','retrievalDateNote':'UTC capture session; monthly publication revised over time','receipts':receipts,'scope':'Sums of published OTS records matching HS4 and import flows 1/3. Source query returns no nonzero suppression indices; undisclosed grain and suppressed data not assigned to identifiable codes may be absent. Net mass is reported kg and GBP reported statistical value. Zero mass with positive value means weight potentially incomplete.'},'periods':['2026-08','2026-09','2026-10'],'products':PRODUCTS,'flows':{str(k):v for k,v in FLOWS.items()},'coverage':{'sourceRows':len(seen),'partnerCount':len(names),'partnerRows':len(partners),'flowRows':len(groups),'zeroNetMassRows':sum(v[3] for v in groups.values())},'flowsData':[formatrow(k,v) for k,v in sorted(groups.items())],'partnersData':[formatrow(k,v) for k,v in sorted(partners.items())]}
if __name__=='__main__':
 out=extract();(HERE.parents[1]/'data/hmrc-grain-imports-2026-12.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
 print(out['coverage'])
