import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import data from '../data/world-pop-food.json' with {type:'json'};
import {birthProjectionAt,validWorldData} from '../src/public/world-pop-food.js';
import worker from '../dist/server/index.js';
import {openapi} from '../src/server/index.js';
test('Pinned independent world aggregate values, source flags and overlapping years',()=>{
 assert.equal(createHash('sha256').update(readFileSync(new URL('../data/world-pop-food.json',import.meta.url))).digest('hex'),'26ee9e0170fd30eed08c62ee2422a5b969961b314ccf6dc31e3b4f2b571eb140');
 assert.equal(validWorldData(data),true);assert.equal(data.populationRows.length,151);
 assert.equal(data.comparisonRows[0].populationIndex2010,100);assert.equal(data.comparisonRows[0].foodEnergyIndex2010,100);
 const last=data.comparisonRows.at(-1);assert.equal(last.year,2024);assert.equal(last.populationIndex2010,116.238734);assert.equal(last.foodEnergyIndex2010,125.122425);assert.equal(last.populationStatus,'medium_projection');assert.equal(last.foodPerCapitaKcalDay,3024.16);assert.equal(last.foodEnergyMillionKcalSourceExact,'8977034030.110001');
 assert.ok(data.comparisonRows.every(r=>r.year<=2024&&r.foodSourceFlag==='E'));
 assert.equal(validWorldData({...data,comparisonRows:[]}),false);
});
test('Modeled UTC annual birth counter uses exact calendar elapsed, not external events',()=>{
 const a=birthProjectionAt(data,Date.UTC(2026,0,1));assert.equal(a.estimatedElapsed,0);assert.equal(a.annualBirths,132503469);assert.equal(a.daysInYear,365);assert.equal(a.averagePerSecond.toFixed(2),'4.20');
 const mid=birthProjectionAt(data,Date.UTC(2026,0,1)+365*86400000/2);assert.equal(mid.estimatedElapsed,66251734);
 assert.equal(birthProjectionAt(data,Date.UTC(2027,0,1)).estimatedElapsed,0);assert.equal(birthProjectionAt(data,Date.UTC(2027,0,1)).annualBirths,132590971);
 assert.equal(birthProjectionAt(data,Date.UTC(2028,0,1)).daysInYear,366);
 assert.equal(birthProjectionAt(data,Date.UTC(2023,0,1)),null);assert.equal(birthProjectionAt(data,Date.UTC(2101,0,1)),null);assert.equal(birthProjectionAt(data,NaN),null);
});
test('Static world API and independent comparison chart assets, no provider call',async()=>{
 const r=await worker.fetch(new Request('https://site.test/api/v1/world-pop-food'));assert.equal(r.status,200);assert.deepEqual(await r.json(),data);assert.ok(openapi.paths['/api/v1/world-pop-food']);
 for(const path of ['/world-pop-food.css','/world-pop-food.js'])assert.equal((await worker.fetch(new Request('https://site.test'+path))).status,200);
 const page=await(await worker.fetch(new Request('https://site.test/'))).text();assert.match(page,/not live reported births/);assert.match(page,/Historical estimate is static/);assert.match(page,/2010 = 100/);assert.match(page,/id="auto" type="checkbox" checked/);assert.ok(page.indexOf('id="worldPopFoodPanel"')>page.indexOf('id="globalPanel"'));
});
