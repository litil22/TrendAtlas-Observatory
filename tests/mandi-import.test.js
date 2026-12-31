import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMandi,mandiSelection} from '../src/public/mandi-import.js';
import worker from '../dist/server/index.js';
const header='State,District,Market,Commodity,Variety,Grade,Arrival_Date,Min_x0020_Price,Max_x0020_Price,Modal_x0020_Price';
const row='Example State,Example District,"Sample, Market",Maize,Local,FAQ,31/12/2026,2000,2400,2200';
const csv=(...rows)=>[header,...rows].join('\r\n');
test('official header, BOM, quoted comma, exact fields and decimal values',()=>{
 const r=parseMandi('\uFEFF'+csv(row))[0];assert.deepEqual(r,{state:'Example State',district:'Example District',market:'Sample, Market',commodity:'Maize',variety:'Local',grade:'FAQ',date:'2026-12-31',min:'2000',max:'2400',modal:'2200',currency:'INR',unit:'quintal',priceType:'Wholesale'});
 assert.equal(parseMandi(csv(row.replace('2200','2200.50')))[0].modal,'2200.50');
});
test('selection composes without aggregating or normalizing different varieties',()=>{
 const rows=parseMandi(csv(row,row.replace('Example State','Second State').replace('Maize','Paddy(Common)').replace('Local','Dhan')));
 assert.equal(mandiSelection(rows,'','').length,2);assert.equal(mandiSelection(rows,'Second State','Paddy(Common)').length,1);assert.equal(mandiSelection(rows,'Example State','Paddy(Common)').length,0);
});
test('rejects duplicate, non-grain, invalid date, missing field and out of order or negative prices',()=>{
 for(const invalid of [csv(row,row),csv(row.replace('Maize','Orange')),csv(row.replace('31/12/2026','31/02/2026')),csv(row.replace(',FAQ,',',,')),csv(row.replace('2200','2500')),csv(row.replace('2000','-1')),csv(row.replace('2200','NaN')),csv(row.replace('2200','')),csv(row.replace('"Sample, Market"','"Sample, Market"x')),csv(row.replace('Local','"unclosed'))])assert.throws(()=>parseMandi(invalid));
});
test('bounds and explicit header; no silent partial results',()=>{assert.throws(()=>parseMandi('x'.repeat(500001)));assert.throws(()=>parseMandi(header));assert.throws(()=>parseMandi(csv(row).replace('Modal_x0020_Price','Unknown')));assert.throws(()=>parseMandi(csv(row,row.replace('Maize','Banana'))));});
test('worker serves local import UI and script without claiming endpoint or data',async()=>{
 const page=await(await worker.fetch(new Request('https://site.test/'))).text();assert.match(page,/id="mandiPanel"/);assert.match(page,/No verified automatic feed is connected/);assert.match(page,/Government Open Data License/);
 const r=await worker.fetch(new Request('https://site.test/mandi-import.js'));assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/javascript/);
 assert.equal((await worker.fetch(new Request('https://site.test/api/v1/mandi-prices'))).status,404);
});
