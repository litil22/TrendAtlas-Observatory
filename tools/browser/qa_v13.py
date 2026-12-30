import os,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright,expect
port=18896;base=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','server.mjs'],env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
errors=[];external=[]
try:
 for i in range(30):
  try:urllib.request.urlopen(base,timeout=1).read();break
  except OSError:time.sleep(.15)
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),headless=True,chromium_sandbox=True)
  for width in [320,360,390,768,1024,1280]:
   mobile=width<=390;ctx=b.new_context(viewport={'width':width,'height':850},has_touch=mobile,is_mobile=mobile,reduced_motion='reduce');p=ctx.new_page();requests=[];held=[]
   p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda q:requests.append(q.url))
   def route(r):
    u=r.request.url
    if not u.startswith(base+'/'):external.append(u);r.abort();return
    if '/api/v1/snapshot?' in u and 'mode=live' in u:
     from urllib.parse import parse_qs,urlsplit
     country=parse_qs(urlsplit(u).query)['country'][0]
     if country=='US':held.append(r);return
     if country=='GB':r.fulfill(status=503,body='Unavailable');return
     r.fulfill(json={'schemaVersion':1,'country':country,'mode':'live','retrievedAt':None,'rows':[],'trade':None,'sources':[{'id':'google','status':'unavailable','url':'https://trends.google.com/','retrievedAt':None,'note':'Mock unavailable source'},{'id':'bank','status':'unavailable','url':'https://data.worldbank.org/','retrievedAt':None,'note':'Mock unavailable source'}]});return
    r.continue_()
   p.route('**/*',route);p.goto(base)
   expect(p.locator('#modeTag')).to_have_text('LIVE · Unavailable');expect(p.locator('#termCount')).to_have_text('Unavailable')
   assert sum('/api/v1/snapshot?' in r and 'mode=live' in r for r in requests)==1
   assert not any('mode=demo' in r or '/admin1/' in r or '/wdi-context?' in r for r in requests)
   expect(p.locator('#wdiCountry option')).to_have_count(217);expect(p.locator('#evidenceCountry option')).to_have_count(218)
   select=p.locator('[data-role=country-select]');selected=p.locator('[data-role=selected-country]');expect(select.locator('option')).to_have_count(249)
   before=len([x for x in requests if '/api/v1/' in x])
   select.select_option('AF');expect(selected).to_contain_text('WDI annual context (3/3 reported indicators');expect(p.locator('#wdiCountry')).to_have_value('AF');assert len([x for x in requests if '/api/v1/' in x])==before
   p.locator('#mapQuickLinks a[href="#wdiPanel"]').click();p.locator('#wdiBtn').click()
   expect(p.locator('#wdiContext tbody tr')).to_have_count(3);expect(p.locator('#wdiContext')).to_contain_text('3,381,000,000');expect(p.locator('#wdiContext')).to_contain_text('27.8');expect(p.locator('#wdiContext')).to_contain_text('77.8');expect(p.locator('#wdiContext')).to_contain_text('2025');expect(p.locator('#wdiContext')).to_contain_text('2024');expect(p.locator('#wdiContext')).to_contain_text('2026-12-16')
   select.select_option('AF');expect(p.locator('#wdiContext tbody tr')).to_have_count(3)
   p.locator('#evidenceCommodity').select_option('wheat');p.locator('#evidenceBtn').click();expect(p.locator('#evidenceContext .evidencecard')).to_have_count(7);expect(p.locator('#evidenceContext')).to_contain_text('Annual merchandise imports (WDI snapshot)');expect(p.locator('#evidenceCSV')).to_be_enabled()
   select.select_option('AF');expect(p.locator('#evidenceCSV')).to_be_enabled()
   select.select_option('CN');expect(selected).to_contain_text('2/3 reported indicators');expect(p.locator('#wdiCountry')).to_have_value('CN');p.locator('#wdiBtn').click();expect(p.locator('#wdiContext tbody tr')).to_have_count(3);expect(p.locator('#wdiContext')).to_contain_text('Unavailable');expect(p.locator('#wdiContext')).to_contain_text('not zero')
   p.locator('#wdiCountry').select_option('XK');p.locator('#wdiBtn').click();expect(p.locator('#wdiContext tbody tr')).to_have_count(3);expect(p.locator('#wdiContext')).to_contain_text('not an official ISO');expect(p.locator('#wdiContext tbody tr').filter(has_text='Unavailable')).to_have_count(3)
   select.select_option('BV');expect(p.locator('#mapQuickLinks')).to_have_text('No configured data panel for this area.')
   assert not any('/wdi-context?country=BV' in r or '/snapshot?country=CN' in r or '/snapshot?country=AF' in r for r in requests)
   select.select_option('VN');expect(p.locator('#admin1Summary')).to_contain_text('Vietnam');assert not any('/admin1/VN.json' in r for r in requests)
   p.locator('#admin1Disclosure summary').click();expect(p.locator('[data-role=admin1-select] option')).to_have_count(64)
   p.locator('#admin1Disclosure summary').click()
   if width==1280:
    select.select_option('US');expect(p.locator('#refresh')).to_be_disabled();expect(p.locator('#marketTitle')).to_contain_text('United States')
    select.select_option('GB');expect(p.locator('#marketTitle')).to_contain_text('United Kingdom');expect(p.locator('#notice')).to_contain_text('United Kingdom request unavailable');expect(p.locator('#csv')).to_be_disabled()
    p.locator('#demo').click();expect(p.locator('#termCount')).to_have_text('12');expect(p.locator('#modeTag')).to_contain_text('DEMO')
   dims=p.evaluate('()=>[innerWidth,document.documentElement.scrollWidth,document.body.scrollWidth]');assert dims==[width,width,width],dims
   print(width,'PASS',dims,flush=True)
   if width in [360,1280]:p.locator('#wdiPanel').scroll_into_view_if_needed();p.screenshot(path=f'../trendatlas-v13-wdi-{width}.png')
   for r in held:
    try:r.abort()
    except Exception:pass
   ctx.close()
  b.close()
 assert not errors,errors
 assert not external,external
 print('PASS: six integrated viewports; live unavailable/no default fictional data; exact AF, CN missing and XK economy; research evidence, lazy map, selection consistency, unsupported no calls.')
finally:server.terminate();server.wait()
