"""Run only against the local dialogue fixture Worker. No live model requests."""
import secrets
from browser_test import (ROOT, CLASS, api, button, open_page, no_live_mic, check_link,
                          PAGE_ERRORS, BROWSER_ARGS, sync_playwright, expect)

def token():
    return secrets.token_hex(32)

def exercise(req, teacher):
    lesson = dict(question='Find the area of a square with side 9.',answer='81',language='en',
                  retry='Find the area of a square with side 4.',retryAnswer='16',
                  mistakes=[dict(title='Perimeter',description='Added the sides.',hint='What covers the inside?')])
    api(req,'create',teacher,title='Synthetic class',lesson=lesson)
    roster=lambda: api(req,'teacher',teacher)
    invite=roster()['invite']
    def start(steps,language='en',consent=True):
        key=token()
        api(req,'submit',invite,ticket=key,nickname='Sample',answer='36',explanation=steps,
            consent=consent,preference=language)
        return key
    def student(key):
        return api(req,'student',key)['item']
    def add(key,reply,consent=True):
        api(req,'clarify',key,rev=student(key)['rev'],detail=reply,consent=consent)
        return student(key)
    first='I remember the sides.'
    key=start(first)
    item=student(key)
    assert item['clarify'] and item['dialogue'][0]['question']=='How did you combine the side lengths?'
    assert '81' not in str(item['dialogue'])
    api(req,'clarify',invite,expected=404,rev=1,detail='invalid')
    result=add(key,'I added the four sides.')
    assert not result['clarify'] and 'bucket' not in result
    row=roster()['items'][0]
    assert row['bucket']=='mistake-0' and row['quote']=='added the four sides'
    assert row['explanation']==first and row['dialogue'][0]['reply']==row['extra']
    assert not row['reply']
    assert student(start('వైపులు','te'))['dialogue'][0]['language']=='te'
    for k in [start(first,consent=False),start('Provider fails'),start('Bad quote')]:
        assert not student(k)['clarify'] and not student(k)['dialogue']
    for detail,enabled in [('Provider fails',True),('I added the four sides.',False)]:
        k=start(first)
        saved=add(k,detail,enabled)
        assert saved['extra']==detail and saved['method']=='manual' and not saved['clarify']
    k=start(first)
    assert add(k,'I simplified.')['clarify']
    done=add(k,'I cannot recall.')
    assert len(done['dialogue'])==2 and not done['clarify'] and done['method']=='manual'
    api(req,'clarify',k,expected=409,rev=done['rev'],detail='No more')
    print('PASS custom question, multilingual prompt, reclassification, no consent, provider failure, invalid anchor, two-turn limit')

def voice(browser, req, teacher):
    api(req,'create',teacher,title='Practice')
    roster=lambda: api(req,'teacher',teacher)
    invite=roster()['invite']
    t=open_page(browser,'teacher',[])
    a=open_page(browser,'voice',[])
    t.unroute('**/api/classroom')
    a.unroute('**/api/classroom')
    a.unroute('**/api/sarvam')
    a.add_init_script("""window.spoken=[]
      window.speechSynthesis.speak=u=>{window.spoken.push([u.text,u.lang]);setTimeout(()=>u.onend(),20)}
    """)
    replies=iter([('explain','I just got 3.','3'),('confirm','yes',''),('followup','I simplified.','')])
    def speech(route):
        r=route.request
        if not r.headers['content-type'].startswith('audio/wav'):
            return route.continue_()
        turn,text,answer=next(replies)
        assert r.headers['x-phirse-turn']==turn and r.post_data_buffer.startswith(b'RIFF')
        route.fulfill(json={'text':text,'answer':answer})
    a.route('**/api/sarvam',speech)
    t.goto(CLASS+'#teach='+teacher)
    a.goto(CLASS+'#join='+invite)
    a.get_by_label('Voice language',exact=True).select_option('en')
    button(a,'Start voice').click()
    first=a.locator('[data-followup="1"]')
    expect(first).to_contain_text('Which step gave you 3?',timeout=60000)
    student=check_link('answer',a.url)
    firstrev=roster()['items'][0]
    button(first,'Speak my next step').click()
    expect(first.locator('[data-spoken-value]')).to_have_text('I simplified.',timeout=30000)
    assert a.evaluate('window.spoken.at(-1)')==['Which step gave you 3?','en-IN']
    no_live_mic(a)
    button(first,'Add my explanation').click()
    second=a.locator('[data-followup="2"]')
    expect(second).to_contain_text('Which operation did you use to simplify?')
    a.reload()
    expect(second).to_be_visible()
    assert not second.get_by_role('textbox').count()
    assert a.evaluate('document.documentElement.scrollWidth<=innerWidth')
    api(req,'send',teacher,expected=409,bucket='ask',body='Stale',lang='English',
        recipients=[dict(id=firstrev['id'],rev=firstrev['rev'])])
    button(second,'Type instead').click()
    second.get_by_role('textbox').fill('I divided both sides by x.')
    button(second,'Add my explanation').click()
    expect(a.get_by_text('Waiting for feedback',exact=True)).to_be_visible()
    group=t.locator('[data-group="divide"]')
    expect(group.locator('mark')).to_have_text('divided both sides by x',timeout=12000)
    expect(group.locator('[data-exchange]')).to_have_count(2)
    assert not api(req,'student',student)['item']['reply']
    assert not PAGE_ERRORS,PAGE_ERRORS
    print('PASS spoken answer, confirmation, spoken follow-up, second question, reload, typed reply, stale send, teacher transcript and evidence')
    # The fixture delays this classification. Teacher delivery must win the race.
    new=token()
    api(req,'submit',invite,ticket=new,nickname='Race',answer='3',explanation='I just got 3.',consent=True)
    before=api(req,'student',new)['item']
    a.evaluate('''key=>{window.response=fetch('/api/classroom',{
        method:'POST',headers:{'X-PhirSe':'1','Content-Type':'application/json'},
        body:JSON.stringify({op:'clarify',key,rev:1,detail:'Wait for teacher',consent:true})
    }).then(r=>r.status)}''',new)
    a.wait_for_timeout(250)
    api(req,'send',teacher,bucket='ask',lang='English',body='Please show your work.',
        recipients=[dict(id=before['id'],rev=before['rev'])])
    assert a.evaluate('window.response')==409
    after=api(req,'student',new)['item']
    assert after['body']=='Please show your work.' and not after['clarify'] and not after['dialogue']
    print('PASS late model result cannot overwrite teacher decision')
    a.context.close()
    t.context.close()

def demo(browser):
    page=open_page(browser,'text',[])
    page.unroute('**/api/sarvam')
    page.goto(ROOT+'/demo',wait_until='networkidle')
    button(page,'Try answering').click()
    button(page,'Type instead').click()
    page.locator('#answer').fill('3')
    page.locator('#explanation').fill('I just got 3.')
    page.get_by_role('checkbox').check()
    button(page,'Analyse with Sarvam').click()
    for index,reply in enumerate(['I simplified.','I divided both sides by x.'],start=1):
        step=page.locator(f'[data-followup="{index}"]')
        button(step,'Type instead').click()
        step.get_by_role('textbox').fill(reply)
        button(step,'Add my explanation').click()
    expect(page.locator('[data-followup]')).to_have_count(0)
    button(page,'Review as teacher').click()
    expect(page.locator('[data-exchange]')).to_have_count(2)
    expect(page.locator('[data-exchange] mark')).to_have_text('divided both sides by x')
    assert not PAGE_ERRORS,PAGE_ERRORS
    page.context.close()
    print('PASS new sample-class answer, two follow-ups and teacher evidence')

with sync_playwright() as p:
    req=p.request.new_context(base_url=ROOT)
    assert req.get(ROOT+'/healthz',headers={'x-offline-test':'1'}).status==204, 'Use the offline test Worker'
    b=p.chromium.launch(channel='msedge',headless=True,args=BROWSER_ARGS)
    try:
        demo(b)
        for case in [lambda key:exercise(req,key),lambda key:voice(b,req,key)]:
            key=token()
            try:
                case(key)
            finally:
                api(req,'delete',key)
    finally:
        b.close()
