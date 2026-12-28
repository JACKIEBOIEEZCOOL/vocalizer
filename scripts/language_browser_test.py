"""Use local Edge mobile emulation and stubbed endpoints. Never submits a real answer."""
import io, sys, wave
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

origin=sys.argv[1]
assert urlsplit(origin).hostname in ('127.0.0.1','localhost')
codes='hi en te ta kn ml bn mr gu pa od'.split()
buf=io.BytesIO()
with wave.open(buf,'wb') as wav:
    wav.setparams((1,2,16000,0,'NONE','NONE'))
    wav.writeframes(bytes(6400))
with sync_playwright() as p:
    browser=p.chromium.launch(channel='msedge',headless=True,args=['--mute-audio','--autoplay-policy=no-user-gesture-required'])
    page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    page.add_init_script("""navigator.mediaDevices.getUserMedia=async()=>{
      const ctx=new AudioContext(), src=ctx.createOscillator(), d=ctx.createMediaStreamDestination()
      src.connect(d);await ctx.resume();src.start(ctx.currentTime+.1);src.stop(ctx.currentTime+1.6);return d.stream
    }""")
    events=[]
    def handle(route):
        r=route.request
        if r.url.endswith('/classroom'):
            data=r.post_data_json
            if data['op']=='info': route.fulfill(json={'title':'Language QA'})
            elif data['op']=='diagnose':
                assert data['answer']=='3'
                route.fulfill(json={'bucket':'divide','proof':''})
            elif data['op']=='submit':
                events.append(('submit',data['answer'],data['confirmed']))
                route.fulfill(status=409,json={'error':'Test complete'})
            else: route.abort()
            return
        code=r.headers.get('x-phirse-language')
        if r.url.endswith('/prompt'):
            events.append(('prompt',code,r.post_data))
            route.fulfill(content_type='audio/wav',body=buf.getvalue())
        elif r.url.endswith('/sarvam'):
            turn=r.headers.get('x-phirse-turn')
            events.append(('speech',code,turn))
            route.fulfill(json={'text':'అవును.','answer':''} if turn=='confirm' else
                          {'text':'నా సమాధానం 3. నేను రెండు వైపుల X-ను తీసేశాను.','answer':'3'})
        else: route.abort()
    page.route('**/api/**',handle)
    page.goto(origin+'/class#join='+'a'*64)
    select=page.locator('.languagePicker select')
    expect(select).to_be_visible()
    assert select.locator('option:not([disabled])').count()==len(codes)
    for code in codes:
        select.select_option(code)
        expect(page.locator('html')).to_have_attribute('lang', 'or' if code=='od' else code)
        assert (page.locator('.liveQuestion h2').inner_text()=='Talk me through it') == (code=='en')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert select.bounding_box()['height']>=44
    select.select_option('te')
    page.reload()
    expect(select).to_have_value('te')
    page.get_by_role('button',name='మాట్లాడటం ప్రారంభించండి').click()
    expect(page.get_by_text('నా సమాధానం',exact=False)).to_be_visible(timeout=20000)
    expect(page.get_by_text('Test complete')).to_be_visible(timeout=20000)
    assert events==[('prompt','te','question'),('speech','te','explain'),('prompt','te','divide'),
                    ('speech','te','confirm'),('submit','3',True)],events
    print('PASS 11 voice choices, 390px fit, selection survives reload, Telugu prompts and confirmation protocol')
    browser.close()
