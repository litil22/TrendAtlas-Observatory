import test from 'node:test';
import assert from 'node:assert/strict';
import {classify,parseRSS,live,csv} from '../src/server/index.js';
const cases=[
 ['चावल और गेहूँ की कीमत',['food']],
 ['बासमती चावल की कीमत',['food']],
 ['गेहूं का आटा और दाल',['food']],
 ['मक्के की रोटी की रेसिपी',['food']],
 ['कुर्ती और दुपट्टा',['apparel']],
 ['सलवार कमीज़ और लहंगा',['apparel']],
 ['टी-शर्ट और स्वेटर',['apparel']],
 ['जूतों की सेल और चप्पलें',['footwear']],
 ['स्नीकर्स और स्पोर्ट्स शूज़',['footwear']],
 ['कुर्ती / जूतों - चावल',['apparel','footwear','food']],
 ['स्\u200dनीकर्स',['footwear']],
 ['कमीज़ की नई डिजाइन',['apparel']],
 ['कमीज़ की नई डिजाइन',['apparel']],
 ['स्\u200cनीकर्स',['footwear']],
 ['खाना\u00a0बनाने की विधि',['food']],
 ['ＳＨＯＥＳ / चावल',['footwear','food']],
 ['खाना बनाने की विधि',['food']]
];
for(const [title,expected] of cases)test('Hindi phrase: '+title,()=>assert.deepEqual(classify(title),expected));
const negatives=['दिमाग खाना','मक्का शहर','चावला','दालचीनी','चायनीज़','जूतेवाला','कपड़ेवाला','जूते123','जूते_ऑफर','जूतेsale','shirtक','coffee123','अक्षरजूता','जूते\u200dवाला','जूते\u093c','खाना','अस्पताल क्रिकेट मैच'];
for(const title of negatives)test('No ambiguous substring: '+title,()=>assert.deepEqual(classify(title),[]));
test('Non-Hindi unsegmented-language behavior deliberately unchanged',()=>{
 assert.deepEqual(classify('新しい靴特集'),['footwear']);assert.deepEqual(classify('เสื้อใหม่'),['apparel']);
 assert.deepEqual(classify('móveis'),['home']);assert.deepEqual(classify(null),[]);
});
test('RSS and live/export preserve exact title, observed time, traffic bucket and source identity',async()=>{
 const raw='स्\u200dनीकर्स &amp; गेहूँ';const title='स्\u200dनीकर्स & गेहूँ';
 const rss='<rss><channel><link>https://trends.google.com/trending/rss?geo=IN</link><item><title>'+raw+'</title><ht:approx_traffic>1,000+</ht:approx_traffic><pubDate>Wed, 30 Dec 2026 11:00:00 GMT</pubDate></item><item><title>चावला</title><pubDate>Wed, 30 Dec 2026 11:00:00 GMT</pubDate></item></channel></rss>';
 const at=Date.parse('2026-12-30T12:00:00Z');const parsed=parseRSS(rss,'IN',at);
 assert.equal(parsed.total,2);assert.deepEqual(parsed.rows,[{country:'IN',title,categories:['footwear','food'],observedAt:'2026-12-30T11:00:00.000Z',traffic:'1,000+',signal:'search_interest',classification:'keyword match (not publisher category)'}]);
 const snapshot=await live('IN',async url=>url.startsWith('https://trends.google.com/')?new Response(rss):new Response('',{status:503}),at);
 assert.deepEqual(snapshot.rows,parsed.rows);assert.equal(snapshot.sources[0].url,'https://trends.google.com/trending/rss?geo=IN');assert.equal(snapshot.sources[0].status,'retrieved');assert.match(csv(snapshot),new RegExp(title));
});
