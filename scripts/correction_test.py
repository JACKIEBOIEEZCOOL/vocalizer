"""Run with playwright + Edge, from a machine running the Phir Se UI at localhost:8896. UI regression replay only. All API responses are fixtures."""
import io,json,wave,sys
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
def tone():
    buf=io.BytesIO()
    with wave.open(buf,'wb') as audio:
        audio.setparams((1,2,16000,0,'NONE','NONE'))
        audio.writeframes(bytes(6400))
    return buf.getvalue()
def test(browser,second):
    page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    page.set_default_timeout(23500)
    page.add_init_script("""navigator.mediaDevices.getUserMedia=async()=>{
      let c=new AudioContext(), src=c.createOscillator(), dest=c.createMediaStreamDestination();
      src.connect(dest);await c.resume();src.start(c.currentTime+.15);src.stop(c.currentTime+1.6);return dest.stream
    }""")
    logs=[]
    texts=iter(['I got 3 because I divided by x.',second,'haan'])
    def fixture(route):
        req=route.request
        if req.url.endswith('/prompt'):
            logs.append(dict(prompt=req.post_data))
            route.fulfill(content_type='audio/wav',body=tone());return
        if req.url.endswith('/sarvam'):
            heard=next(texts,'unclear')
            logs.append(dict(heard=heard))
            answer = {'I got 3 because I divided by x.':'3','No, zero and three.':'0, 3'}.get(heard,'')
            if heard==second: assert req.headers.get('x-phirse-previous')=='3'
            route.fulfill(json={'text':heard,'answer':answer});return
        assert req.url.endswith('/classroom')
        data=req.post_data_json
        if data['op']=='info':route.fulfill(json={'title':'QA'});return
        if data['op']=='diagnose':
            logs.append({k:data[k] for k in ['answer','explanation']})
            route.fulfill(json={'bucket':'ask','quote':'','method':'manual','proof':''});return
        if data['op']=='submit':
            logs.append({'submit':data['answer'],'confirmed':data['confirmed']})
            route.fulfill(status=409,json={'error':'Fixture stopped before sending.'});return
        route.abort()
    page.route('**/api/**',fixture)
    page.goto(origin+'/class#join='+'a'*64)
    page.get_by_role('button',name='Start voice').click()
    page.wait_for_selector("[data-phase=edit]",timeout=26500)
    if second != "No, zero and three.":
        assert page.get_by_placeholder("In recording").input_value()==""
    page.close()
    return logs
origin=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8896'
assert urlsplit(origin).hostname in ('127.0.0.1','localhost')
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--autoplay-policy=no-user-gesture-required'])
    for t in ['No, I have no answer.', 'No, zero and three.', 'हाँ, लेकिन zero भी था।', 'Nahi, I crossed it out.']:
        case=test(b,t)
        submissions=[x['submit'] for x in case if 'submit' in x]
        assert submissions==(['0, 3'] if t=='No, zero and three.' else []),case
        assert [x['answer'] for x in case if 'answer' in x]==['3']+submissions,case
        print('PASS', t, submissions,flush=True)
    b.close()
