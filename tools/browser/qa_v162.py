import os,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright,expect
port=18898;base=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','tools/browser/mock_hindi_server.mjs'],env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
errors=[];external=[]
try:
 for _ in range(40):
  try:urllib.request.urlopen(base,timeout=1).read();break
  except OSError:time.sleep(.15)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),headless=True,chromium_sandbox=True)
  for width in [320,360,768,1280]:
   mobile=width<=360;ctx=browser.new_context(viewport={'width':width,'height':850},has_touch=mobile,is_mobile=mobile,reduced_motion='reduce');p=ctx.new_page();requests=[]
   p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:requests.append(r.url))
   def route(r):
    if r.request.url.startswith(base+'/'):r.continue_()
    else:external.append(r.request.url);r.abort()
   p.route('**/*',route);p.goto(base)
   expect(p.locator('h1')).to_have_text('Global Market Live Update');expect(p.locator('#fullMapLink')).to_have_count(0)
   select=p.locator('[data-role=country-select]');select.select_option('PK')
   icon=p.locator('.worldmap-map > #inlineFullMapLink');expect(icon).to_be_visible();expect(icon).to_have_attribute('href','/map?country=PK&view=map-only')
   expect(icon).to_have_attribute('aria-label','Expand map only');expect(icon).to_have_text('')
   icon.scroll_into_view_if_needed()
   def corner(id):
    d=p.evaluate('''id=>{const a=document.getElementById(id),b=a.getBoundingClientRect(),m=a.parentElement.getBoundingClientRect();return {w:b.width,h:b.height,dx:m.right-b.right,dy:b.top-m.top,hit:document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.closest('a')?.id}}''',id)
    assert d['w']>=40 and d['h']>=40 and 0<=d['dx']<=12 and 0<=d['dy']<=12 and d['hit']==id,d
   corner('inlineFullMapLink')
   if width in [360,1280]:p.locator('.worldmap-map').screenshot(path=f'../trendatlas-v162-corner-{width}.png')
   before=sum('/api/v1/snapshot?' in r for r in requests)
   if mobile:icon.tap()
   else:icon.focus();p.keyboard.press('Enter')
   expect(p).to_have_url(base+'/map?country=PK&view=map-only')
   expect(p.locator('body')).to_have_class('map-page map-only');expect(p.locator('.map-header')).to_be_hidden()
   expect(p.locator('#mapInspector')).to_be_hidden();expect(p.locator('#mapAdmin')).to_be_hidden();expect(p.locator('#consumerPanel')).to_have_count(0);expect(p.locator('#worldPopFoodPanel')).to_have_count(0)
   expect(p.locator('#mapControls [data-role=country-select]')).to_have_value('PK');expect(p.locator('#mapControls')).to_be_visible()
   expect(p.locator('#zoomIn')).to_be_enabled();p.locator('#zoomIn').click();assert p.locator('[data-role=country-map]').get_attribute('viewBox')!='0 0 1000 500'
   p.locator('#resetView').click();expect(p.locator('[data-role=country-map]')).to_have_attribute('viewBox','0 0 1000 500')
   close=p.locator('.worldmap-map > #collapseMap');expect(close).to_be_visible();expect(close).to_have_text('')
   close.scroll_into_view_if_needed();corner('collapseMap');expect(close).to_have_attribute('href','/?country=PK#globalPanel')
   p.locator('#mapControls [data-role=country-select]').select_option('BR');expect(close).to_have_attribute('href','/?country=BR#globalPanel')
   expect(p).to_have_url(base+'/map?country=BR&view=map-only')
   assert sum('/api/v1/snapshot?' in r for r in requests)==before
   assert p.evaluate('document.documentElement.scrollWidth')==width
   if width in [360,1280]:p.screenshot(path=f'../trendatlas-v162-expanded-{width}.png')
   if mobile:close.tap()
   else:close.focus();p.keyboard.press('Enter')
   expect(p).to_have_url(base+'/?country=BR#globalPanel')
   expect(p.locator('[data-role=country-select]')).to_have_value('BR');expect(p.locator('#inlineFullMapLink')).to_have_attribute('href','/map?country=BR&view=map-only')
   expect(p.locator('#auto')).to_be_checked();expect(p.locator('#wpPopulationIndex')).to_have_text('116.24')
   assert p.evaluate('document.documentElement.scrollWidth')==width
   print(width,'PASS: corner icon hit target, direct map-only, country and exit preserved, no background map query')
   ctx.close()
  browser.close()
 assert not errors,errors
 assert not external,external
 print('PASS: exact icon-only expand/collapse, touch and keyboard, map-only controls; no page errors or external requests')
finally:server.terminate();server.wait(timeout=10)
