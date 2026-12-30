import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {worldMapData,mapMetadata,otherMapUnits} from '../src/public/world-map-data.js';
import {mapCountries,countryName,describeCountry,configuredCoverage} from '../src/public/world-map.js';
import {subdivisionNames,subdivisionMetadata} from '../src/public/world-map-subdivisions.js';

test('all 249 ISO alpha2 entries uniquely selectable and named',()=>{
 const codes=readFileSync(new URL('../data/iso-alpha2.txt',import.meta.url),'utf8').trim().split(/\s+/);
 assert.equal(codes.length,249);
 assert.deepEqual(Object.keys(worldMapData),codes);
 assert.equal(mapCountries.length,249);assert.equal(new Set(mapCountries.map(c=>c.code)).size,249);
 assert.ok(mapCountries.every(c=>typeof c.name==='string'&&c.name.length>2&&c.name!==c.code));
 assert.equal(countryName('IN'),'India');assert.equal(countryName('GB'),'United Kingdom');assert.equal(countryName('BV'),'Bouvet Island');
 assert.equal(countryName('XK'),null);
});
test('geometry and point-only coverage explicitly accounted for',()=>{
 assert.equal(mapCountries.filter(c=>c.geometry==='polygon').length,244);
 assert.deepEqual(mapCountries.filter(c=>c.geometry==='representative-point').map(x=>x.code).sort(),['GI','TV','VA']);
 assert.deepEqual(mapCountries.filter(c=>c.geometry==='selector-only').map(x=>x.code).sort(),['BV','UM']);
 assert.equal(mapMetadata.mappedCount,247);assert.equal(otherMapUnits.length,4);
});
test('projected paths and points bounded, no zero-length shapes, asset size < 350 KB',()=>{
 for(const {paths,points} of Object.values(worldMapData)){
  for(const p of paths){assert.match(p,/^M(?:[\d., ]+Z(?:M|$))+$/);for(const xy of p.matchAll(/([\d.]+),([\d.]+)/g))assert.ok(Number(xy[1])>=0&&Number(xy[1])<=1000&&Number(xy[2])>=0&&Number(xy[2])<=500)}
  for(const [x,y] of points)assert.ok(x>=0&&x<=1000&&y>=0&&y<=500)
 }
 assert.ok(readFileSync(new URL('../src/public/world-map-data.js',import.meta.url)).length<350000);
});
test('configuration coverage distinct from selectable map geometry, no prototype or unknown codes',()=>{
 const catalog={countries:{IN:[]},marketPrices:{markets:{KE:{}}},production:{countries:{IN:{}}},wfp:{countries:{BD:{}}},wasde:{countries:{US:{}}}};
 assert.equal(describeCountry(catalog,'IN').coverage,'configured');assert.equal(configuredCoverage(catalog,'IN').length,2);
 assert.equal(describeCountry(catalog,'KE').coverage,'configured');assert.equal(describeCountry(catalog,'BD').sources[0],'WFP historical price snapshot');assert.equal(describeCountry(catalog,'US').sources[0],'USDA supply and use snapshot');
 assert.deepEqual(describeCountry(catalog,'BV'),{code:'BV',name:'Bouvet Island',geometry:'selector-only',sources:[],coverage:'unavailable'});
 assert.equal(describeCountry(catalog,'FR').sources.length,0);assert.equal(describeCountry(catalog,'__proto__'),null);
});
test('name-only subdivision inventory retains identifiers without geographic coordinates',()=>{
 assert.equal(Object.keys(subdivisionNames).length,200);
 assert.equal(subdivisionMetadata.count,5046);assert.equal(Object.values(subdivisionNames).flat().length,5046);
 assert.ok(subdivisionNames.IN.some(([c,n,t])=>c==='IN-UP'&&t==='State'&&n.includes('Uttar')));
 assert.ok(Object.values(subdivisionNames).flat().every(r=>r.length===4&&r[0].includes('-')&&typeof r[1]==='string'));
});

test('built worker serves all global map assets and preserves API coverage bounds',async()=>{
 const {default:worker}=await import('../dist/server/index.js');
 const request=path=>worker.fetch(new Request('https://example.test/'+path));
 for(const path of ['world-map.js','world-map-data.js','world-map-subdivisions.js','world-map.css'])assert.equal((await request(path)).status,200);
 assert.equal((await request('api/v1/snapshot?country=BV&mode=live')).status,400);
 assert.equal((await request('api/v1/evidence?country=BV&commodity=rice')).status,400);
 const page=await (await request('')).text();assert.match(page,/id="globalMapRoot"/);assert.match(page,/249 selectable ISO areas/);assert.match(page,/LGPL-2.1-or-later/);
});
