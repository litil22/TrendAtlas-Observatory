import os,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright,expect
port=18903;base=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','tools/browser/mock_hindi_server.mjs'],env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
header='State,District,Market,Commodity,Variety,Grade,Arrival_Date,Min_x0020_Price,Max_x0020_Price,Modal_x0020_Price\n'
rows='Sample State,Sample District,Sample Market,Maize,Local,FAQ,31/12/2026,2000,2400,2200\nAnother State,Sample District,"Test, Market",Paddy(Common),Dhan,Non-FAQ,31/12/2026,2500,2700,2600\n'
errors=[];external=[];uploads=[]
try:
 for _ in range(40):
  try:urllib.request.urlopen(base,timeout=1).read();break
  except OSError:time.sleep(.15)
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'],headless=True,chromium_sandbox=True)
  for width in (320,360,768,1280):
   ctx=b.new_context(viewport={'width':width,'height':850},has_touch=width<=360,is_mobile=width<=360,reduced_motion='reduce')
   p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)))
   def route(r):
    if r.request.method!='GET':uploads.append(r.request.url)
    if r.request.url.startswith(base+'/'):r.continue_()
    else:external.append(r.request.url);r.abort()
   p.route('**/*',route);p.goto(base+'/?country=IN')
   p.locator('[data-role=country-select]').select_option('DE');p.locator('[data-role=country-select]').select_option('IN')
   expect(p.locator('#mapQuickLinks')).to_contain_text('India mandi CSV explorer')
   p.locator('#mapQuickLinks a[href="#mandiPanel"]').click()
   panel=p.locator('#mandiPanel');expect(panel).to_be_visible();expect(p.locator('#mandiTable')).to_be_hidden()
   f=p.locator('#mandiFile')
   f.set_input_files({'name':'test-fixture.csv','mimeType':'text/csv','buffer':(header+rows).encode()})
   expect(p.locator('#mandiRows tr')).to_have_count(2);expect(p.locator('#mandiStatus')).to_contain_text('user-provided, not independently verified')
   expect(p.locator('#mandiRows tr').nth(1)).to_contain_text('Test, Market')
   p.locator('#mandiState').select_option('Sample State');expect(p.locator('#mandiRows tr')).to_have_count(1)
   p.locator('#mandiProduct').select_option('Paddy(Common)');expect(p.locator('#mandiStatus')).to_contain_text('0 of 2');expect(p.locator('#mandiTable')).to_be_hidden()
   p.locator('#mandiState').select_option('');expect(p.locator('#mandiRows tr')).to_have_count(1);expect(p.locator('#mandiRows')).to_contain_text('2600')
   assert p.evaluate('document.documentElement.scrollWidth')==width, p.evaluate("""[...document.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>320+1&&e.closest('#mandiPanel')).map(e=>[e.tagName,e.id,e.className?.baseVal||e.className,e.getBoundingClientRect().right]).slice(0,60)""")
   if width in (360,1280):panel.screenshot(path=f'../mandi-{width}.png')
   p.locator('#mandiClear').click();expect(p.locator('#mandiTable')).to_be_hidden();expect(p.locator('#mandiFile')).to_have_value('')
   f.set_input_files({'name':'bad.csv','mimeType':'text/csv','buffer':(header+rows.replace('Maize','Orange')).encode()})
   expect(p.locator('#mandiStatus')).to_contain_text('No data imported');expect(p.locator('#mandiTable')).to_be_hidden()
   p.reload();expect(p.locator('#mandiStatus')).to_have_text('No local market-price data imported.')
   assert p.evaluate('document.documentElement.scrollWidth')==width, p.evaluate("""[...document.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>320+1&&e.closest('#mandiPanel')).map(e=>[e.tagName,e.id,e.className?.baseVal||e.className,e.getBoundingClientRect().right]).slice(0,60)""")
   ctx.close();print(width,'PASS')
  b.close()
 assert not errors,errors
 assert not external,external
 assert not uploads,uploads
 print('PASS all viewports, local-only upload, state/product filters, invalid file, clear/reload, no page errors or external requests')
finally:server.terminate();server.wait(timeout=10)
