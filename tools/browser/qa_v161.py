import os,subprocess,time,urllib.request
from playwright.sync_api import sync_playwright,expect
port=18898;base=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','tools/browser/mock_hindi_server.mjs'],env={**os.environ,'PORT':str(port)},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
errors=[];external=[]
try:
 for i in range(40):
  try:urllib.request.urlopen(base,timeout=1).read();break
  except OSError:time.sleep(.15)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),headless=True,chromium_sandbox=True)
  for width in [360,1280]:
   context=browser.new_context(viewport={'width':width,'height':850},has_touch=width==360,is_mobile=width==360,reduced_motion='reduce');p=context.new_page()
   p.on('pageerror',lambda e:errors.append(str(e)))
   def route(r):
    if not r.request.url.startswith(base+'/'):
     external.append(r.request.url);r.abort()
    else:r.continue_()
   p.route('**/*',route);p.goto(base)
   expect(p.locator('#modeTag')).to_contain_text('Partial retrieval')
   expect(p.locator('#mapFeedItems')).to_contain_text('स्‍नीकर्स & गेहूँ')
   expect(p.locator('#mapFeedItems')).to_contain_text('चावल की कीमत')
   expect(p.locator('#mapFeedItems')).to_contain_text('कुर्ती और दुपट्टा')
   expect(p.locator('#auto')).to_be_checked()
   expect(p.locator('#rows tr')).to_have_count(3)
   p.locator('#category').select_option('food');expect(p.locator('#rows tr')).to_have_count(2)
   expect(p.locator('#rows')).not_to_contain_text('चावला')
   expect(p.locator('#rows')).not_to_contain_text('दिमाग खाना')
   expect(p.locator('#rows')).not_to_contain_text('जूतेवाला')
   expect(p.locator('#rows')).not_to_contain_text('कुर्ती')
   p.locator('#category').select_option('footwear');expect(p.locator('#rows tr')).to_have_count(1)
   expect(p.locator('#rows')).to_contain_text('स्‍नीकर्स & गेहूँ')
   p.locator('#category').select_option('apparel');expect(p.locator('#rows tr')).to_have_count(1);expect(p.locator('#rows')).to_contain_text('कुर्ती और दुपट्टा')
   expect(p.locator('#wpPopulationIndex')).to_have_text('116.24');expect(p.locator('#wpFoodIndex')).to_have_text('125.12')
   assert p.evaluate('()=>document.documentElement.scrollWidth')==width
   print(width,'PASS: real built API + Hindi filtering, source-backed fixture, original text and existing world panel')
   context.close()
  browser.close()
 assert not errors,errors
 assert not external,external
 print('PASS: no page errors or external browser requests')
finally:
 server.terminate();server.wait(timeout=10)
