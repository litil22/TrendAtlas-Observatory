import os,subprocess,time,urllib.request,json
from playwright.sync_api import sync_playwright,expect
port=18897;base=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','server.mjs'],env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
errors=[];external=[]
try:
 for i in range(40):
  try:urllib.request.urlopen(base,timeout=1).read();break
  except OSError:time.sleep(.15)
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),headless=True,chromium_sandbox=True)
  for width in [320,360,390,768,1024,1280]:
   mobile=width<=390;ctx=b.new_context(viewport={'width':width,'height':850},has_touch=mobile,is_mobile=mobile,reduced_motion='reduce');p=ctx.new_page();requests=[]
   p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda q:requests.append(q.url))
   def route(r):
    u=r.request.url
    if not u.startswith(base+'/'):external.append(u);r.abort();return
    if '/api/v1/snapshot?' in u and 'mode=live' in u:
     from urllib.parse import parse_qs,urlsplit
     country=parse_qs(urlsplit(u).query)['country'][0]
     g={'id':'google','status':'retrieved' if country=='PK' else 'unavailable','url':'https://trends.google.com/trending/rss?geo='+country,'retrievedAt':'2026-12-30T20:14:42Z' if country=='PK' else None,'note':'Mock source receipt only'}
     rows=[{'title':'Mock sample topic','categories':['food'],'traffic':'100+','observedAt':'2026-12-30T20:14:42Z','country':'PK','signal':'consumer','classification':'keyword'}] if country=='PK' else [];sources=[g]
     if country!='PK':sources.append({'id':'bank','status':'unavailable','url':'https://data.worldbank.org/','retrievedAt':None,'note':'Mock unavailable source'})
     r.fulfill(json={'schemaVersion':1,'country':country,'mode':'live','retrievedAt':'2026-12-30T20:14:42Z' if country=='PK' else None,'rows':rows,'trade':None,'sources':sources});return
    r.continue_()
   if width==1280:p.clock.install(time=__import__('datetime').datetime(2026,12,30,20,45,tzinfo=__import__('datetime').timezone.utc))
   p.route('**/*',route);p.goto(base)
   expect(p.locator('#modeTag')).to_contain_text('LIVE · Unavailable');expect(p.locator('#termCount')).to_have_text('Unavailable');expect(p.locator('#modeTag')).to_have_attribute('data-state','unavailable')
   assert not any('mode=demo' in r for r in requests)
   expect(p.locator('#auto')).to_be_checked();expect(p.locator('#nextRefresh')).to_contain_text('Next dashboard check')
   if width==1280:
    assert sum('/api/v1/snapshot?' in r for r in requests)==1
    oldcheck=p.locator('#lastConsumerCheck').inner_text()
    p.clock.fast_forward(59000);assert sum('/api/v1/snapshot?' in r for r in requests)==1
    p.clock.fast_forward(1100);expect(p.locator('#lastConsumerCheck')).not_to_have_text(oldcheck,timeout=10000)
    assert sum('/api/v1/snapshot?' in r for r in requests)==2
    p.locator('#auto').uncheck();p.clock.fast_forward(120000);assert sum('/api/v1/snapshot?' in r for r in requests)==2

   expect(p.locator('#marketSelect option')).to_have_count(125);expect(p.locator('#evidenceCountry option')).to_have_count(218)
   expect(p.locator('#wdiCountry option')).to_have_count(217)
   expect(p.locator('#wpPopulationIndex')).to_have_text('116.24');expect(p.locator('#wpFoodIndex')).to_have_text('125.12')
   expect(p.locator('#wpPerCapita')).to_have_text('3,024.16');expect(p.locator('#wpPerCapitaUnit')).to_contain_text('kcal/person/day');expect(p.locator('#wpBirthRate')).to_contain_text('4.20 births/sec average')
   expect(p.locator('#wpBirthRate')).to_contain_text('132,503,469 projected births')
   assert p.locator('#wpTableBody tr').count()==15
   expect(p.locator('#mapFeedCountry')).to_contain_text('India');expect(p.locator('#mapFeedStatus')).to_contain_text('unavailable');assert p.locator('#mapFeedItems li').count()==0
   if width==1280:
    p.evaluate('scrollTo(0,0)')
    bounds=p.evaluate('''()=>{const b=document.querySelector('#globalPanel [data-role=country-map]').getBoundingClientRect(),c=document.querySelector('#mapLiveCard').getBoundingClientRect();return [b.top,b.bottom,c.top,c.bottom]}''')
    print('Map and feed y bounds',bounds);assert bounds[0]<430 and bounds[1]<850 and bounds[2]<520 and bounds[3]<850,bounds
    p.locator('#auto').check();p.evaluate('scrollTo(0,0)');p.screenshot(path='../trendatlas-v16-initial-desktop.png');p.locator('#auto').uncheck()
    p.locator('#wpBirthPause').click();val=p.locator('#wpBirthClock').inner_text();p.clock.fast_forward(2000);expect(p.locator('#wpBirthClock')).to_have_text(val)
    p.locator('#wpBirthPause').click();expect(p.locator('#wpBirthPause')).to_have_attribute('aria-pressed','false')
   if width in [360,1280]:p.locator('#worldPopFoodPanel').screenshot(path=f'../trendatlas-v16-pop-food-{width}.png')
   expect(p.locator('#fbsCountry option')).to_have_count(26)
   p.locator('#fbsCountry').select_option('AF');p.locator('#fbsProduct').select_option('S2511');p.locator('#fbsBtn').click()
   expect(p.locator('#fbsContext')).to_contain_text('8,652');expect(p.locator('#fbsContext')).to_contain_text('Source estimate · E');expect(p.locator('#fbsContext')).to_contain_text('Imputed quantity withheld · I')
   assert p.locator('#fbsContext table tbody tr').count()==5
   assert p.locator('#fbsContext table tbody tr').nth(2).locator('td').last.inner_text().startswith('Unavailable')
   assert p.evaluate('document.documentElement.scrollWidth')==width
   p.locator('#fbsCountry').select_option('KE');p.locator('#fbsProduct').select_option('S2513');expect(p.locator('#fbsContext')).not_to_contain_text('8,652');p.locator('#fbsBtn').click()
   expect(p.locator('#fbsContext')).to_contain_text('Negative source quantity withheld · E')
   assert p.evaluate('document.documentElement.scrollWidth')==width
   if width in [360,1280]:p.locator('#fbsPanel').screenshot(path=f'../trendatlas-v16-fbs-{width}.png')

   expect(p.locator('header')).to_contain_text('Global Market Intelligence')
   def monochrome(page):
    colors=page.evaluate('''()=>({bg:getComputedStyle(document.body).backgroundColor,brand:getComputedStyle(document.querySelector('.brand')).color,atlas:getComputedStyle(document.querySelector('.brand .accent')).color,dot:getComputedStyle(document.querySelector('.brand .logo')).color})''')
    assert colors=={'bg':'rgb(0, 0, 0)','brand':'rgb(240, 58, 62)','atlas':'rgb(255, 255, 255)','dot':'rgb(240, 58, 62)'},colors
    assert page.locator('.brand .logo').inner_text()=='●'
    def motion():
     return page.evaluate('''()=>{const dot=document.querySelector('.brand .logo'),mark=document.querySelector('.brand-name'),live=document.querySelector('#live'),s=getComputedStyle(dot),d=dot.getBoundingClientRect(),m=mark.getBoundingClientRect();return {delta:Math.abs((d.top+d.bottom-m.top-m.bottom)/2),pulse:s.animationName,count:s.animationIterationCount,live:live?getComputedStyle(live,'::before').animationName:null,status:getComputedStyle(document.querySelector('.source-indicator'),'::before').animationName}}''')
    r=motion();assert r['delta']<=1 and r['pulse']=='none' and (r['live'] is None or r['live']=='none'),r
    page.emulate_media(reduced_motion='no-preference');r=motion();assert r['delta']<=1 and r['pulse']=='atlas-signal-pulse' and r['count']=='infinite' and (r['live'] is None or r['live']=='atlas-signal-pulse'),r
    assert r['status']=='none',r
    page.emulate_media(reduced_motion='reduce')

   monochrome(p)
   assert p.title()=='TrendAtlas Observatory — Global Product & Market Evidence'
   assert p.locator('link[rel=canonical]').get_attribute('href')=='https://trendatlas-litil.buddingart256.chatgpt.site/'
   expect(p.locator('#sourceCatalog')).to_have_count(1)
   dims=p.evaluate('()=>[innerWidth,document.documentElement.scrollWidth,document.body.scrollWidth]');assert dims==[width,width,width],dims
   if width in [360,1280]:p.evaluate('scrollTo(0,0)');p.screenshot(path=f'../trendatlas-v16-home-{width}.png')
   before=sum('/api/v1/snapshot?' in r for r in requests)
   p.goto(base+'/map?country=BR');expect(p.locator('#insightTitle')).to_contain_text('Brazil');expect(p.locator('#cropInsight')).to_contain_text('114,953,303');expect(p.locator('#cropInsight')).to_contain_text('7,633,178');expect(p.locator('#cropInsight')).to_contain_text('not shortage');expect(p.locator('#cropInsight')).to_contain_text('Verified shortage unavailable')
   monochrome(p)
   colors=p.evaluate('''()=>({land:getComputedStyle(document.querySelector('.worldmap-area.has-evidence')).fill,unavailable:getComputedStyle(document.querySelector('.worldmap-area.no-evidence')).fill,ocean:getComputedStyle(document.querySelector('.worldmap-ocean')).fill,neutral:getComputedStyle(document.querySelector('#mapStatus'),'::before').backgroundColor,high:getComputedStyle(document.querySelector('.crop-high strong')).color,low:getComputedStyle(document.querySelector('.crop-low strong')).color,highDot:getComputedStyle(document.querySelector('.crop-high'),'::before').backgroundColor,lowDot:getComputedStyle(document.querySelector('.crop-low'),'::before').backgroundColor})''')
   assert colors['land']=='rgb(138, 138, 138)' and colors['unavailable']=='rgb(56, 56, 56)' and colors['ocean']=='rgb(5, 5, 5)',colors
   assert colors['neutral']=='rgb(138, 138, 138)' and colors['high']==colors['low']=='rgb(255, 255, 255)',colors
   assert colors['highDot']=='rgb(85, 205, 121)' and colors['lowDot']=='rgb(239, 69, 69)',colors
   expect(p.locator('#mapStatus')).to_have_attribute('data-state','neutral');assert sum('/api/v1/snapshot?' in r for r in requests)==before
   select=p.locator('[data-role=country-select]');expect(select.locator('option')).to_have_count(249)
   select.select_option('PK');expect(p.locator('#insightTitle')).to_contain_text('Pakistan');expect(p.locator('#checkFeed')).to_be_enabled()
   assert sum('/api/v1/snapshot?' in r for r in requests)==before
   p.locator('#checkFeed').click();expect(p.locator('#mapStatus')).to_have_attribute('data-state','retrieved');expect(p.locator('#lastChecked')).to_contain_text('2026-12-30T20:14:42Z')
   assert sum('/api/v1/snapshot?' in r for r in requests)==before+1
   p.locator('#mapOnly').click();expect(p.locator('#mapOnly')).to_have_attribute('aria-pressed','true');expect(p.locator('#mapInspector')).to_be_hidden();expect(p.locator('[data-role=country-map]')).to_be_visible()
   dims=p.evaluate('()=>[innerWidth,document.documentElement.scrollWidth,document.body.scrollWidth]');assert dims==[width,width,width],dims
   if width in [360,1280]:p.evaluate('scrollTo(0,0)');p.screenshot(path=f'../trendatlas-v16-maponly-{width}.png')
   p.locator('#mapOnly').click();expect(p.locator('#mapInspector')).to_be_visible()
   select.select_option('CN');expect(p.locator('#checkFeed')).to_be_disabled();expect(p.locator('#mapStatus')).to_have_attribute('data-state','neutral')
   assert sum('/api/v1/snapshot?' in r for r in requests)==before+1
   select.select_option('PK');expect(p.locator('#exitMap')).to_have_attribute('href','/?country=PK#globalPanel')
   p.locator('#exitMap').click();expect(p.locator('#marketSelect')).to_have_value('PK');expect(p.locator('#overviewTitle')).to_contain_text('Pakistan');expect(p.locator('#modeTag')).to_contain_text('Source-backed');expect(p.locator('#foodBtn')).to_be_disabled()
   expect(p.locator('#tradeYear')).to_contain_text('not configured');expect(p.locator('#mapFeedCountry')).to_contain_text('Pakistan');expect(p.locator('#mapFeedStatus')).to_contain_text('Source receipt: 2026-12-30T20:14:42Z');expect(p.locator('#mapFeedItems')).to_contain_text('Mock sample topic')
   expect(p.locator('#wdiCountry')).to_have_value('PK');p.locator('#wdiBtn').click();expect(p.locator('#wdiContext')).to_contain_text('67,351,000,000')
   assert sum('/api/v1/snapshot?' in r for r in requests)==before+2
   if width==1280:
    p.locator('#search').fill('test filter');p.locator('#auto').uncheck();p.locator('#auto').check()
    n=sum('/api/v1/snapshot?' in r for r in requests)
    old=p.locator('#lastRetrieved').inner_text();oldcheck=p.locator('#lastConsumerCheck').inner_text()
    p.clock.fast_forward(59000);assert sum('/api/v1/snapshot?' in r for r in requests)==n
    p.clock.fast_forward(1100);expect(p.locator('#lastConsumerCheck')).not_to_have_text(oldcheck,timeout=10000)
    assert sum('/api/v1/snapshot?' in r for r in requests)==n+1
    expect(p.locator('#search')).to_have_value('test filter')
    expect(p.locator('#lastRetrieved')).to_have_text(old)
    expect(p.locator('#modeTag')).to_contain_text('Source-backed')
    p.locator('#auto').uncheck();p.clock.fast_forward(120000)
    assert sum('/api/v1/snapshot?' in r for r in requests)==n+1

   dims=p.evaluate('()=>[innerWidth,document.documentElement.scrollWidth,document.body.scrollWidth]');assert dims==[width,width,width],dims
   print(width,'PASS',dims,flush=True);ctx.close()
  b.close()
 assert not errors,errors
 assert not external,external
 print('PASS: FBS exact Afghanistan and Kenya values/withholding, six integrated widths, brand/SEO, no synthetic initial fallback, 125 Google choices/217 WDI, full-map-only controls and historical crops, no unsupported requests, selected-country handoff and actual pinned Pakistan annual context.')
finally:server.terminate();server.wait()
