import os,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright,expect
port=18906;base=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','tools/browser/mock_hindi_server.mjs'],env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
errors=[];external=[]
try:
 for _ in range(40):
  try:urllib.request.urlopen(base,timeout=1).read();break
  except OSError:time.sleep(.15)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'],headless=True,chromium_sandbox=True)
  for width in (320,360,768,1280):
   ctx=browser.new_context(viewport={'width':width,'height':850},has_touch=width<=360,is_mobile=width<=360,reduced_motion='reduce')
   p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)))
   def route(r):
    if r.request.url.startswith(base+'/'):r.continue_()
    else:external.append(r.request.url);r.abort()
   p.route('**/*',route);p.goto(base+'/?country=GB')
   p.locator('[data-role=country-select]').select_option('IN');p.locator('[data-role=country-select]').select_option('GB')
   expect(p.locator('#mapQuickLinks')).to_contain_text('UK grain imports')
   p.locator('#mapQuickLinks a[href="#ukImportsPanel"]').click()
   panel=p.locator('#ukImportsPanel');expect(panel).to_be_visible();expect(p.locator('#ukImportTable')).to_be_hidden()
   p.locator('#ukImportLoad').click()
   expect(p.locator('#ukImportTotal')).to_contain_text('116,506,900 kg');expect(p.locator('#ukImportStatus')).to_contain_text('Historical snapshot')
   p.locator('#ukImportProduct').select_option('1006');expect(p.locator('#ukImportTotal')).to_contain_text('partial weight')
   expect(p.locator('#ukImportRows')).to_contain_text('partial weight')
   p.locator('#ukImportProduct').select_option('1005');p.locator('#ukImportFlow').select_option('3')
   expect(p.locator('#ukImportTotal')).to_contain_text('183,518,018 kg')
   expect(p.locator('#ukImportRows')).to_contain_text('United States')
   assert p.evaluate('document.documentElement.scrollWidth')==width
   if width in (360,1280):panel.screenshot(path=f'../uk-{width}.png')
   ctx.close();print(width,'PASS')
  browser.close()
 assert not errors,errors
 assert not external,external
 print('PASS: all four viewports; exact values, partial net mass, UK map link and filters; no JS errors or external requests')
finally:server.terminate();server.wait(timeout=10)
