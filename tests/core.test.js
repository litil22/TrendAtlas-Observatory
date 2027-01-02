import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{parseRSS,parseTrade,classify,demo,live,csv,countries} from '../src/server/index.js';
import {parseGap} from '../src/public/gap.js';
const now=Date.parse('2026-12-30T12:00:00Z');
const rss='<rss><channel><item><title>running shoes &amp; socks</title><ht:approx_traffic>1000+</ht:approx_traffic><pubDate>Wed, 30 Dec 2026 11:00:00 GMT</pubDate></item><item><title>cricket match</title><pubDate>Wed, 30 Dec 2026 11:00:00 GMT</pubDate></item></channel></rss>';
const bank=[{},[{countryiso3code:'IND',indicator:{id:'TM.VAL.MRCH.CD.WT'},date:'2025',value:1234}]];
const req=(s)=>new Request('https://example.test/api/v1/'+s);
test('RSS parse: filter, traffic and entity decoding',()=>{let p=parseRSS(rss,'IN',now);assert.equal(p.total,2);assert.equal(p.rows.length,1);assert.equal(p.rows[0].title,'running shoes & socks');assert.deepEqual(p.rows[0].categories,['footwear']);assert.equal(p.rows[0].traffic,'1000+')});
test('reject invalid XML',()=>assert.throws(()=>parseRSS('<html>error</html>','IN',now)));
test('exclude future/invalid dates',()=>assert.equal(parseRSS(rss.replace('11:00:00 GMT','13:01:00 GMT'),'IN',now).rows.length,0));
test('classification avoids English substring false positives',()=>assert.deepEqual(classify('coffee pot and sneakers'),['footwear','food']));
test('language example',()=>assert.deepEqual(classify('जूते'),['footwear']));
test('Traditional Chinese smartphone terms avoid matches across word boundaries',()=>{
 for(const title of ['智慧型手機新品','摺疊手機評測','折疊手機上市'])assert.deepEqual(classify(title),['tech'],title);
 // 手機 spans 新手 + 機制 and 選手 + 機場 in these synthetic headlines.
 for(const title of ['遊戲新手機制','選手機場接機','颱風動態'])assert.deepEqual(classify(title),[],title);
});
test('synthetic Taiwan RSS preserves the signal and missing traffic on a phone match',()=>{
 const items=['智慧型手機新品','遊戲新手機制'].map(title=>
  `<item><title>${title}</title><pubDate>Wed, 30 Dec 2026 11:00:00 GMT</pubDate></item>`);
 const parsed=parseRSS(`<rss><channel>${items.join('')}</channel></rss>`,'TW',now);
 assert.equal(parsed.total,2);
 assert.deepEqual(parsed.rows,[{country:'TW',title:'智慧型手機新品',categories:['tech'],
  observedAt:'2026-12-30T11:00:00.000Z',traffic:null,signal:'search_interest',
  classification:'keyword match (not publisher category)'}]);
});
test('World Bank validated geography/unit',()=>{assert.equal(parseTrade(bank,'IN').value,1234);assert.throws(()=>parseTrade(bank,'US'));});
test('demo always clearly synthetic',()=>{assert.equal(demo('IN').rows.length,12);assert.equal(demo('IN').mode,'demo');assert.equal(demo('IN').sources[0].retrievedAt,null)});
test('live calls approved endpoints only; no substitution on failure',async()=>{const calls=[];const d=await live('IN',async(url)=>{calls.push(url);return url.startsWith('https://trends.google.com/')?new Response(rss):new Response('oops',{status:503})},now);assert.equal(d.rows.length,1);assert.equal(d.trade,null);assert.equal(d.sources[1].status,'unavailable');assert.equal(d.mode,'live');assert.equal(calls.length,2)});
test('both live providers fixture success',async()=>{const d=await live('IN',async(url)=>new Response(url.startsWith('https://trends.google.com/')?rss:JSON.stringify(bank)),now);assert.equal(d.trade.value,1234);assert.equal(d.sources[0].status,'retrieved')});
test('live response byte cap',async()=>{const d=await live('IN',async()=>new Response('a'.repeat(1000001)),now);assert.ok(d.sources.every(x=>x.status==='unavailable'));});
test('API validation and method restriction',async()=>{assert.equal((await worker.fetch(req('snapshot?country=https://evil.com'))).status,400);assert.equal((await worker.fetch(new Request('https://example.test/api/v1/catalog',{method:'POST'}))).status,405);});
test('snapshot and export paths',async()=>{let r=await worker.fetch(req('snapshot?country=US'));assert.equal((await r.json()).country,'US');let c=await worker.fetch(req('export.csv?country=US'));assert.ok((await c.text()).includes('"demo"'))});
test('protect CSV formula injection',()=>{assert.ok(csv({mode:'live',rows:[{country:'IN',title:'=1+1',categories:[],traffic:'100+'}]}).includes('"\'=1+1"'))});
const header='country,product,period,unit,demand,supply\n';
test('aggregate gap computation',()=>assert.equal(parseGap(header+'IN,"Example shoes",2026-12,units,120,100',Object.keys(countries))[0].gap,20));
test('reject mismatched dates, units and blanks',()=>{for(const x of ['IN,shoe,2026-02-30,units,120,100','IN,shoe,2026-12,USD,120,100','IN,shoe,2026-12,units,,100'])assert.throws(()=>parseGap(header+x,Object.keys(countries)))});
test('reject duplicate aggregate keys',()=>assert.throws(()=>parseGap(header+'IN,shoe,2026-12,units,2,1\nIN,shoe,2026-12,units,3,1',Object.keys(countries))));
test('bundled worker serves actual dashboard and catalog',async()=>{const {default:w}=await import('../dist/server/index.js');const r=await w.fetch(new Request('https://example.test/'));assert.equal(r.status,200);assert.ok((await r.text()).includes('TrendAtlas'));assert.equal((await w.fetch(req('catalog'))).status,200);assert.equal((await w.fetch(new Request('https://example.test/private'))).status,404)});
test('untrusted RSS title remains textual, source URLs stay fixed',()=>{const p=parseRSS(rss.replace('running shoes &amp; socks','shoes &lt;img src=x onerror=alert(1)&gt;'),'IN',now);assert.equal(p.rows[0].title,'shoes <img src=x onerror=alert(1)>');assert.ok(demo('IN').sources.every(x=>/^https:\/\/(trends\.google\.com|api\.worldbank\.org)\//.test(x.url)))});
import {recordCoverage,autoRefreshPlan,REFRESH_MS} from '../src/public/history.js';
test('history only records successful live RSS results including zero matches',()=>{let d={mode:'live',country:'IN',retrievedAt:new Date(now).toISOString(),rows:[],sources:[{id:'google',status:'retrieved',retrievedAt:new Date(now).toISOString()}]};assert.deepEqual(recordCoverage({},d).IN,[{at:d.retrievedAt,count:0}]);assert.deepEqual(recordCoverage({}, {...d,mode:'demo'}),{});assert.deepEqual(recordCoverage({}, {...d,sources:[{id:'google',status:'unavailable'}]}),{});});
test('history deduplicates cache timestamps and bounds to 20 per country',()=>{let h={};for(let i=0;i<25;i++){const d={mode:'live',country:'IN',retrievedAt:new Date(now+i*1000).toISOString(),rows:[1],sources:[{id:'google',status:'retrieved',retrievedAt:new Date(now+i*1000).toISOString()}]};h=recordCoverage(h,d);h=recordCoverage(h,d)}assert.equal(h.IN.length,20);assert.equal(h.IN[0].at,new Date(now+5000).toISOString());});
test('auto refresh scheduled only visible opt-in idle live view',()=>{const s={enabled:true,mode:'live',visible:true,loading:false,now};assert.equal(REFRESH_MS,60000);assert.equal(autoRefreshPlan(s),now+60000);for(const x of [{enabled:false},{mode:'demo'},{visible:false},{online:false},{loading:true}])assert.equal(autoRefreshPlan({...s,...x}),null)});
import {coverage,project,points} from '../src/public/map.js';
import {parseSubregions} from '../src/public/subregion.js';
test('every configured market has exactly one map marker, selected state and bounded projection',()=>{const ms=coverage(countries,'all','IN');assert.equal(ms.length,Object.keys(countries).length);assert.deepEqual(Object.keys(points).sort(),Object.keys(countries).sort());assert.equal(ms.filter(m=>m.selected).length,1);assert.equal(ms.find(m=>m.selected).code,'IN');assert.ok(ms.every(m=>m.xy[0]>=0&&m.xy[0]<=1000&&m.xy[1]>=0&&m.xy[1]<=500));assert.deepEqual(project(0,0),[500,250])});
test('region filter matches market catalog region',()=>{const ms=coverage(countries,'Europe','GB');assert.ok(ms.every(m=>countries[m.code][2]==='Europe'));assert.ok(ms.find(m=>m.code==='GB').selected);assert.equal(coverage(countries,'unsupported').length,0)});
test('map geometry and interactive assets delivered by Worker',async()=>{const {default:w}=await import('../dist/server/index.js');for(const path of ['land.svg','map.js','subregion.js']){const r=await w.fetch(new Request('https://example.test/'+path));assert.equal(r.status,200);if(path==='land.svg'){assert.match(r.headers.get('content-type'),/svg/);assert.match(await r.text(),/<path d=/)}}});
test('regional import preserves relative interest, below-one and unavailable',()=>{const m={country:'IN',query:'shoes',period:'Past 30 days'};assert.deepEqual(parseSubregions('region,interest\nState A,100\n"State, B",<1\nState C,',m,Object.keys(countries)),[{region:'State A',interest:100},{region:'State, B',interest:'<1'},{region:'State C',interest:null}]);});
test('regional import rejects duplicates, invalid scale or missing metadata',()=>{const m={country:'IN',query:'shoes',period:'Past 30 days'};for(const csv of ['region,interest\nA,101','region,interest\nA,20\na,30','region,interest\nA,-1'])assert.throws(()=>parseSubregions(csv,m,Object.keys(countries)));assert.throws(()=>parseSubregions('region,interest\nA,10',{...m,query:''},Object.keys(countries)))});
import {foodIndicators,parseFood,foodSecurity,openapi} from '../src/server/index.js';
const foodID='SN.ITK.DEFC.ZS';
const foodPayload=(id=foodID,value=9.8,year='2024',country='IND')=>[{},[{countryiso3code:country,indicator:{id},date:year,value}]];
test('food annual context valid percentage and year, including zero',()=>{assert.deepEqual(parseFood(foodPayload(),'IN',foodID,now),{year:'2024',value:9.8,unit:'% of population'});assert.equal(parseFood(foodPayload(foodID,0,'2026'),'IN',foodID,now).value,0)});
test('food context rejects invalid, null, future and incompatible geography/indicator',()=>{for(const body of [foodPayload(foodID,101),foodPayload(foodID,null),foodPayload(foodID,-1),foodPayload(foodID,23,'2027'),foodPayload(foodID,23,'2024','USA'),foodPayload('SN.ITK.MSFI.ZS')])assert.throws(()=>parseFood(body,'IN',foodID,now))});
test('food only fixed provider calls, independent unavailable null, no demo crisis data',async()=>{const calls=[];const d=await foodSecurity('IN',async u=>{calls.push(u);return u.includes(foodID)?new Response(JSON.stringify(foodPayload())):new Response('bad',{status:503})},now);assert.equal(d.mode,'live');assert.equal(d.indicators.length,2);assert.equal(d.indicators[0].value,9.8);assert.equal(d.indicators[1].value,null);assert.equal(d.indicators[1].year,null);assert.equal(d.indicators[1].retrievedAt,null);assert.ok(calls.every(u=>u.startsWith('https://api.worldbank.org/v2/country/IND/indicator/')));assert.ok(!demo('IN').foodSecurity)});
test('food endpoint validates country and OpenAPI describes actual routes, types and year',async()=>{assert.equal((await worker.fetch(req('food-security?country=bad'))).status,400);const r=await worker.fetch(req('openapi.json'));assert.equal(r.status,200);const doc=await r.json();assert.equal(doc.openapi,'3.1.0');for(const path of ['/api/v1/catalog','/api/v1/snapshot','/api/v1/export.csv','/api/v1/food-security'])assert.ok(doc.paths[path]);assert.equal(doc.components.schemas.FoodIndicator.properties.value.maximum,100);assert.deepEqual(Object.keys(foodIndicators),doc.components.schemas.FoodIndicator.properties.id.enum);assert.equal(openapi.info.version,'1.6.6')});

import {priceMarkets,priceProducts,priceWindow,priceURL,parseMarketPrices,marketPrices} from '../src/server/index.js';
const priceFixture=(overrides={})=>({country:'Kenya',fnid:'KE0000M012',market:'Example market',admin_1:'Example region',cpcv2:'P23130AA',product:'Maize Meal',source_document:priceMarkets.KE.sourceDocument,period_date:'2026-11-30',price_type:'Retail',product_source:'Local',unit:'2_kg',unit_type:'Weight',currency:'KES',value:123.45,...overrides});
test('price requests only allow configured countries, products and rolling dates',()=>{
 assert.deepEqual(priceWindow(now),{from:'2026-10-02',through:'2026-12-30'});
 const url=new URL(priceURL('KE','maize',now));assert.equal(url.origin,'https://fdw.fews.net');assert.equal(url.pathname,'/api/marketpricefacts/');assert.equal(url.searchParams.get('country'),'KE');assert.equal(url.searchParams.get('product'),'maize');assert.equal(url.searchParams.get('dataset'),'FEWS_NET_Staple_Food_Price_Data');assert.equal(url.searchParams.get('price_type'),'Retail');assert.equal(url.searchParams.get('start_date'),'2026-10-02');
 for(const [geo,product] of [['IN','maize'],['KE','https://evil.com'],['__proto__','rice']])assert.throws(()=>priceURL(geo,product,now));
});
test('market prices retain exact package, local currency, source, date and market',()=>{
 const d=parseMarketPrices([priceFixture()],'KE','maize',now);
 assert.equal(d.eligibleSeries,1);assert.deepEqual(d.rows[0],{marketId:'KE0000M012',market:'Example market',region:'Example region',productCode:'P23130AA',product:'Maize Meal',observationDate:'2026-11-30',price:123.45,currency:'KES',packageUnit:'2_kg',unitType:'Weight',priceType:'Retail',productSource:'Local',sourceDocument:priceMarkets.KE.sourceDocument,observations:[{date:'2026-11-30',price:123.45,market:'Example market',region:'Example region'}],conflictingDates:[]});
});
test('price parser excludes other countries, third-party sources, wrong product and invalid observations',()=>{
 const bad=[{country:'Nigeria'},{fnid:'NG0000M012'},{currency:'USD'},{source_document:'Other source'},{product:'Gasoline'},{value:0},{value:null},{value:'15'},{value:Infinity},{period_date:'2026-02-30'},{period_date:'2026-12-31'},{period_date:'2026-09-30'},{unit:''},{price_type:'Wholesale'}].map(priceFixture);
 const d=parseMarketPrices([priceFixture(),...bad],'KE','maize',now);assert.equal(d.receivedRows,15);assert.equal(d.rejectedRows,14);assert.equal(d.rows.length,1);
 assert.throws(()=>parseMarketPrices({error:'Unavailable'},'KE','maize',now));
});
test('price latest series does not combine different packages or market variants',()=>{
 const input=[priceFixture({period_date:'2026-10-31',value:100}),priceFixture({value:150}),priceFixture({value:150}),priceFixture({unit:'1_kg',value:70}),priceFixture({fnid:'KE0000M013',market:'Other market',value:145})];
 const d=parseMarketPrices(input,'KE','maize',now);assert.equal(d.rows.length,3);assert.ok(d.rows.some(r=>r.packageUnit==='2_kg'&&r.price===150&&r.marketId==='KE0000M012'));assert.ok(d.rows.some(r=>r.packageUnit==='1_kg'&&r.price===70));
});
test('conflicting values for the latest observation are excluded, not averaged',()=>{
 const d=parseMarketPrices([priceFixture({value:150}),priceFixture({value:151})],'KE','maize',now);assert.equal(d.conflictingSeries,1);assert.equal(d.eligibleSeries,0);
 const e=parseMarketPrices([priceFixture({value:150}),priceFixture({value:151}),priceFixture({period_date:'2026-12-15',value:152})],'KE','maize',now);assert.equal(e.conflictingSeries,0);assert.equal(e.rows[0].price,152);
});
test('price results are bounded, deterministic and transparent about omitted series',()=>{
 const rows=Array.from({length:125},(_,i)=>priceFixture({fnid:'KE0000M'+String(i).padStart(3,'0')}));
 const d=parseMarketPrices(rows,'KE','maize',now),e=parseMarketPrices(rows.reverse(),'KE','maize',now);assert.equal(d.eligibleSeries,125);assert.equal(d.rows.length,120);assert.equal(d.truncated,true);assert.deepEqual(d,e);
});
test('market price API distinguishes unsupported, unavailable, empty, and valid without substitution',async()=>{
 let calls=[];const fetcher=async url=>{calls.push(url);return new Response(JSON.stringify([priceFixture()]))};
 let uncovered=await marketPrices('IN','maize',fetcher,now);assert.equal(uncovered.status,'not_covered');assert.equal(uncovered.source,null);assert.equal(calls.length,0);
 const valid=await marketPrices('KE','maize',fetcher,now);assert.equal(valid.status,'retrieved');assert.equal(valid.rows[0].currency,'KES');assert.match(valid.source.dataset,/fewsnet_staple_food/);assert.match(valid.source.terms,/attribution-policy/);assert.equal(calls.length,1);
 const empty=await marketPrices('NG','rice',async()=>new Response('[]'),now);assert.equal(empty.status,'no_records');assert.ok(empty.retrievedAt);assert.deepEqual(empty.rows,[]);
 const failed=await marketPrices('KE','maize',async()=>new Response('bad',{status:503}),now);assert.equal(failed.status,'unavailable');assert.equal(failed.retrievedAt,null);assert.deepEqual(failed.rows,[]);
 const big=await marketPrices('KE','bread',async()=>new Response('a'.repeat(1000001)),now);assert.equal(big.status,'unavailable');
});
test('price API validates request and declares source/date/unit schema',async()=>{
 for(const path of ['market-prices?country=bad&product=maize','market-prices?country=KE&product=__proto__'])assert.equal((await worker.fetch(req(path))).status,400);
 const uncovered=await worker.fetch(req('market-prices?country=IN&product=rice'));assert.equal(uncovered.status,200);assert.equal((await uncovered.json()).status,'not_covered');
 const c=await (await worker.fetch(req('catalog'))).json();assert.deepEqual(c.marketPrices.countries,Object.keys(priceMarkets));assert.deepEqual(c.marketPrices.products,priceProducts);
 assert.ok(openapi.paths['/api/v1/market-prices']);assert.equal(openapi.components.schemas.PriceObservation.properties.observationDate.format,'date');assert.equal(openapi.components.schemas.MarketPrices.properties.rows.maxItems,120);
 const {default:w}=await import('../dist/server/index.js');const page=await(await w.fetch(new Request('https://example.test/'))).text();assert.match(page,/Observed retail food prices/);assert.match(page,/id="priceBtn"/);
});

test('exact-series histories sort observations, deduplicate, retain raw market labels and do not fill gaps',()=>{
 const records=[priceFixture({period_date:'2026-12-20',value:170}),priceFixture({period_date:'2026-10-10',value:140,market:'Prior market label'}),priceFixture({period_date:'2026-10-10',value:140,market:'Prior market label'}),priceFixture({period_date:'2026-11-30',value:161}),priceFixture({period_date:'2026-12-05',unit:'1_kg',value:50}),priceFixture({period_date:'2026-11-15',product_source:'Imported',value:123})];
 const a=parseMarketPrices(records,'KE','maize',now);
 const main=a.rows.find(r=>r.packageUnit==='2_kg'&&r.productSource==='Local');
 assert.equal(a.rows.length,3);
 assert.deepEqual(main.observations.map(p=>[p.date,p.price]),[['2026-10-10',140],['2026-11-30',161],['2026-12-20',170]]);
 assert.equal(main.observations[0].market,'Prior market label');assert.equal(main.market,'Example market');
 assert.deepEqual(a,parseMarketPrices([...records].reverse(),'KE','maize',now));
});
test('older conflicting dates are excluded and disclosed while newest conflicting series stay suppressed',()=>{
 const r=parseMarketPrices([
 priceFixture({period_date:'2026-10-10',value:100}),priceFixture({period_date:'2026-10-10',value:101}),priceFixture({period_date:'2026-11-01',value:105}),priceFixture({period_date:'2026-12-10',value:110}),
 priceFixture({fnid:'KE0000M013',value:51}),priceFixture({fnid:'KE0000M013',value:52}),priceFixture({fnid:'KE0000M013',period_date:'2026-10-20',value:49})],'KE','maize',now);
 assert.equal(r.conflictingSeries,1);assert.equal(r.conflictingObservations,2);assert.equal(r.rows.length,1);
 assert.deepEqual(r.rows[0].conflictingDates,['2026-10-10']);assert.deepEqual(r.rows[0].observations.map(p=>p.date),['2026-11-01','2026-12-10']);
});
test('history limit is inherent to the 90-day inclusive window and latest observation agrees with its last point',()=>{
 const {from,through}=priceWindow(now);
 const records=Array.from({length:90},(_,i)=>priceFixture({period_date:new Date(Date.parse(from)+i*86400000).toISOString().slice(0,10),value:i+1}));
 const d=parseMarketPrices(records,'KE','maize',now);assert.equal(d.rows.length,1);assert.equal(d.rows[0].observations.length,90);
 assert.equal(d.rows[0].observations[0].date,from);assert.equal(d.rows[0].observations.at(-1).date,through);assert.equal(d.rows[0].price,d.rows[0].observations.at(-1).price);
});
test('history API schema declares chronological observations and conflict counters; bundled UI contains disclosure',async()=>{
 const schema=openapi.components.schemas.PriceObservation;assert.equal(schema.properties.observations.maxItems,90);assert.ok(schema.required.includes('observations'));assert.ok(schema.required.includes('conflictingDates'));assert.ok(openapi.components.schemas.MarketPrices.required.includes('conflictingObservations'));
 const empty=await marketPrices('KE','bread',async()=>new Response('[]'),now);assert.equal(empty.conflictingObservations,0);assert.deepEqual(empty.rows,[]);
 const {default:w}=await import('../dist/server/index.js');const app=await(await w.fetch(new Request('https://example.test/app.js'))).text();assert.match(app,/Reported history/);assert.match(app,/Missing dates are not estimated/);
});

test('independently verified price catalog exposes five markets and exactly ten approved product pairs',async()=>{
 const c=await (await worker.fetch(req('catalog'))).json();
 assert.equal(Object.keys(c.countries).length,31);assert.deepEqual(Object.keys(c.marketPrices.markets),['KE','NG','ET','SS','CD']);
 assert.deepEqual(Object.fromEntries(Object.entries(c.marketPrices.markets).map(([k,m])=>[k,m.products])),{KE:['maize','bread'],NG:['maize','rice','bread'],ET:['maize','rice'],SS:['maize'],CD:['maize','rice']});
 assert.deepEqual(Object.values(c.marketPrices.markets).map(m=>m.currency),['KES','NGN','ETB','SSP','CDF']);
 for(const geo of ['SS','AF','CN'])assert.equal((await worker.fetch(req('snapshot?mode=demo&country='+geo))).status,400);
});
test('unsupported country/product pairs return not_covered without fetching the provider',async()=>{
 let calls=0;const fetcher=async()=>{calls++;throw Error('must not fetch')};
 for(const [geo,p] of [['KE','rice'],['ET','bread'],['SS','rice'],['SS','bread'],['CD','bread'],['IN','maize']]){
  assert.throws(()=>priceURL(geo,p,now));const r=await marketPrices(geo,p,fetcher,now);assert.equal(r.status,'not_covered');assert.equal(r.source,null);assert.deepEqual(r.rows,[]);
  const route=await worker.fetch(req('market-prices?country='+geo+'&product='+p));assert.equal(route.status,200);assert.equal((await route.json()).status,'not_covered');
 }
 assert.equal(calls,0);
});
test('new FEWS NET price countries enforce correct local currency, exact source document, country and market code',()=>{
 for(const [geo,currency,document,unit] of [
 ['ET','ETB','Famine Early Warning Systems Network (FEWS NET), Ethiopia, Price (weekly)','kg'],
 ['SS','SSP','Famine Early Warning Systems Network (FEWS NET), South Sudan, Price','3.5_kg'],
 ['CD','CDF','Famine Early Warning Systems Network (FEWS NET), Democratic Republic of the Congo, Price (weekly)','kg']]){
  const fixture=priceFixture({country:priceMarkets[geo].name,fnid:geo+'0000M999',currency,source_document:document,unit,product:'Maize Grain (White)'});
  const wrong=[{...fixture,currency:'KES'},{...fixture,source_document:'Third-party source'},{...fixture,fnid:'KE0000M012'},{...fixture,country:'Kenya'},{...fixture,value:null}];
  const parsed=parseMarketPrices([fixture,...wrong],geo,'maize',now);assert.equal(parsed.rejectedRows,5);assert.equal(parsed.rows.length,1);assert.equal(parsed.rows[0].currency,currency);assert.equal(parsed.rows[0].packageUnit,unit);assert.equal(parsed.rows[0].sourceDocument,document);
 }
});
test('new price-only countries are valid on the independent API and OpenAPI schema includes all exact source currencies',async()=>{
 for(const [geo,product] of [['ET','rice'],['SS','maize'],['CD','rice']]){
  const m=priceMarkets[geo],row=priceFixture({country:m.name,fnid:geo+'0000M012',currency:m.currency,source_document:m.sourceDocument,product:product==='rice'?'Rice (Milled)':'Maize Grain (White)'});
  const result=await marketPrices(geo,product,async()=>new Response(JSON.stringify([row])),now);
  assert.equal(result.status,'retrieved');assert.equal(result.source.collectionFrequency,'Weekly');assert.equal(result.source.dataset,m.dataset);assert.equal(result.rows[0].observations.length,1);
 }
 const schema=openapi.components.schemas.PriceObservation;assert.deepEqual(schema.properties.currency.enum,['KES','NGN','ETB','SSP','CDF']);
 const route=openapi.paths['/api/v1/market-prices'].get.parameters[0].schema;for(const code of ['ET','SS','CD'])assert.ok(route.enum.includes(code));
 const {default:w}=await import('../dist/server/index.js');const page=await(await w.fetch(new Request('https://example.test/'))).text();assert.match(page,/id="priceCountry"/);assert.match(page,/independently of the consumer-interest map/);
});

import {annualProduction,productionCatalog} from '../src/server/index.js';
test('historical FAOSTAT snapshot includes exact 18 country, 3 crop, 5-year catalog independent of existing coverage',async()=>{
 const c=await (await worker.fetch(req('catalog'))).json();assert.deepEqual(c.production,productionCatalog);
 assert.equal(Object.keys(c.production.countries).length,18);assert.deepEqual(Object.keys(c.production.products),['maize','rice','wheat']);assert.deepEqual(c.production.years,[2020,2021,2022,2023,2024]);assert.equal(c.production.revisionDate,'2025-12-31');assert.equal(c.production.sourceAccessDate,'2026-12-30');assert.equal(Object.keys(c.countries).length,31);assert.equal(c.marketPrices.countries.length,5);
});
test('production retains exact official source quantities, reference period, actual release and license citation',()=>{
 const r=annualProduction('IN','rice');assert.equal(r.status,'reported');assert.equal(r.mode,'historical_snapshot');assert.equal(r.unit,'t');assert.equal(r.elementCode,'5510');
 assert.deepEqual(r.observations.at(-1),{year:2024,value:217867864.16,flag:'A',status:'reported',flagDescription:'Official figure'});assert.equal(r.source.revisionDate,'2025-12-31');assert.equal(r.source.sourceAccessDate,'2026-12-30');assert.match(r.source.citation,/FAO\. 2025.*30 December 2026.*CC-BY-4.0/);assert.match(r.source.archiveSha256,/^[a-f0-9]{64}$/);assert.match(r.scope,/not food availability/);
});
test('only official figures are published, nonofficial flags and missing source rows never substituted',()=>{
 let count={};
 for(const c of Object.keys(productionCatalog.countries))for(const p of Object.keys(productionCatalog.products)){
  const d=annualProduction(c,p);assert.deepEqual(d.observations.map(r=>r.year),productionCatalog.years);
  for(const r of d.observations){count[r.status]=(count[r.status]??0)+1;if(r.status==='reported'){assert.equal(r.flag,'A');assert.ok(Number.isFinite(r.value)&&r.value>=0)}else assert.equal(r.value,null)}
 }
 assert.deepEqual(count,{reported:206,not_in_source:25,withheld_non_official:39});
 const et=annualProduction('ET','maize');assert.equal(et.observations.at(-1).flag,'E');assert.equal(et.observations.at(-1).value,null);
 assert.equal(annualProduction('CD','wheat').status,'no_official_records');assert.ok(annualProduction('CD','wheat').observations.every(r=>r.flag==='X'));
 assert.ok(annualProduction('CA','rice').observations.every(r=>r.flag===null&&r.status==='not_in_source'));
});
test('annual production API distinguishes not-covered geography, absent source rows, and invalid queries',async()=>{
 for(const path of ['annual-production?country=__proto__&product=maize','annual-production?country=IN&product=toString'])assert.equal((await worker.fetch(req(path))).status,400);
 const uncovered=await(await worker.fetch(req('annual-production?country=DE&product=maize'))).json();assert.equal(uncovered.status,'not_covered');assert.deepEqual(uncovered.observations,[]);
 const withheld=await(await worker.fetch(req('annual-production?country=SS&product=maize'))).json();assert.equal(withheld.status,'reported');assert.equal(withheld.observations.at(-1).value,null);assert.equal(withheld.observations.at(-1).flag,'X');
});
test('actual bundled Worker serves independent production snapshot without remote fetch and declares API schema',async()=>{
 const {default:w}=await import('../dist/server/index.js');const original=globalThis.fetch;globalThis.fetch=async()=>{throw Error('No remote production request allowed')};
 try{const r=await w.fetch(req('annual-production?country=IN&product=rice'));assert.equal(r.status,200);assert.deepEqual(await r.json(),annualProduction('IN','rice'))}finally{globalThis.fetch=original}
 assert.ok(openapi.paths['/api/v1/annual-production']);assert.equal(openapi.components.schemas.AnnualProduction.properties.mode.const,'historical_snapshot');
 const page=await(await w.fetch(new Request('https://example.test/'))).text();assert.match(page,/HISTORICAL · NOT LIVE/);assert.match(page,/id="productionCountry"/);
});

import {crossEvidence,commodityMatch,evidenceCatalog,evidenceCSV} from '../src/server/index.js';
import {safeCSVCell} from '../src/public/evidence-csv.js';
test('trade and food reference years require actual nonfuture annual year strings',()=>{
 const rec=bank[1][0];for(const date of ['0000','9999',2025,'1959']){
  assert.throws(()=>parseTrade([{},[{...rec,date}]],'IN',now));
  assert.throws(()=>parseFood([{},[{countryiso3code:'IND',indicator:{id:'SN.ITK.DEFC.ZS'},date,value:8}]],'IN','SN.ITK.DEFC.ZS',now));
 }
 const zero=parseTrade([{},[{...rec,date:'2025',value:0}]],'IN',now);assert.equal(zero.value,0);
});
test('shared CSV formula mitigation handles fullwidth prefixes and tab/newline at start',()=>{
 for(const value of ['=1','＋1','＝1','－1','＠SUM(1)','  +1','\ttext','\rtext','\ntext']){
  assert.equal(safeCSVCell(value),"\"'"+value.replaceAll('"','""')+"\"");
  assert.ok(csv({mode:'live',rows:[{country:'IN',title:value,categories:[],observedAt:'2026-12-30',traffic:null,signal:'search_interest',classification:'test'}]}).includes(safeCSVCell(value)));
 }
 assert.equal(safeCSVCell('normal, "quoted"'),'"normal, ""quoted"""');
});
test('commodity lexical matcher recognizes words without substring false positives',()=>{
 assert.ok(commodityMatch('Maize crop','maize'));assert.ok(commodityMatch('corn prices','maize'));assert.ok(commodityMatch('rice recipe','rice'));
 assert.equal(commodityMatch('price forecast','rice'),false);assert.equal(commodityMatch('cornwall weather','maize'),false);assert.equal(commodityMatch('bread','wheat'),false);
 assert.deepEqual(classify('rice crop'),['food']);
});
const sectionOf=(d,id)=>d.sections.find(s=>s.id===id);
test('independent evidence preserves original units, statuses, reference periods, source access and exact licensed source',async()=>{
 const p=await marketPrices('KE','maize',async()=>new Response(JSON.stringify([priceFixture({period_date:'2026-10-31',value:150})])),now);
 const snapshot={rows:[{title:'Maize recipes',traffic:'1,000+',observedAt:'2026-12-28T11:00:00Z'},{title:'rice recipe',traffic:'200+',observedAt:'2026-12-30T11:00:00Z'}],trade:{indicator:'Merchandise imports — all goods',unit:'current USD',year:'2025',value:1234},sources:[{id:'google',status:'retrieved',url:'https://trends.google.com/trending/rss?geo=KE',retrievedAt:'2026-12-30T12:00:00Z',note:'Feed sample'},{id:'bank',status:'retrieved',url:'https://api.worldbank.org/example',retrievedAt:'2026-12-30T12:00:00Z',note:'All goods'}]};
 const food={indicators:[{label:'Prevalence of undernourishment',value:12,unit:'% of population',year:'2024',retrievedAt:'2026-12-30T12:00:00Z',status:'retrieved',provider:'FAO via WDI',source:'https://data.worldbank.org/indicator/SN.ITK.DEFC.ZS',license:'CC BY 4.0',description:'Annual estimate'},{label:'Food insecurity',value:null,unit:'% of population',year:null,retrievedAt:null,status:'unavailable',provider:'FAO via WDI',source:'https://data.worldbank.org/indicator/SN.ITK.MSFI.ZS',license:'CC BY 4.0',description:'Annual estimate'}]};
 const d=await crossEvidence('KE','maize',{snapshot:async()=>snapshot,prices:async()=>p,food:async()=>food,production:annualProduction},now);
 assert.deepEqual(d.sections.map(s=>s.id),['search','retail','wfp','production','wasde','fbs','trade','food']);assert.match(d.scope,/No conversion/);
 const search=sectionOf(d,'search');assert.equal(search.status,'older_observations');assert.equal(search.records.length,1);assert.equal(search.records[0].value,'1,000+');assert.equal(search.records[0].referenceAgeDays,2);
 const retail=sectionOf(d,'retail');assert.equal(retail.records[0].value,150);assert.equal(retail.records[0].unit,'KES per 2_kg');assert.equal(retail.records[0].sourceDocument,priceMarkets.KE.sourceDocument);assert.equal(retail.records[0].marketId,'KE0000M012');assert.match(retail.records[0].license,/CC BY/);
 const production=sectionOf(d,'production');assert.equal(production.records.length,5);assert.equal(production.records[0].unit,'t');assert.equal(production.records[0].sourceRevisionDate,'2025-12-31');
 assert.match(sectionOf(d,'trade').records[0].commodityScope,/All goods/);assert.equal(sectionOf(d,'trade').records[0].unit,'current USD');assert.equal(sectionOf(d,'food').status,'partial');assert.equal(sectionOf(d,'food').records[1].value,null);
});
test('price-only country requests only licensed retail and annual snapshot; failures do not trigger unrelated sources',async()=>{
 let calls=[];const d=await crossEvidence('SS','maize',{snapshot:()=>{calls.push('snapshot');throw Error('wrong')},prices:()=>{calls.push('prices');throw Error('unavailable')},food:()=>{calls.push('food');throw Error('wrong')},production:(...args)=>{calls.push('production');return annualProduction(...args)}},now);
 assert.deepEqual(calls,['prices','production']);assert.equal(sectionOf(d,'search').status,'not_covered');assert.equal(sectionOf(d,'retail').status,'unavailable');assert.equal(sectionOf(d,'trade').status,'historical_reported');assert.equal(sectionOf(d,'food').status,'historical_reported');assert.equal(sectionOf(d,'production').records.at(-1).flag,'X');
});
test('uncovered product pairs never fetch irrelevant providers; unavailable source results are not substituted',async()=>{
 let calls=[];const d=await crossEvidence('IN','bread',{snapshot:()=>{calls.push('snapshot');throw Error('provider error')},prices:()=>{calls.push('prices');throw Error('wrong')},food:()=>{calls.push('food');throw Error('provider error')},production:()=>{calls.push('production');throw Error('wrong')}},now);
 assert.deepEqual(calls,['snapshot','food']);assert.deepEqual(d.sections.map(s=>s.status),['unavailable','not_covered','not_covered','not_covered','not_covered','not_covered','unavailable','unavailable']);
 const csvText=evidenceCSV(d);assert.equal(csvText.trim().split('\r\n').length,9);assert.match(csvText,/No observation row/);assert.match(csvText,/"not_covered"/);
});
test('evidence routes validate parameters, expose real bundle, export status-only rows and catalog schema',async()=>{
 for(const path of ['evidence?country=__proto__&commodity=rice','evidence.csv?country=IN&commodity=invalid'])assert.equal((await worker.fetch(req(path))).status,400);
 const cat=await(await worker.fetch(req('catalog'))).json();assert.deepEqual(cat.evidence,evidenceCatalog);assert.equal(Object.keys(cat.evidence.countries).length,218);
 const {default:w}=await import('../dist/server/index.js');const old=globalThis.fetch;let calls=[];
 globalThis.fetch=async url=>{calls.push(String(url));return new Response('[]')};
 try{
  const response=await w.fetch(req('evidence?country=SS&commodity=wheat'));assert.equal(response.status,200);const data=await response.json();assert.equal(data.sections.length,8);assert.equal(sectionOf(data,'retail').status,'not_covered');assert.equal(sectionOf(data,'production').records.length,5);assert.deepEqual(calls,[]);
  const c=await w.fetch(req('evidence.csv?country=SS&commodity=wheat'));assert.equal(c.status,200);assert.match(c.headers.get('content-type'),/text\/csv/);assert.match(await c.text(),/"not_covered"/);
 }finally{globalThis.fetch=old}
 assert.ok(openapi.paths['/api/v1/evidence']);assert.ok(openapi.paths['/api/v1/evidence.csv']);assert.equal(openapi.components.schemas.CrossEvidence.properties.sections.maxItems,8);
 const page=await(await w.fetch(new Request('https://example.test/'))).text();assert.match(page,/Country & commodity evidence explorer/);assert.match(page,/id="evidenceCSV"/);
 assert.equal((await w.fetch(new Request('https://example.test/evidence-csv.js'))).status,200);
});

import wfpSnapshot from '../data/wfp-prices-2026-12.json' with {type:'json'};
import wasdeSnapshot from '../data/wasde-2026-12.json' with {type:'json'};
import {wfpPrices,wasdeBalances,wfpCatalog,wasdeCatalog,supportedWFPPair,supportedWASDEPair} from '../src/server/index.js';
test('WFP exact country/product snapshot preserves all 659 original native retail price observations without conversion',()=>{
 let total=0,series=0;
 for(const [c,p,count,groups] of [['BD','rice',163,55],['BD','wheat_flour',271,93],['NP','rice',150,50],['NP','wheat_flour',75,25]]){
  const data=wfpPrices(c,p,now);assert.equal(data.status,'reported');assert.equal(data.mode,'historical_snapshot');assert.equal(data.sourceObservationCount,count);assert.equal(data.rows.length,groups);assert.deepEqual(data.window,{from:'2026-08-18',through:'2026-11-15'});assert.equal(data.source.license,'CC BY 3.0 IGO');assert.equal(data.source.archiveSha256,wfpSnapshot.countries[c].sha256);
  const raw=wfpSnapshot.countries[c].rows.filter(r=>r.productFamily===(p==='rice'?'rice':'wheat'));
  const flattened=data.rows.flatMap(r=>r.observations.map(o=>JSON.stringify([r.marketId,r.productCode,r.product,r.currency,r.packageUnit,o.date,o.sourcePrice,o.market,o.region,o.district]))).sort();
  const expected=raw.map(r=>JSON.stringify([r.market_id,r.commodity_id,r.commodity,r.currency,r.unit,r.date,r.price,r.market,r.admin1,r.admin2])).sort();
  assert.deepEqual(flattened,expected);
  for(const row of data.rows){assert.equal(row.packageUnit,'KG');assert.equal(row.priceFlag,'actual');assert.equal(row.priceType,'Retail');assert.equal(row.currency,c==='BD'?'BDT':'NPR');assert.equal(row.sourcePrice,row.observations.at(-1).sourcePrice);assert.equal(row.price,Number(row.sourcePrice));assert.ok(!Object.hasOwn(row,'usdprice'))}
  assert.ok(data.rows.every(r=>p==='rice'?r.product.startsWith('Rice ('):r.product==='Wheat flour'));
  total+=count;series+=groups;
 }
 assert.equal(total,659);assert.equal(series,223);
});
test('WFP explicitly distinguishes wheat flour, rice subtypes, fixed release date and older threshold',()=>{
 assert.equal(supportedWFPPair('BD','wheat'),false);assert.equal(supportedWFPPair('NP','wheat_flour'),true);
 assert.equal(wfpPrices('IN','rice',now).status,'not_covered');assert.equal(wfpPrices('BD','wheat',now).status,'not_covered');
 const future=wfpPrices('NP','rice',Date.parse('2027-02-15T00:00:00Z'));assert.ok(future.rows.every(r=>r.status==='older_than_snapshot_threshold'));assert.deepEqual(future.window,{from:'2026-08-18',through:'2026-11-15'});
 assert.deepEqual([...new Set(future.rows.map(r=>r.product))].sort(),['Rice (coarse)','Rice (medium grain)']);
});
test('WASDE exact five source dimensions and all 468 original metrics are preserved across 78 balances',()=>{
 let count=0,metrics=0;
 for(const [geo,m] of Object.entries(wasdeCatalog.countries))for(const p of m.products){
  const d=wasdeBalances(geo,p);assert.equal(d.status,'reported');assert.equal(d.mode,'historical_report_vintage');assert.equal(d.source.releaseDate,'2026-12-10');assert.equal(d.source.sourceAccessDate,'2026-12-30T19:22:37Z');
  assert.deepEqual(d.records.map(r=>r.marketYear),['2024/25','2025/26','2026/27']);assert.deepEqual(d.records.map(r=>r.projEstFlag),['','Est.','Proj.']);assert.deepEqual(d.records.map(r=>r.periodStatus),['unflagged','estimate','projection']);
  const exact=wasdeSnapshot.records.filter(r=>r.countryCode===geo&&r.commodity===({maize:'Corn',rice:'Rice',wheat:'Wheat'}[p]));
  assert.deepEqual(d.records,exact);assert.ok(d.records.every(r=>r.reportTitle.includes(p==='rice'?'Milled Basis':p==='maize'?'Corn':'Wheat')&&r.unit==='Million Metric Tons'&&Object.keys(r.metrics).length===6));
  count+=d.records.length;metrics+=d.records.reduce((n,r)=>n+Object.keys(r.metrics).length,0);
 }
 assert.equal(Object.keys(wasdeCatalog.countries).length,15);assert.equal(count,78);assert.equal(metrics,468);
 const rice=wasdeBalances('IN','rice').records.at(-1);assert.equal(rice.metrics.production.sourceValue,'144.00');assert.equal(rice.metrics.imports.value,0);assert.equal(rice.metrics.imports.sourceValue,'.00');assert.equal(rice.projEstFlag,'Proj.');
 assert.equal(supportedWASDEPair('IN','maize'),false);assert.equal(wasdeBalances('IN','maize').status,'not_covered');assert.throws(()=>wasdeBalances('IN','wheat_flour'));
});
test('cross-source evidence keeps frozen WFP flour independent from grain production and balances',async()=>{
 let calls=[];const fail=()=>{calls.push('remote');throw Error('should not request')};
 const d=await crossEvidence('BD','wheat_flour',{snapshot:fail,prices:fail,food:fail,production:fail},now);
 assert.deepEqual(calls,['remote']);assert.equal(d.sections.length,8);assert.equal(sectionOf(d,'wfp').status,'historical_reported');assert.equal(sectionOf(d,'wfp').records.length,93);assert.ok(sectionOf(d,'wfp').records.every(r=>r.label==='Wheat flour'&&r.unit==='BDT per KG'&&r.flag==='actual'&&r.sourceValue!==null));assert.equal(sectionOf(d,'production').status,'not_covered');assert.equal(sectionOf(d,'wasde').status,'not_covered');assert.equal(sectionOf(d,'retail').status,'not_covered');
 const grain=await crossEvidence('BD','wheat',{snapshot:fail,prices:fail,food:fail,production:fail},now);assert.equal(sectionOf(grain,'wfp').status,'not_covered');assert.deepEqual(calls,['remote','remote']);assert.equal(commodityMatch('wheat flour price','wheat'),false);assert.equal(commodityMatch('wheat flour price','wheat_flour'),true);
});
test('cross-source evidence never merges paddy annual production and milled rice marketing-year projection',async()=>{
 const fail=async()=>{throw Error('provider unavailable')};
 const d=await crossEvidence('IN','rice',{snapshot:fail,prices:fail,food:fail,production:annualProduction},now);
 const p=sectionOf(d,'production'),w=sectionOf(d,'wasde');assert.equal(p.records.length,5);assert.equal(w.records.length,18);assert.ok(p.records.every(r=>r.unit==='t'&&r.note.includes('paddy basis')));assert.ok(w.records.every(r=>r.unit==='Million Metric Tons'&&r.note.includes('Milled basis.')));
 const projected=w.records.find(r=>r.referencePeriod==='2026/27'&&r.label==='Production');assert.equal(projected.status,'projection');assert.equal(projected.sourceValue,'144.00');assert.equal(projected.value,144);assert.equal(projected.flag,'Proj.');assert.equal(projected.sourceRevisionDate,'2026-12-10');assert.equal(projected.accessedAt,'2026-12-30T19:22:37Z');
 const unflagged=w.records.find(r=>r.referencePeriod==='2024/25');assert.equal(unflagged.flag,'');assert.equal(unflagged.status,'unflagged');
 const exported=evidenceCSV(d);assert.match(exported,/"144.00"/);assert.match(exported,/"projection"/);assert.match(exported,/"Million Metric Tons"/);
});
test('new static APIs, integrated browser asset and OpenAPI expose exact distinct historical coverage without remote requests',async()=>{
 const {default:w}=await import('../dist/server/index.js');const old=globalThis.fetch;let calls=[];
 globalThis.fetch=async url=>{calls.push(String(url));throw Error('unexpected external request')};
 try{
  for(const [route,expected] of [['wfp-prices?country=BD&product=rice','reported'],['wfp-prices?country=NP&product=wheat_flour','reported'],['wfp-prices?country=IN&product=rice','not_covered'],['wasde?country=IN&product=rice','reported'],['wasde?country=IN&product=maize','not_covered']]){
   const r=await w.fetch(req(route));assert.equal(r.status,200);assert.equal((await r.json()).status,expected);
  }
  const r=await w.fetch(req('evidence?country=NP&commodity=rice'));assert.equal(r.status,200);assert.equal(sectionOf(await r.json(),'wfp').records.length,50);assert.deepEqual(calls,['https://trends.google.com/trending/rss?geo=NP']);
  for(const route of ['wfp-prices?country=__proto__&product=rice','wfp-prices?country=BD&product=invalid','wasde?country=IN&product=wheat_flour'])assert.equal((await w.fetch(req(route))).status,400);
 }finally{globalThis.fetch=old}
 const cat=await(await w.fetch(req('catalog'))).json();assert.deepEqual(cat.wfp,wfpCatalog);assert.deepEqual(cat.wasde,wasdeCatalog);assert.equal(Object.keys(cat.evidence.countries).length,218);assert.equal(cat.marketPrices.countries.length,5);
 assert.ok(openapi.paths['/api/v1/wfp-prices']);assert.ok(openapi.paths['/api/v1/wasde']);assert.equal(openapi.components.schemas.CrossEvidence.properties.sections.maxItems,8);
 const page=await(await w.fetch(new Request('https://example.test/'))).text();assert.match(page,/id="wfpCountry"/);assert.match(page,/id="wasdeCountry"/);assert.match(page,/ESTIMATES \/ PROJECTIONS/);
});

test('Afghanistan exact 201 actual retail rows preserve stale reference date, subtype, region and individual retrieval time',()=>{
 const source=wfpSnapshot.countries.AF;
 const mapping={rice:['145','247'],wheat:['84'],wheat_flour:['178','800'],bread:['55']};
 let count=0;
 for(const [product,ids] of Object.entries(mapping)){
  const data=wfpPrices('AF',product,now);
  const exact=source.rows.filter(r=>ids.includes(r.commodity_id));
  const tuples=data.rows.flatMap(r=>r.observations.map(o=>JSON.stringify([r.marketId,r.productCode,r.product,r.currency,r.packageUnit,o.date,o.sourcePrice,o.market,o.region,o.district]))).sort();
  const expected=exact.map(r=>JSON.stringify([r.market_id,r.commodity_id,r.commodity,r.currency,r.unit,r.date,r.price,r.market,r.admin1,r.admin2])).sort();
  assert.deepEqual(tuples,expected);count+=data.sourceObservationCount;
  assert.equal(data.source.sourceAccessDate,source.retrievedAt);
  assert.deepEqual(data.window,{from:'2026-02-15',through:'2026-05-15'});
  assert.ok(data.rows.every(r=>r.currency==='AFN'&&r.packageUnit==='KG'&&r.observationDate==='2026-05-15'&&r.status==='older_than_snapshot_threshold'&&r.referenceAgeDays===229&&r.productCode!=='58'));
  assert.equal(new Set(data.rows.map(r=>r.region)).size,product==='wheat'?31:34);
 }
 assert.equal(count,201);
 assert.deepEqual(wfpCatalog.countries.AF.products,['rice','wheat_flour','wheat','bread']);
 assert.notEqual(wfpCatalog.countries.AF.sourceAccessDate,wfpCatalog.countries.BD.sourceAccessDate);
 assert.equal(wfpPrices('BD','wheat',now).status,'not_covered');
 assert.equal(wfpPrices('NP','bread',now).status,'not_covered');
});
test('AF evidence does not query unconfigured consumer or FEWS services and never maps historical price to provincial total',async()=>{
 const old=globalThis.fetch;let calls=[];
 globalThis.fetch=async url=>{calls.push(String(url));throw Error('unexpected external request')};
 try{
  const r=await worker.fetch(req('evidence?country=AF&commodity=wheat'));assert.equal(r.status,200);
  const data=await r.json();const section=sectionOf(data,'wfp');
  assert.equal(section.status,'older_observations');assert.equal(section.records.length,31);assert.ok(section.records.every(x=>x.flag==='actual'&&x.productCode==='84'&&x.referencePeriod==='2026-05-15'&&x.unit==='AFN per KG'));
  assert.equal(sectionOf(data,'search').status,'not_covered');assert.deepEqual(calls,[]);
 }finally{globalThis.fetch=old}
});
