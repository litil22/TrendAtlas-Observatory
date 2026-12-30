import productionData from '../../data/production-qcl.json' with {type:'json'};
export const countries = {IN:['India','IND','Asia Pacific'],US:['United States','USA','North America'],GB:['United Kingdom','GBR','Europe'],DE:['Germany','DEU','Europe'],JP:['Japan','JPN','Asia Pacific'],AU:['Australia','AUS','Asia Pacific'],BR:['Brazil','BRA','Latin America'],CA:['Canada','CAN','North America'],SG:['Singapore','SGP','Asia Pacific'],AE:['United Arab Emirates','ARE','Middle East'],ZA:['South Africa','ZAF','Africa'],MX:['Mexico','MEX','Latin America'],FR:['France','FRA','Europe'],ES:['Spain','ESP','Europe'],IT:['Italy','ITA','Europe'],NL:['Netherlands','NLD','Europe'],TW:['Taiwan','TWN','Asia Pacific'],HK:['Hong Kong','HKG','Asia Pacific'],ID:['Indonesia','IDN','Asia Pacific'],MY:['Malaysia','MYS','Asia Pacific'],PH:['Philippines','PHL','Asia Pacific'],TH:['Thailand','THA','Asia Pacific'],VN:['Vietnam','VNM','Asia Pacific'],NZ:['New Zealand','NZL','Asia Pacific'],KE:['Kenya','KEN','Africa'],NG:['Nigeria','NGA','Africa'],AR:['Argentina','ARG','Latin America'],CL:['Chile','CHL','Latin America'],BE:['Belgium','BEL','Europe'],IE:['Ireland','IRL','Europe'],RO:['Romania','ROU','Europe']};
export const categories = {apparel:['shirt','shirts','jacket','jackets','fashion','dress','dresses','jeans','hoodie','saree','kurta','clothing','suit','服','roupa','vestido','camisa','moda','kleidung','कपड़े','साड़ी','कुर्ता','शर्ट','जैकेट','जींस','robe','vêtement','chemise','ropa','vestiti','camicia','baju','pakaian','衣服','เสื้อ','áo','haine'],footwear:['shoe','shoes','sneaker','sneakers','sandals','boots','footwear','靴','sapatos','schuhe','जूते','जूता','चप्पल','सैंडल','chaussures','baskets','zapatos','scarpe','sepatu','鞋','รองเท้า','giày','pantofi'],food:['food','recipe','recipes','coffee','pizza','chocolate','restaurant','noodles','burger','tea','biryani','comida','receita','essen','レシピ','खाना','चाय','कॉफी','बिरयानी','पिज्जा','नाश्ता','खाद्य','café','recette','comida','cibo','ricetta','makanan','อาหาร','食物','đồ ăn','mâncare'],tech:['phone','iphone','android','laptop','tablet','smartphone','camera','headphones','earbuds','スマホ','celular','फोन','मोबाइल','लैपटॉप','कैमरा','téléphone','ordinateur','teléfono','portátil','cellulare','telefono','มือถือ','電腦','điện thoại'],beauty:['skincare','cosmetics','makeup','perfume','sunscreen','lipstick','beleza','maquiagem','kosmetik','化粧品','मेकअप','सनस्क्रीन','इत्र','maquillage','parfum','maquillaje','perfume','trucco','kosmetik','เครื่องสำอาง','美妝','mỹ phẩm'],home:['furniture','sofa','decor','mattress','kitchen','appliance','möbel','móveis','家具','फर्नीचर','गद्दा','सोफा','meubles','muebles','mobili','perabot','เฟอร์นิเจอร์','家居','nội thất']};
const labels={apparel:'Apparel',footwear:'Footwear',food:'Food & drink',tech:'Consumer tech',beauty:'Beauty',home:'Home & living'};
const sampleTerms={apparel:['linen shirts','winter jackets','wide leg jeans'],footwear:['running sneakers','trail shoes','leather boots'],food:['specialty coffee','matcha tea','chocolate recipes'],tech:['wireless earbuds','compact camera','smartphone'],beauty:['mineral sunscreen','skin care serum','perfume'],home:['modular sofa','kitchen appliance','mattress']};
export function classify(title){const s=title.toLowerCase().normalize('NFKC');return Object.entries(categories).filter(([_,terms])=>terms.some(k=>{if(!/^[a-z ]+$/.test(k))return s.includes(k);return new RegExp('(?:^|[^a-z])'+k+'(?:$|[^a-z])','i').test(s)})).map(([key])=>key)}
export const links={google:'https://support.google.com/trends/answer/3076011',bank:'https://datahelpdesk.worldbank.org/knowledgebase/articles/889392-about-the-indicators-api-documentation',reddit:'https://support.reddithelp.com/hc/en-us/articles/42728983564564-Responsible-Builder-Policy',comtrade:'https://comtradeplus.un.org/'};
const decode=s=>s.replace(/&#(x[0-9a-f]+|[0-9]+);|&(amp|lt|gt|quot|apos);/gi,(m,n,k)=>{if(n){let v=n[0].toLowerCase()==='x'?Number.parseInt(n.slice(1),16):Number(n);return v>0&&v<=0x10ffff&&!(v>=0xd800&&v<=0xdfff)?String.fromCodePoint(v):m}return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[k]||m});
function field(xml,name){let m=xml.match(new RegExp('<'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+name+'>','i'));if(!m)return ''; let v=m[1].trim();return (v.startsWith('<![CDATA[')&&v.endsWith(']]>')?v.slice(9,-3):decode(v)).slice(0,300)}
export function parseRSS(xml,geo,now=Date.now()){
 if(typeof xml!=='string'||!/<rss(?:\s|>)/i.test(xml)||!/<channel(?:\s|>)/i.test(xml)||!/<\/rss>/i.test(xml))throw Error('Invalid RSS');
 let rows=[], seen=new Set(), total=0;
 for(const m of xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)){
   total++;const title=field(m[1],'title'),traffic=field(m[1],'ht:approx_traffic'),t=Date.parse(field(m[1],'pubDate')); const matches=classify(title);
   if(!title||!matches.length||!Number.isFinite(t)||t>now+3600000||seen.has(title.toLowerCase()))continue;
   const approx=/^[0-9][0-9,]*\+?$/.test(traffic)?traffic:null;seen.add(title.toLowerCase());
   rows.push({country:geo,title,categories:matches,observedAt:new Date(t).toISOString(),traffic:approx,signal:'search_interest',classification:'keyword match (not publisher category)'});
 }
 return {rows,total};
}
export function parseTrade(body,geo){if(!Array.isArray(body)||!Array.isArray(body[1]))throw Error('Invalid World Bank payload');const [,data]=body;const found=data.find(r=>r?.countryiso3code===countries[geo][1]&&r?.indicator?.id==='TM.VAL.MRCH.CD.WT'&&/^\d{4}$/.test(r.date)&&Number.isFinite(r.value)&&r.value>=0);if(!found)throw Error('No merchandise imports observation');return {country:geo,year:found.date,value:found.value,unit:'current USD',indicator:'Merchandise imports — all goods',signal:'trade_context'}}
export const googleURL=geo=>'https://trends.google.com/trending/rss?geo='+geo;
const bankURL=geo=>'https://api.worldbank.org/v2/country/'+countries[geo][1]+'/indicator/TM.VAL.MRCH.CD.WT?format=json&mrnev=1';
async function bounded(url,fetcher,timeoutMs=8000){const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),timeoutMs);try{let r=await fetcher(url,{signal:abort.signal,redirect:'error',headers:{Accept:'application/rss+xml, application/json'}});if(!r.ok)throw Error('HTTP '+r.status);if(Number(r.headers.get('content-length'))>1e6)throw Error('Payload too large');const reader=r.body.getReader(),decoder=new TextDecoder();let size=0,text='';while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1e6){await reader.cancel();throw Error('Payload too large')}text+=decoder.decode(value,{stream:true})}return text+decoder.decode()}finally{clearTimeout(timer)}}
export function demo(geo){const idx=Object.keys(countries).indexOf(geo);const base=Date.parse('2026-12-30T10:00:00Z');return {country:geo,mode:'demo',retrievedAt:null,rows:Object.keys(sampleTerms).flatMap((c,i)=>sampleTerms[c].slice(0,2).map((title,j)=>({title,country:geo,categories:[c],signal:'search_interest',classification:'synthetic example',observedAt:new Date(base-(i*4+j*2+idx)*3600000).toISOString(),traffic:String((i+2+j+idx)*1000)+'+'}))),trade:{country:geo,year:'2024',value:10000000000*(idx+1),unit:'current USD',indicator:'Synthetic merchandise imports',signal:'trade_context'},sources:[{id:'google',status:'demo',url:googleURL(geo),retrievedAt:null,note:'Synthetic examples, not Google data.'},{id:'bank',status:'demo',url:bankURL(geo),retrievedAt:null,note:'Synthetic example, not World Bank data.'}]}}
export async function live(geo,fetcher=fetch,now=Date.now()){let [g,b]=await Promise.allSettled([bounded(googleURL(geo),fetcher).then(x=>parseRSS(x,geo,now)),bounded(bankURL(geo),fetcher).then(x=>parseTrade(JSON.parse(x),geo))]);const time=new Date(now).toISOString();let recent=g.status==='fulfilled'&&g.value.rows.some(x=>now-Date.parse(x.observedAt)<86400000);return {country:geo,mode:'live',retrievedAt:time,rows:g.status==='fulfilled'?g.value.rows:[],trade:b.status==='fulfilled'?b.value:null,sources:[{id:'google',status:g.status==='fulfilled'?(recent||!g.value.rows.length?'retrieved':'older observations'):'unavailable',url:googleURL(geo),retrievedAt:g.status==='fulfilled'?time:null,note:g.status==='fulfilled'?g.value.rows.length+' matched of '+g.value.total+' general trending RSS items. Coverage limited to known keywords.':'Upstream unreachable or invalid. No substitute data.'},{id:'bank',status:b.status==='fulfilled'?'retrieved':'unavailable',url:bankURL(geo),retrievedAt:b.status==='fulfilled'?time:null,note:b.status==='fulfilled'?'Annual observation (all merchandise), not current demand.':'Upstream unreachable or invalid. No substitute data.'}]}}
export const foodIndicators={
 'SN.ITK.DEFC.ZS':{label:'Prevalence of undernourishment',description:'Share of the population whose habitual food consumption is estimated insufficient to provide dietary energy for a normal active and healthy life.',source:'https://data.worldbank.org/indicator/SN.ITK.DEFC.ZS'},
 'SN.ITK.MSFI.ZS':{label:'Prevalence of moderate or severe food insecurity',description:'Estimated share of the population experiencing moderate or severe food insecurity, based on the Food Insecurity Experience Scale.',source:'https://data.worldbank.org/indicator/SN.ITK.MSFI.ZS'}
};
const foodURL=(geo,indicator)=>'https://api.worldbank.org/v2/country/'+countries[geo][1]+'/indicator/'+indicator+'?format=json&mrnev=1';
export function parseFood(body,geo,indicator,now=Date.now()){
 if(!Object.hasOwn(countries,geo)||!Object.hasOwn(foodIndicators,indicator)||!Array.isArray(body)||!Array.isArray(body[1]))throw Error('Invalid food-security payload');
 const maxYear=new Date(now).getUTCFullYear();
 const r=body[1].find(x=>x?.countryiso3code===countries[geo][1]&&x?.indicator?.id===indicator&&/^\d{4}$/.test(x.date)&&Number(x.date)>=1960&&Number(x.date)<=maxYear&&Number.isFinite(x.value)&&x.value>=0&&x.value<=100);
 if(!r)throw Error('No valid annual observation');
 return {year:r.date,value:r.value,unit:'% of population'};
}
export async function foodSecurity(geo,fetcher=fetch,now=Date.now()){
 if(!Object.hasOwn(countries,geo))throw Error('Invalid country');
 const items=await Promise.all(Object.entries(foodIndicators).map(async([id,meta])=>{
  const url=foodURL(geo,id),base={id,...meta,url,provider:'FAO via World Bank World Development Indicators',license:'CC BY 4.0 (see provider metadata)',unit:'% of population'};
  try{const payload=await bounded(url,fetcher);const obs=parseFood(JSON.parse(payload),geo,id,now);return {...base,...obs,status:'retrieved',retrievedAt:new Date(now).toISOString()}}catch{return {...base,status:'unavailable',year:null,value:null,retrievedAt:null}}
 }));
 return {schemaVersion:1,country:geo,mode:'live',scope:'Historical annual population estimates; not real-time shortages, inventory, forecasts, or IPC classification.',indicators:items}
}

// Fixed, independently licensed pilot source documents. Never admit a third-party source
// returned by the provider, a different currency, or a price for an unrequested product.
export const priceMarkets={
  KE:{name:'Kenya',currency:'KES',frequency:'Monthly',products:['maize','bread'],sourceDocument:'Famine Early Warning Systems Network (FEWS NET), Kenya, Price',license: 'CC BY (publisher-listed on HDX)',dataset:'https://data.humdata.org/dataset/fewsnet_staple_food_price_data_for_kenya_monthly_125'},
  NG:{name:'Nigeria',currency:'NGN',frequency:'Weekly',products:['maize','rice','bread'],sourceDocument:'Famine Early Warning Systems Network (FEWS NET), Nigeria, Price (weekly)',license:'CC BY (publisher-listed on HDX)',dataset:'https://data.humdata.org/dataset/fewsnet_staple_food_price_data_for_nigeria_weekly_282'},
  ET:{name:'Ethiopia',currency:'ETB',frequency:'Weekly',products:['maize','rice'],sourceDocument:'Famine Early Warning Systems Network (FEWS NET), Ethiopia, Price (weekly)',license:'CC BY (publisher-listed on HDX)',dataset:'https://data.humdata.org/dataset/fewsnet_staple_food_price_data_for_ethiopia_weekly_6041'},
  SS:{name:'South Sudan',currency:'SSP',frequency:'Weekly',products:['maize'],sourceDocument:'Famine Early Warning Systems Network (FEWS NET), South Sudan, Price',license:'CC BY (publisher-listed on HDX)',dataset:'https://data.humdata.org/dataset/fewsnet_staple_food_price_data_for_south_sudan_weekly_6857'},
  CD:{name:'Democratic Republic of the Congo',currency:'CDF',frequency:'Weekly',products:['maize','rice'],sourceDocument:'Famine Early Warning Systems Network (FEWS NET), Democratic Republic of the Congo, Price (weekly)',license:'CC BY (publisher-listed on HDX)',dataset:'https://data.humdata.org/dataset/fewsnet_staple_food_price_data_for_congo__the_democratic_republic_of_the_weekly_6511'}
};
export const priceProducts={maize:'Maize',rice:'Rice',bread:'Bread'};
export const priceCatalog=Object.fromEntries(Object.entries(priceMarkets).map(([code,m])=>[code,{name:m.name,currency:m.currency,frequency:m.frequency,products:m.products}]));
export const supportedPricePair=(geo,product)=>Object.hasOwn(priceMarkets,geo)&&Object.hasOwn(priceProducts,product)&&priceMarkets[geo].products.includes(product);
const knownPriceGeo=geo=>Object.hasOwn(countries,geo)||Object.hasOwn(priceMarkets,geo);
const PRICE_LIMIT=120, PRICE_WINDOW_DAYS=90;
const priceTerms='https://help.fews.net/fdp/data-and-information-use-and-attribution-policy';
const priceApiGuide='https://help.fews.net/fdw/fews-net-api';
const priceScope='Latest eligible retail prices and available reported observations in the same exact series within the requested 90-day window. Missing dates are not interpolated and collection may be irregular. No price conversion, national average, sales, stock, demand, or shortage inference.';
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const dayISO=ms=>new Date(ms).toISOString().slice(0,10);
export function priceWindow(now=Date.now()){
 return {from:dayISO(now-(PRICE_WINDOW_DAYS-1)*86400000),through:dayISO(now)};
}
export function priceURL(geo,product,now=Date.now()){
 if(!supportedPricePair(geo,product))throw Error('Unsupported price query');
 const {from,through}=priceWindow(now);
 const query=new URLSearchParams({dataset:'FEWS_NET_Staple_Food_Price_Data',country:geo,format:'json',fields:'website',start_date:from,end_date:through,product,price_type:'Retail'});
 return 'https://fdw.fews.net/api/marketpricefacts/?'+query.toString();
}
const shortText=s=>typeof s==='string'&&s.length<=180&&s.trim().length>0&&!/[\u0000-\u001f\u007f]/.test(s);
export function parseMarketPrices(body,geo,product,now=Date.now()){
 if(!supportedPricePair(geo,product)||!Array.isArray(body))throw Error('Invalid market price response');
 const market=priceMarkets[geo],{from,through}=priceWindow(now);
 const productWord=new RegExp('(?:^|[^a-z])'+product+'(?:$|[^a-z])','i');
 const series=new Map();let rejectedRows=0;
 for(const row of body){
  if(!row||row.country!==market.name||row.currency!==market.currency||row.source_document!==market.sourceDocument||row.price_type!=='Retail'||
     !validDate(row.period_date)||row.period_date<from||row.period_date>through||
     typeof row.fnid!=='string'||!row.fnid.startsWith(geo)||!/^[A-Z0-9]{4,24}$/.test(row.fnid)||
     typeof row.cpcv2!=='string'||!/^[A-Z0-9]{2,24}$/.test(row.cpcv2)||
     ![row.market,row.product,row.unit,row.unit_type,row.product_source].every(shortText)||
     !productWord.test(row.product)||!Number.isFinite(row.value)||row.value<=0){
    rejectedRows++;continue;
  }
  const record={marketId:row.fnid,market:row.market,region:shortText(row.admin_1)?row.admin_1:null,productCode:row.cpcv2,product:row.product,observationDate:row.period_date,price:row.value,currency:row.currency,packageUnit:row.unit,unitType:row.unit_type,priceType:row.price_type,productSource:row.product_source,sourceDocument:row.source_document};
  // Only identical market, product variant, unit, currency, source and price type are comparable.
  const key=JSON.stringify([record.marketId,record.productCode,record.product,record.packageUnit,record.unitType,record.currency,record.priceType,record.productSource,record.sourceDocument]);
  let dates=series.get(key);
  if(!dates){dates=new Map();series.set(key,dates)}
  const old=dates.get(record.observationDate);
  if(!old)dates.set(record.observationDate,{record,conflict:false});
  else if(JSON.stringify(record)!==JSON.stringify(old.record))old.conflict=true;
 }
 // Preserve the v0.5 latest-row rule: if the newest date conflicts, suppress
 // the entire series instead of silently falling back to an older quote.
 let conflictingSeries=0,conflictingObservations=0;
 const eligible=[];
 for(const [key,dates] of series){
  const ordered=[...dates.entries()].sort(([a],[b])=>a.localeCompare(b));
  const conflictingDates=ordered.filter(([,v])=>v.conflict).map(([date])=>date);
  conflictingObservations+=conflictingDates.length;
  const latest=ordered.at(-1)[1];
  if(latest.conflict){conflictingSeries++;continue}
  const observations=ordered.filter(([,v])=>!v.conflict).map(([date,v])=>({date,price:v.record.price,market:v.record.market,region:v.record.region}));
  eligible.push([key,{...latest.record,observations,conflictingDates}]);
 }
 eligible.sort(([a,x],[b,y])=>y.observationDate.localeCompare(x.observationDate)||(a<b?-1:a>b?1:0));
 const rows=eligible.map(([,v])=>v);
 return {rows:rows.slice(0,PRICE_LIMIT),receivedRows:body.length,rejectedRows,conflictingSeries,conflictingObservations,eligibleSeries:rows.length,truncated:rows.length>PRICE_LIMIT};
}
export async function marketPrices(geo,product,fetcher=fetch,now=Date.now()){
 if(!knownPriceGeo(geo)||!Object.hasOwn(priceProducts,product))throw Error('Invalid market price query');
 const window=priceWindow(now),base={schemaVersion:1,country:geo,product,window,scope:priceScope,source:null,rows:[],receivedRows:0,rejectedRows:0,conflictingSeries:0,conflictingObservations:0,eligibleSeries:0,truncated:false};
 if(!supportedPricePair(geo,product))return {...base,status:'not_covered',retrievedAt:null};
 const m=priceMarkets[geo],url=priceURL(geo,product,now),source={provider:'Famine Early Warning Systems Network (FEWS NET)',sourceDocument:m.sourceDocument,collectionFrequency:m.frequency,apiUrl:url,dataset:m.dataset,license:m.license,licenseUrl:'https://opendefinition.org/licenses/cc-by/',terms:priceTerms,apiGuide:priceApiGuide,transformation:'Latest eligible row and distinct unconflicted dated observations per identical market/product/unit/source series; source package prices retained unconverted. No interpolation.'};
 try{
  const results=parseMarketPrices(JSON.parse(await bounded(url,fetcher,12000)),geo,product,now);
  return {...base,...results,source,status:results.rows.length?'retrieved':'no_records',retrievedAt:new Date(now).toISOString()};
 }catch{return {...base,source,status:'unavailable',retrievedAt:null}}
}
// Immutable annual source snapshot: no FAO network calls or inventory inference.
export const productionCatalog={countries:productionData.countries,products:productionData.products,years:productionData.years,revisionDate:productionData.revisionDate,sourceAccessDate:productionData.sourceAccessDate};
const productionScope='Historical national harvested production of primary crops, in original tonnes (t). Official figures only; other source flags are retained with quantities withheld. Production includes quantities used or lost on farms and is not food availability, market supply, stock, consumption, current demand or shortage.';
export function annualProduction(geo,product){
 if(!Object.hasOwn(productionData.countries,geo)&&!knownPriceGeo(geo))throw Error('Invalid production country');
 if(!Object.hasOwn(productionData.products,product))throw Error('Invalid production crop');
 const p=productionData,source={provider:'Food and Agriculture Organization of the United Nations (FAO)',database:'FAOSTAT: Crops and livestock products (QCL)',revisionDate:p.revisionDate,sourceAccessDate:p.sourceAccessDate,sourceUrl:p.sourceUrl,datasetUrl:p.datasetUrl,manifestUrl:p.manifestUrl,termsUrl:p.termsUrl,license:p.license,licenseUrl:p.licenseUrl,archiveSha256:p.sourceArchiveSha256,citation:'FAO. '+p.revisionDate.slice(0,4)+'. FAOSTAT: Crops and livestock products (QCL). Accessed on '+new Date(p.sourceAccessDate+'T00:00:00Z').toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric',timeZone:'UTC'})+'. '+p.datasetUrl+'. Licence: CC-BY-4.0.',transformation:'Selected non-EU primary-crop production, flag A quantities only; other flags retained as missing or withheld, no aggregation or unit conversion.'};
 const base={schemaVersion:1,country:geo,product,productLabel:p.products[product].name,element:p.element,elementCode:p.elementCode,unit:p.unit,years:p.years,source,scope:productionScope,mode:'historical_snapshot',observations:[]};
 if(!Object.hasOwn(p.countries,geo))return {...base,status:'not_covered',countryLabel:countries[geo]?.[0]??priceMarkets[geo]?.name??geo};
 const observations=p.series[geo][product].map(row=>({...row,flagDescription:row.flag===null?null:p.flags[row.flag]}));
 return {...base,countryLabel:p.countries[geo].name,status:observations.some(r=>r.status==='reported')?'reported':'no_official_records',observations};
}

const priceCache=new Map(),pricePending=new Map();
async function cachedPrices(geo,product){
 if(!supportedPricePair(geo,product))return marketPrices(geo,product);
 const key=geo+':'+product,hit=priceCache.get(key),now=Date.now();
 if(hit&&now-hit.time<(hit.value.status==='unavailable'?300000:3600000)&&hit.value.window.through===dayISO(now))return hit.value;
 if(pricePending.has(key))return pricePending.get(key);
 const p=marketPrices(geo,product).then(value=>{priceCache.set(key,{time:Date.now(),value});return value}).finally(()=>pricePending.delete(key));
 pricePending.set(key,p);return p;
}

const foodCache=new Map(),foodPending=new Map();
async function cachedFood(geo){let now=Date.now(),hit=foodCache.get(geo);if(hit&&now-hit.time<3600000)return hit.value;if(foodPending.has(geo))return foodPending.get(geo);const p=foodSecurity(geo).then(value=>{foodCache.set(geo,{time:Date.now(),value});return value}).finally(()=>foodPending.delete(geo));foodPending.set(geo,p);return p}
const cache=new Map(),pending=new Map();
async function cached(geo){let t=Date.now(),hit=cache.get(geo);if(hit&&t-hit.time<300000)return hit.value;if(pending.has(geo))return pending.get(geo);const p=live(geo).then(value=>{cache.set(geo,{time:Date.now(),value});return value}).finally(()=>pending.delete(geo));pending.set(geo,p);return p}
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
export function csv(data){const safe=v=>'"'+String(v??'').replace(/^[\s]*[=+@-]/,m=>"'"+m).replaceAll('"','""')+'"';return [['country','title','categories','observed_at','approx_search_traffic','signal','mode','classification'],...data.rows.map(r=>[r.country,r.title,r.categories.join(';'),r.observedAt,r.traffic,r.signal,data.mode,r.classification])].map(x=>x.map(safe).join(',')).join('\r\n')+'\r\n'}
export default {async fetch(request,env){const u=new URL(request.url);if(!u.pathname.startsWith('/api/'))return env?.ASSETS?.fetch?env.ASSETS.fetch(request):new Response('Static assets unavailable',{status:404});if(request.method!=='GET')return json({error:'Method not allowed'},405);
if(u.pathname==='/api/v1/catalog')return json({schemaVersion:1,countries,categories:labels,links,marketPrices:{countries:Object.keys(priceMarkets),products:priceProducts,markets:priceCatalog},production:productionCatalog});
if(u.pathname==='/api/v1/food-security'){const geo=u.searchParams.get('country')??'IN';if(!Object.hasOwn(countries,geo))return json({error:'Invalid country'},400);return json(await cachedFood(geo))}
if(u.pathname==='/api/v1/annual-production'){const geo=u.searchParams.get('country')??'IN',product=u.searchParams.get('product')??'maize';try{return json(annualProduction(geo,product))}catch{return json({error:'Invalid country or crop'},400)}}
if(u.pathname==='/api/v1/market-prices'){const geo=u.searchParams.get('country')??'KE',product=u.searchParams.get('product')??'maize';if(!knownPriceGeo(geo)||!Object.hasOwn(priceProducts,product))return json({error:'Invalid country or product'},400);return json(await cachedPrices(geo,product))}
if(u.pathname==='/api/v1/openapi.json')return json(openapi);
if(!['/api/v1/snapshot','/api/v1/export.csv'].includes(u.pathname))return json({error:'Unknown endpoint'},404);
const geo=u.searchParams.get('country')??'IN',mode=u.searchParams.get('mode')??'demo';if(!Object.hasOwn(countries,geo)||!['demo','live'].includes(mode))return json({error:'Invalid country or mode'},400);
const data={schemaVersion:1,...(mode==='demo'?demo(geo):await cached(geo))};if(u.pathname.endsWith('.csv'))return new Response(csv(data),{headers:{'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="trendatlas.csv"','cache-control':'no-store','x-content-type-options':'nosniff'}});return json(data);
}};

const paramCountry={name:'country',in:'query',schema:{type:'string',enum:Object.keys(countries),default:'IN'},description:'Explicitly selected country/area feed. No inferred user location.'};
const paramMode={name:'mode',in:'query',schema:{type:'string',enum:['demo','live'],default:'demo'}};
const schemaRef=name=>({'$ref':'#/components/schemas/'+name});
const response=(description,schema)=>({description,content:{'application/json':{schema}}});
const errorResponse=response('Invalid parameters',{type:'object',properties:{error:{type:'string'}},required:['error']});
const nullableString={type:['string','null']};
export const openapi={openapi:'3.1.0',info:{title:'TrendAtlas Observatory',version:'0.8.0',description:'Evidence explorer for consumer search signals, all-merchandise annual imports, independent historical food security and selected local retail price observations. No demand forecast, inventory, famine classification, or sales claims. Synthetic demo is explicitly marked; failures remain unavailable.'},paths:{
 '/api/v1/catalog':{get:{summary:'Configured pilot market and category catalog',responses:{200:response('Catalog',schemaRef('Catalog'))}}},
 '/api/v1/snapshot':{get:{summary:'Selected market search and trade context',parameters:[paramCountry,paramMode],responses:{200:response('Snapshot',schemaRef('Snapshot')),400:errorResponse}}},
 '/api/v1/export.csv':{get:{summary:'Search observations CSV export',parameters:[paramCountry,paramMode],responses:{200:{description:'Quoted CSV; formula-leading fields escaped',content:{'text/csv':{schema:{type:'string'}}}},400:errorResponse}}},
 '/api/v1/food-security':{get:{summary:'Opt-in historical FAO/WDI food security context; no demo figures',parameters:[paramCountry],responses:{200:response('Annual context, not acute assessment',schemaRef('FoodSecurity')),400:errorResponse}}},
 '/api/v1/market-prices':{get:{summary:'Opt-in licensed retail price pilot in five countries; products vary by market; no demo figures',parameters:[{...paramCountry,schema:{type:'string',enum:[...new Set([...Object.keys(countries),...Object.keys(priceMarkets)])],default:'KE'}},{name:'product',in:'query',schema:{type:'string',enum:Object.keys(priceProducts),default:'maize'}}],responses:{200:response('Source-backed observations or explicit unavailable status',schemaRef('MarketPrices')),400:errorResponse}}},
 '/api/v1/annual-production':{get:{summary:'Historical FAOSTAT primary crop production snapshot, no live source requests',parameters:[{name:'country',in:'query',schema:{type:'string',enum:[...new Set([...Object.keys(countries),...Object.keys(priceMarkets),...Object.keys(productionData.countries)])],default:'IN'}},{name:'product',in:'query',schema:{type:'string',enum:Object.keys(productionData.products),default:'maize'}}],responses:{200:response('Official annual production or explicit missing/withheld status',schemaRef('AnnualProduction')),400:errorResponse}}},
 '/api/v1/openapi.json':{get:{summary:'OpenAPI description',responses:{200:response('OpenAPI description',{type:'object'})}}}
},components:{schemas:{
 Catalog:{type:'object',required:['schemaVersion','countries','categories','links','marketPrices','production'],properties:{production:schemaRef('ProductionCatalog'),schemaVersion:{const:1},countries:{type:'object',additionalProperties:{type:'array',items:{type:'string'},minItems:3,maxItems:3}},categories:{type:'object',additionalProperties:{type:'string'}},links:{type:'object',additionalProperties:{type:'string'}},marketPrices:{type:'object',required:['countries','products','markets'],properties:{countries:{type:'array',items:{enum:Object.keys(priceMarkets)}},products:{type:'object',additionalProperties:{type:'string'}},markets:{type:'object',additionalProperties:{type:'object',required:['name','currency','frequency','products'],properties:{name:{type:'string'},currency:{enum:Object.values(priceMarkets).map(m=>m.currency)},frequency:{enum:['Monthly','Weekly']},products:{type:'array',items:{enum:Object.keys(priceProducts)}}}}}}}}},
 Source:{type:'object',required:['id','status','url','retrievedAt','note'],properties:{id:{type:'string'},status:{enum:['demo','retrieved','older observations','unavailable']},url:{type:'string',format:'uri'},retrievedAt:{type:['string','null'],format:'date-time'},note:{type:'string'}}},
 SearchObservation:{type:'object',required:['country','title','categories','observedAt','traffic','signal','classification'],properties:{country:{type:'string'},title:{type:'string'},categories:{type:'array',items:{type:'string'}},observedAt:{type:'string',format:'date-time',description:'Publisher publication timestamp, or synthetic in demo'},traffic:{...nullableString,description:'Approximate publisher search bucket; not people, customers or purchases'},signal:{const:'search_interest'},classification:{type:'string'}}},
 Trade:{type:['object','null'],properties:{country:{type:'string'},year:{type:'string',pattern:'^[0-9]{4}$'},value:{type:'number',minimum:0},unit:{const:'current USD'},indicator:{type:'string'},signal:{const:'trade_context'}}},
 Snapshot:{type:'object',required:['schemaVersion','country','mode','retrievedAt','rows','trade','sources'],properties:{schemaVersion:{const:1},country:{type:'string'},mode:{enum:['demo','live']},retrievedAt:{type:['string','null'],format:'date-time'},rows:{type:'array',items:schemaRef('SearchObservation')},trade:schemaRef('Trade'),sources:{type:'array',items:schemaRef('Source')}}},
 FoodIndicator:{type:'object',required:['id','label','description','source','url','provider','license','unit','year','value','status','retrievedAt'],properties:{id:{enum:Object.keys(foodIndicators)},label:{type:'string'},description:{type:'string'},source:{type:'string',format:'uri'},url:{type:'string',format:'uri'},provider:{type:'string'},license:{type:'string'},unit:{const:'% of population'},year:{...nullableString,description:'Annual observation reference year; not current source retrieval date'},value:{type:['number','null'],minimum:0,maximum:100},status:{enum:['retrieved','unavailable']},retrievedAt:{type:['string','null'],format:'date-time'}}},
 PriceObservation:{type:'object',required:['marketId','market','region','productCode','product','observationDate','price','currency','packageUnit','unitType','priceType','productSource','sourceDocument','observations','conflictingDates'],properties:{marketId:{type:'string'},market:{type:'string'},region:nullableString,productCode:{type:'string'},product:{type:'string'},observationDate:{type:'string',format:'date'},price:{type:'number',exclusiveMinimum:0,description:'Source price for the exact reported package/unit; not normalized or converted'},currency:{enum:Object.values(priceMarkets).map(m=>m.currency)},packageUnit:{type:'string'},unitType:{type:'string'},priceType:{const:'Retail'},productSource:{type:'string'},sourceDocument:{type:'string'},observations:{type:'array',minItems:1,maxItems:PRICE_WINDOW_DAYS,items:{type:'object',required:['date','price','market','region'],properties:{date:{type:'string',format:'date'},price:{type:'number',exclusiveMinimum:0},market:{type:'string'},region:nullableString}},description:'Chronological distinct reported dates in this exact series; no interpolation'},conflictingDates:{type:'array',maxItems:PRICE_WINDOW_DAYS,items:{type:'string',format:'date'},description:'Dates excluded because multiple records disagreed'}}},
 PriceSource:{type:['object','null'],required:['provider','sourceDocument','collectionFrequency','apiUrl','dataset','license','licenseUrl','terms','apiGuide','transformation'],properties:{provider:{type:'string'},sourceDocument:{type:'string'},collectionFrequency:{enum:['Monthly','Weekly']},apiUrl:{type:'string',format:'uri'},dataset:{type:'string',format:'uri'},license:{type:'string'},licenseUrl:{type:'string',format:'uri'},terms:{type:'string',format:'uri'},apiGuide:{type:'string',format:'uri'},transformation:{type:'string'}}},
 MarketPrices:{type:'object',required:['schemaVersion','country','product','window','scope','source','rows','receivedRows','rejectedRows','conflictingSeries','conflictingObservations','eligibleSeries','truncated','status','retrievedAt'],properties:{schemaVersion:{const:1},country:{type:'string'},product:{enum:Object.keys(priceProducts)},window:{type:'object',required:['from','through'],properties:{from:{type:'string',format:'date'},through:{type:'string',format:'date'}}},scope:{type:'string'},source:schemaRef('PriceSource'),rows:{type:'array',maxItems:PRICE_LIMIT,items:schemaRef('PriceObservation')},receivedRows:{type:'integer',minimum:0},rejectedRows:{type:'integer',minimum:0},conflictingSeries:{type:'integer',minimum:0},conflictingObservations:{type:'integer',minimum:0,description:'Count of distinct conflicting series/date pairs, including omitted latest series'},eligibleSeries:{type:'integer',minimum:0},truncated:{type:'boolean'},status:{enum:['retrieved','no_records','unavailable','not_covered']},retrievedAt:{type:['string','null'],format:'date-time'}}},
 ProductionCatalog:{type:'object',required:['countries','products','years','revisionDate','sourceAccessDate'],properties:{countries:{type:'object',additionalProperties:{type:'object',required:['areaCode','m49Code','name'],properties:{areaCode:{type:'string'},m49Code:{type:'string'},name:{type:'string'}}}},products:{type:'object',additionalProperties:{type:'object',required:['itemCode','cpcCode','name'],properties:{itemCode:{type:'string'},cpcCode:{type:'string'},name:{type:'string'}}}},years:{type:'array',items:{type:'integer'},minItems:5,maxItems:5},revisionDate:{type:'string',format:'date'},sourceAccessDate:{type:'string',format:'date'}}},
 ProductionObservation:{type:'object',required:['year','value','flag','flagDescription','status'],properties:{year:{type:'integer'},value:{type:['number','null'],minimum:0,description:'Original source tonnes for official figure only; null for all withheld or missing rows'},flag:{enum:[...Object.keys(productionData.flags),null]},flagDescription:nullableString,status:{enum:['reported','withheld_non_official','source_missing','not_in_source']}}},
 ProductionSource:{type:'object',required:['provider','database','revisionDate','sourceAccessDate','sourceUrl','datasetUrl','manifestUrl','termsUrl','license','licenseUrl','archiveSha256','citation','transformation'],properties:{provider:{type:'string'},database:{type:'string'},revisionDate:{type:'string',format:'date'},sourceAccessDate:{type:'string',format:'date'},sourceUrl:{type:'string',format:'uri'},datasetUrl:{type:'string',format:'uri'},manifestUrl:{type:'string',format:'uri'},termsUrl:{type:'string',format:'uri'},license:{const:'CC BY 4.0'},licenseUrl:{type:'string',format:'uri'},archiveSha256:{type:'string',pattern:'^[a-f0-9]{64}$'},citation:{type:'string'},transformation:{type:'string'}}},
 AnnualProduction:{type:'object',required:['schemaVersion','country','countryLabel','product','productLabel','element','elementCode','unit','years','source','scope','mode','observations','status'],properties:{schemaVersion:{const:1},country:{type:'string'},countryLabel:{type:'string'},product:{enum:Object.keys(productionData.products)},productLabel:{type:'string'},element:{const:'Production'},elementCode:{const:'5510'},unit:{const:'t'},years:{type:'array',items:{type:'integer'},minItems:5,maxItems:5},source:schemaRef('ProductionSource'),scope:{type:'string'},mode:{const:'historical_snapshot'},observations:{type:'array',maxItems:5,items:schemaRef('ProductionObservation')},status:{enum:['reported','no_official_records','not_covered']}}},
 FoodSecurity:{type:'object',required:['schemaVersion','country','mode','scope','indicators'],properties:{schemaVersion:{const:1},country:{type:'string'},mode:{const:'live'},scope:{type:'string'},indicators:{type:'array',items:schemaRef('FoodIndicator')}}}
}}};
