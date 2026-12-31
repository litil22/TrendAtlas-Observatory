import os,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright,expect
port=18899;base=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','tools/browser/mock_hindi_server.mjs'],env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
errors=[];external=[]
try:
 for _ in range(40):
  try:urllib.request.urlopen(base,timeout=1).read();break
  except OSError:time.sleep(.15)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'],headless=True,chromium_sandbox=True)
  for width in [320,360,768,1280]:
   ctx=browser.new_context(viewport={'width':width,'height':850},has_touch=width<=360,is_mobile=width<=360,reduced_motion='reduce')
   p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)))
   def route(r):
    if r.request.url.startswith(base+'/'):r.continue_()
    else:external.append(r.request.url);r.abort()
   p.route('**/*',route);p.goto(base+'/?country=DE')
   expect(p.locator('h1')).to_have_text('Global Market Live Update')
   panel=p.locator('#monthlyImportsPanel');expect(panel).to_be_visible()
   expect(p.locator('#monthlyImportCountry')).to_have_value('DE')
   expect(p.locator('#monthlyImportTable')).to_be_hidden()
   p.locator('#monthlyImportLoad').click();expect(p.locator('#monthlyImportRows tr')).to_have_count(4)
   expect(p.locator('#monthlyImportRows tr').first).to_contain_text('359,334.608')
   expect(p.locator('#monthlyImportRows tr').nth(2)).to_contain_text('Unavailable')
   p.locator('[data-role=country-select]').select_option('ES');expect(p.locator('#monthlyImportCountry')).to_have_value('ES');expect(p.locator('#mapQuickLinks')).to_contain_text('Monthly grain imports');p.locator('#monthlyImportProduct').select_option('1005')
   expect(p.locator('#monthlyImportRows tr').nth(2)).to_contain_text('696,991.911')
   expect(p.locator('#monthlyImportStatus')).to_contain_text('3 of 4 months reported')
   expect(p.locator('#monthlyImportRows tr').nth(3)).to_contain_text('Not reported')
   assert p.evaluate('document.documentElement.scrollWidth')==width
   if width in (360,1280): panel.screenshot(path=f'../trendatlas-v164-import-{width}.png')
   p.locator('[data-role=country-select]').select_option('GR');expect(p.locator('#monthlyImportCountry')).to_have_value('GR');p.locator('#monthlyImportProduct').select_option('1001');expect(p.locator('#monthlyImportRows tr').nth(2)).to_contain_text('149,682.234');expect(p.locator('#monthlyImportRows tr').nth(3)).to_contain_text('Not reported')
   p.locator('#monthlyImportCountry').select_option('AT');expect(p.locator('#monthlyImportRows tr').first).to_contain_text('100,577.626');expect(p.locator('#monthlyImportRows tr').nth(2)).to_contain_text('Not reported')
   expect(p.locator('#monthlyImportCountry option')).to_have_count(27)
   p.goto(base+'/map?country=DE&view=map-only');expect(p.locator('body')).to_have_class('map-page map-only');expect(p.locator('#monthlyImportsPanel')).to_have_count(0)
   print(width,'PASS: exact country selection, dates, quantities, missing rows, map-only route, no horizontal page overflow')
   ctx.close()
  browser.close()
 assert not errors,errors
 assert not external,external
 print('PASS: all four viewport sizes; no page errors or external requests')
finally:server.terminate();server.wait(timeout=10)
