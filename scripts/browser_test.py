"""Headless, cross-device Phir Se smoke test. Use only on an instance you own.

python scripts/browser_test.py http://127.0.0.1:8871
Dependencies: playwright (Edge channel), opencv-python and numpy. A real browser
records simulated mic audio. Mocked spoken prompts, transcript and diagnosis. No provider credits used.
Responses go to the real classroom server, with analysis disabled before submission.
The script never prints room URLs, never stores keys on disk and deletes its test class.
"""
import re
import json
import io
import wave
import sys
import traceback
from pathlib import Path
from urllib.parse import urlsplit

import cv2
import numpy as np
from playwright.sync_api import sync_playwright, expect

DEST = Path(__file__).resolve().parents[1] / 'work' / 'check-ui'
DEST.mkdir(parents=True, exist_ok=True)
URL = urlsplit(sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8871')
assert URL.scheme == 'http' and URL.hostname in ('127.0.0.1','localhost') and not URL.password and not URL.username
ROOT = f'{URL.scheme}://{URL.netloc}'
CLASS = ROOT + '/class'
ENDPOINT = ROOT + '/api/classroom'
SPEECH = 'I got three because I cancelled x on both sides.'
WRITTEN = 'I tested 3 and saw it worked.'
FOLLOWUP = 'Check each factor before cancelling x.'
PERSONAL = 'Which other number also satisfies both sides?'
DONE = []
PAGE_ERRORS = []
CONSOLE = []
HTTP_ERRORS = []
SNAPSHOTS = []
SAMPLE = Path(__file__).resolve().parents[1] / 'public/examples/2.wav'
BROWSER_ARGS = ['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--mute-audio']
assert SAMPLE.is_file(), 'Missing bundled voice sample'
BROWSER_ARGS.append('--use-file-for-fake-audio-capture='+str(SAMPLE))
PROMPTS=[]
with wave.open(str(SAMPLE),'rb') as reader:
    # The canned wav exercises media playback. It does not represent the prompt text.
    payload=io.BytesIO()
    with wave.open(payload,'wb') as writer:
        writer.setparams(reader.getparams())
        writer.writeframes(reader.readframes(reader.getframerate()//2))
    PROMPT_FIXTURE=payload.getvalue()


def safe(msg):
    return re.sub(r'(?:[#](?:join|answer|teach)=\S*|\b[0-9a-f]{32,}\b)', '[private]', str(msg), flags=re.I)


def passed(step):
    DONE.append(step)
    print('PASS', step, flush=True)


def button(p, label):
    return p.get_by_role('button', name=label, exact=isinstance(label, str))


def see(p, text, timeout=13000):
    p.get_by_text(text, exact=False).first.wait_for(timeout=timeout)


def capture(p, name):
    p.evaluate('document.fonts.ready')
    sizes = p.evaluate('() => [document.documentElement.scrollWidth,window.innerWidth]')
    assert sizes[0] <= sizes[1] + 1, (name, sizes)
    masks = [p.locator('aside svg:not(.lucide), canvas, [aria-label*="QR"], input[readonly]')]
    p.screenshot(path=DEST / ('live-' + name + '.png'), full_page=True, mask=masks, mask_color='#c5ddd5')
    SNAPSHOTS.append(name)


def decode_qr(p, target):
    # Decode the actual rendered QR, keeping the result only in memory.
    qr = p.locator('svg:not(.lucide),canvas')
    found = []
    for i in range(qr.count()):
        candidate = qr.nth(i)
        box = candidate.bounding_box()
        if not box or box['width'] < 90 or box['height'] < 90:
            continue
        img = cv2.imdecode(np.frombuffer(candidate.screenshot(), dtype=np.uint8), cv2.IMREAD_GRAYSCALE)
        found.append(img.shape)
        for scale, method in [(1, cv2.INTER_NEAREST), (3, cv2.INTER_NEAREST), (4, cv2.INTER_CUBIC)]:
            bigger = cv2.resize(img, None, fx=scale, fy=scale, interpolation=method)
            framed = cv2.copyMakeBorder(bigger, 50, 50, 50, 50, cv2.BORDER_CONSTANT, value=255)
            value, _, _ = cv2.QRCodeDetector().detectAndDecode(framed)
            if value:
                assert value == target, 'QR differs from student invite'
                passed('QR decodes to the precise student invitation')
                return
    raise AssertionError(('could not decode QR', found))


def axe(p, stage):
    src = DEST / 'node_modules/axe-core/axe.min.js'
    if not src.exists() or URL.hostname not in {'127.0.0.1', 'localhost'}:
        return
    if not p.evaluate('typeof axe !== "undefined"'):
        p.add_script_tag(path=str(src))
    findings = p.evaluate("""async () => {
        const r=await axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
        return r.violations.map(v=>[v.id,v.nodes.length,v.nodes[0]?.target[0],v.nodes[0]?.failureSummary?.slice(0,125)]);
    }""")
    if findings:
        print('AXE', stage, safe(findings), flush=True)


def record(p, control, parent=None):
    scope = parent or p
    button(scope, control).click()
    stop = button(scope, re.compile(r'^Stop recording'))
    stop.wait_for()
    p.wait_for_timeout(1250)
    stop.click()
    button(scope, 'Remove audio').wait_for()


def listen(p, scope, label):
    waiting=button(scope,re.compile('^(Play|Pause) '+re.escape(label)))
    waiting.wait_for()
    if button(scope,'Play '+label).count():
        button(scope, 'Play ' + label).click()
    p.wait_for_function("() => [...document.querySelectorAll('audio')].some(a=>a.currentTime>0.05 && !a.paused)")
    p.evaluate("() => document.querySelectorAll('audio').forEach(a=>a.pause())")


def redacted_locators(p):
    return safe(p.evaluate("""() => [...document.querySelectorAll('button,h1,h2,h3,[role=alert],select,input,textarea')].map(el=>[el.tagName,el.getAttribute('aria-label')||el.textContent?.trim().slice(0,65),el.disabled?'disabled':'']).filter(x=>x[1]).slice(0,30)"""))


def api(request, op, key, expected=200, **fields):
    res = request.post(ENDPOINT, headers={'X-PhirSe': '1', 'Content-Type':'application/json'}, data={'op':op,'key':key,**fields}, timeout=15000)
    assert res.status == expected, (op, res.status, 'expected', expected)
    if res.status == 200:
        return res.json()


def wait_call(p, op, event):
    def match(res):
        return res.url == ENDPOINT and res.request.method == 'POST' and res.request.post_data_json.get('op') == op
    with p.expect_response(match, timeout=18000) as pending:
        event()
    res = pending.value
    assert res.status == 200, ('classroom operation', op, res.status)
    return res


def check_link(which, url):
    assert re.fullmatch(re.escape(CLASS) + r'#' + which + '=[a-f0-9]{64}', url), 'Unexpected link format ' + which
    return url.rsplit('=',1)[1]


def open_page(browser, kind, transcripts):
    mobile = kind != 'teacher'
    context = browser.new_context(viewport={'width':390,'height':844} if mobile else {'width':1366,'height':900}, is_mobile=mobile, has_touch=mobile, device_scale_factor=2 if mobile else 1, permissions=['microphone','clipboard-read','clipboard-write'])
    page = context.new_page()
    page.set_default_timeout(8500)
    page.set_default_navigation_timeout(22000)
    page.on('pageerror', lambda exc: PAGE_ERRORS.append([kind, safe(exc)[:220]]))
    page.on('console', lambda m: CONSOLE.append([kind, safe(m.text)[:180]]) if m.type=='error' else None)
    def check_res(res):
        if res.status >= 400:
            HTTP_ERRORS.append([kind,res.status,urlsplit(res.url).path])
    page.on('response',check_res)
    def mocked(route):
        req=route.request
        buf=req.post_data_buffer or b''
        if not req.headers.get('content-type','').startswith('audio/wav') or not buf.startswith(b'RIFF') or len(buf)<6500:
            PAGE_ERRORS.append([kind,'invalid transcription request'])
            route.fulfill(status=400,json={'error':'Invalid audio request'})
        else:
            spoken = [SPEECH, 'yes, but I changed it' if kind=='unclear' else 'haan', 'Seven.', 'Zero and seven.'][min(len(transcripts),3)]
            transcripts.append([kind, len(buf), spoken])
            route.fulfill(status=200,json={'text':spoken,'answer': [ '3', '', '7', '0, 7'][min(len(transcripts)-1,3)]})
    if kind=='denied':
        page.add_init_script('''navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Permission denied','NotAllowedError')}''')
    elif kind in ('voice','unclear','text'):
        # End each simulated utterance with silence so the app can stop recording unaided.
        page.add_init_script('''(() => {
            window.testTracks = []
            const mic = navigator.mediaDevices?.getUserMedia.bind(navigator.mediaDevices)
            if (!mic) return
            navigator.mediaDevices.getUserMedia = async opts => {
                const stream = await mic(opts)
                window.testTracks.push(...stream.getAudioTracks())
                return stream
            }
            const start=MediaRecorder.prototype.start
            MediaRecorder.prototype.start=function(...args){
                const track=this.stream.getAudioTracks()[0]
                if (track) {
                    track.enabled=true
                    const timer=setTimeout(()=>{track.enabled=false},2850)
                    this.addEventListener('stop',()=>clearTimeout(timer),{once:true})
                }
                return start.apply(this,args)
            }
        })()''')
    def prompt(route):
        PROMPTS.append((kind,route.request.post_data))
        route.fulfill(status=200,body=PROMPT_FIXTURE,content_type='audio/wav')
    page.route('**/api/prompt',prompt)
    page.route('**/api/sarvam',mocked)
    def verify(route):
        if route.request.method == 'POST':
            data=route.request.post_data_json
            if kind in ('unclear','denied') and data.get('op')=='submit':
                PAGE_ERRORS.append([kind,'submitted without confirmation'])
                route.abort()
                return
            if data.get('op')=='diagnose':
                route.fulfill(status=200,json={'bucket':'manual','quote':'','method':'manual','proof':''})
                return
            if data.get('op')=='submit' and data.get('consent') is True:
                # The shared live API is capped. Force manual grouping in this fixture.
                route.continue_(post_data=json.dumps({**data,'consent':False,'proof':''},separators=(',',':')))
                return
        route.continue_()
    page.route('**/api/classroom', verify)
    return page


def no_live_mic(p):
    p.wait_for_function("window.testTracks?.length > 0 && window.testTracks.every(t => t.readyState==='ended')",timeout=3200)


def fallbacks(browser,invitation):
    denied=open_page(browser,'denied',[])
    unclear_transcripts=[]
    unclear=open_page(browser,'unclear',unclear_transcripts)
    try:
        unclear.goto(invitation,wait_until='domcontentloaded')
        button(unclear,'Start voice').click()
        denied.goto(invitation,wait_until='domcontentloaded')
        button(denied,'Start voice').click()
        see(denied,'Microphone unavailable',timeout=18000)
        button(denied,'Submit answer').wait_for()
        capture(denied,'mic-denied')
        assert denied.url==invitation
        passed('microphone denial leaves manual submission available')
        see(unclear,'clear yes',timeout=63000)
        assert len(unclear_transcripts)==2 and unclear.url==invitation
        expect(unclear.get_by_label('Your answer',exact=True)).to_have_value('')
        expect(unclear.locator('textarea').first).to_have_value(SPEECH)
        no_live_mic(unclear)
        capture(unclear,'unclear')
        passed('ambiguous confirmation leaves transcript for review, stops mic and never submits')
    except Exception:
        for name,p in [('denied',denied),('unclear',unclear)]:
            try: print(name,redacted_locators(p),flush=True)
            except Exception: pass
        raise
    finally:
        for p in [denied,unclear]: p.context.close()


def submit(p):
    res=wait_call(p,'submit',lambda:button(p,'Submit answer').click())
    see(p,'Answer submitted')
    return check_link('answer',p.url),res.request.post_data_json


def retry(p):
    wait_call(p,'retry',lambda:button(p,'Check my retry').click())
    see(p,'Retry recorded')


def set_consent(p, state):
    cb=p.get_by_role('checkbox',name=re.compile('Use Sarvam',re.I))
    cb.set_checked(state)


def select_recipient(group, student_id):
    row=group.locator('article[data-student="'+student_id+'"]')
    check=row.get_by_role('checkbox',name=re.compile(r'^Include '))
    expect(check).not_to_be_checked()
    check.check()
    expect(check).to_be_checked()
    return row


def dispatch(t,group,expected_ids):
    n=len(expected_ids)
    send=button(group,re.compile(r'^Approve & send to '+str(n)+r'(?:\D|$)'))
    res=wait_call(t,'send',send.click)
    payload=res.request.post_data_json
    assert set(r['id'] for r in payload['recipients'])==set(expected_ids),'wrong recipients'
    assert res.json()['count']==n
    return payload


def test(browser):
    transcripts=[]
    t=open_page(browser,'teacher',transcripts)
    a=open_page(browser,'voice',transcripts)
    b=open_page(browser,'text',transcripts)
    req=t.context.request
    teacher_key=None
    deleted=False
    try:
        t.goto(CLASS,wait_until='networkidle')
        button(t, 'Create class').wait_for()
        expect(t.get_by_role('textbox')).to_have_count(0)
        capture(t,'create')
        axe(t,'create')
        created=wait_call(t,'create',lambda:button(t,'Create class').click())
        teacher_key=created.request.post_data_json['key']
        see(t,'Class 10 maths')
        assert check_link('teach',t.url)==teacher_key
        invitation=t.get_by_role('link',name='Open student page').get_attribute('href')
        invite_key=check_link('join',invitation)
        assert teacher_key!=invite_key
        assert len(api(req,'teacher',teacher_key)['items'])==0
        capture(t,'room')
        axe(t,'room')
        decode_qr(t, invitation)
        passed('live class created empty in isolated desktop context')
        for p in (a,b):
            p.goto(invitation,wait_until='domcontentloaded')
            button(p,'Start voice').wait_for()
        capture(a,'phone-join')
        axe(a,'join')
        expect(a.get_by_role('textbox')).to_have_count(0)
        nickname=button(a,re.compile('Edit nickname')).inner_text().strip()
        assert nickname.strip(), 'voice flow should not require typing'
        def auto_sent(r):
            return r.url==ENDPOINT and r.request.method=='POST' and r.request.post_data_json.get('op')=='submit'
        with a.expect_response(auto_sent,timeout=68000) as pending:
            button(a,'Start voice').click()
        sent=pending.value
        assert sent.status==200,('hands-free submit status',sent.status)
        first=sent.request.post_data_json
        see(a,'Answer submitted')
        ka=check_link('answer',a.url)
        assert len(transcripts)==2, 'one utterance and one confirmation required'
        assert PROMPTS[0]==('voice','question') and PROMPTS[1][1] in ('ask','confirm','divide'),PROMPTS
        assert first.get('audio') and first.get('explanation')==SPEECH and first.get('answer')=='3'
        no_live_mic(a)
        capture(a,'phone-wait')
        axe(a,'wait')
        passed('one start tap, simulated mic and silence, real WAV, mocked transcript + haan, real answer 3 submission')
        b.get_by_role('link',name='Phir Se home').click()
        button(b,'Back to class').wait_for()
        assert b.url == ROOT+'/'
        button(b,'Back to class').click()
        button(b,'Type instead').click()
        button(b,re.compile('Edit nickname')).click()
        b.get_by_label('Nickname',exact=True).fill(nickname)
        b.get_by_label('Your answer',exact=True).fill('3')
        b.locator('textarea').first.fill(WRITTEN)
        button(b,'Voice').click()
        button(b,'Start voice').wait_for()
        assert b.evaluate('window.testTracks.length === 0'), 'switching modes must not open the mic'
        button(b,'Type instead').click()
        expect(b.get_by_label('Your answer',exact=True)).to_have_value('3')
        expect(b.locator('textarea').first).to_have_value(WRITTEN)
        passed('logo goes home, Back to class restores invitation, mode switches preserve the draft')
        capture(b,'phone-type')
        kb,second=submit(b)
        assert not second.get('audio') and second.get('explanation')==WRITTEN
        assert len(set([ka,kb,teacher_key,invite_key]))==4
        s1=api(req,'student',ka)
        s2=api(req,'student',kb)
        assert 'items' not in s1 and 'invite' not in s1 and 'items' not in s2
        aid,bid=s1['item']['id'],s2['item']['id']
        assert aid!=bid
        assert s1['item']['nickname']==s2['item']['nickname']==nickname
        assert s1['item']['explanation']==SPEECH and s2['item']['explanation']==WRITTEN
        for token in [ka,kb,invite_key]:
            api(req,'teacher',token,404)
        passed('two same-name students have distinct return links and only their own answers')
        group=t.locator('section[data-group="manual"]')
        expect(group.locator('article[data-student]')).to_have_count(2,timeout=12500)
        see(t,SPEECH)
        see(t,WRITTEN)
        capture(t,'group')
        axe(t,'group')
        passed('desktop automatically receives both explanations')
        laptop = t.viewport_size
        t.set_viewport_size({'width':390, 'height':844})
        t.evaluate('window.scrollTo(0,0)')
        capture(t,'teacher-phone')
        first_quote = group.locator('.liveText').first
        expect(first_quote).to_be_in_viewport(ratio=1)
        private = t.get_by_role('button', name='Copy private teacher link')
        assert private.bounding_box()['y'] > first_quote.bounding_box()['y']
        axe(t,'teacher-phone')
        t.set_viewport_size(laptop)
        passed('first explanation visible before scrolling on a 390px phone')
        t.reload(wait_until='domcontentloaded')
        expect(group.locator('article[data-student]')).to_have_count(2)
        a.reload(wait_until='domcontentloaded')
        see(a,'Waiting for feedback')
        passed('teacher and private student page survive reload')
        text_row=t.locator('article[data-student="'+bid+'"]')
        editable=text_row.get_by_role('combobox',name=re.compile('Move '))
        t.once('dialog',lambda d:d.accept('Checking only'))
        wait_call(t,'move',lambda:editable.select_option('new'))
        expect(t.locator('section[data-group="custom:Checking only"] article')).to_have_count(1)
        wait_call(t,'move',lambda:editable.select_option('manual'))
        expect(group.locator('article[data-student]')).to_have_count(2)
        passed('teacher moves one student to a new group and back')
        row=select_recipient(group, aid)
        listen(t,row,'student recording')
        record(t,'Record reply',group)
        button(group,'Save on this device').click()
        button(group,'Saved on this device').wait_for()
        capture(t,'draft')
        sent=dispatch(t,group,[aid])
        assert sent.get('audio') and not sent.get('body','').strip()
        see(a,'Your teacher replied')
        listen(a,a,'teacher reply')
        capture(a,'phone-reply')
        axe(a,'feedback')
        see(b,'Waiting for feedback')
        rb=api(req,'student',kb)
        ra=api(req,'student',ka)
        assert rb['item']['reply'] is None and not rb['item']['spoken']
        assert ra['item']['reply'] and ra['item']['spoken']
        api(req,'listen',kb,404,id=ra['item']['reply'],kind='reply')
        passed('real voice-only teacher reply reaches only selected student and plays successfully')
        button(a,'Speak my answer').click()
        expect(a.locator('[data-spoken-value]')).to_have_text('7',timeout=19000)
        expect(a.get_by_role('textbox')).to_have_count(0)
        retry(a)
        see(a,'One solution is missing')
        capture(a,'phone-missed')
        again=t.locator('article[data-student="'+aid+'"]')
        see(again,'Needs help')
        button(again,'Reply again').wait_for(timeout=13000)
        capture(t,'missed')
        button(again,'Reply again').click()
        group.get_by_label('Suggested replies').select_option(index=1)
        button(group,'Remove audio').wait_for()
        assert api(req,'student',ka)['item']['reply']==ra['item']['reply']
        button(group,'Remove audio').click()
        passed('saved clip is suggested, loads as a draft and never auto-sends')
        button(group,'Add text').click()
        group.get_by_label(re.compile('Written reply')).fill(FOLLOWUP)
        revised=dispatch(t,group,[aid])
        assert not revised.get('audio') and revised['body']==FOLLOWUP
        see(a,FOLLOWUP)
        assert not api(req,'student',ka)['item']['retry']
        passed('incomplete retry reaches teacher, different written explanation resets only that retry')
        button(a,'Speak my answer').click()
        answer=a.locator('[data-spoken-value]')
        expect(answer).to_have_text(re.compile(r'^\s*0\s*,\s*7\s*$'),timeout=37000)
        retry(a)
        see(a,'Correct on retry')
        assert len(transcripts)==4
        assert ('voice','retry') in PROMPTS
        passed('no typing on voice phone, two spoken retries with mocked "Zero and seven" produces a correct recorded retry')
        select_recipient(group,bid)
        button(group,'Add text').click()
        group.get_by_label(re.compile('Written reply')).fill(PERSONAL)
        dispatch(t,group,[bid])
        see(b,PERSONAL)
        button(b,'Type instead').click()
        b.get_by_label('New answer',exact=True).fill('0, 7')
        button(b,'Voice').click()
        expect(b.locator('[data-spoken-value]')).to_have_text('0, 7')
        button(b,'Type instead').click()
        expect(b.get_by_label('New answer',exact=True)).to_have_value('0, 7')
        retry(b)
        see(b,'Correct on retry')
        a.reload(wait_until='domcontentloaded')
        see(a,'Correct on retry')
        see(a,FOLLOWUP)
        assert PERSONAL not in a.locator('main').inner_text()
        assert FOLLOWUP not in b.locator('main').inner_text()
        assert all(x['result']=='yes' for x in api(req,'teacher',teacher_key)['items'])
        capture(a,'phone-correct')
        t.reload(wait_until='domcontentloaded')
        see(t,'Class 10 maths')
        capture(t,'results')
        passed('text-only feedback and retries persist independently across reloads')
        if URL.hostname in ('127.0.0.1','localhost') and '--quick' not in sys.argv:
            fallbacks(browser,invitation)
            assert len(api(req,'teacher',teacher_key)['items'])==2
        # Stop successful clients polling just before verifying deletion.
        a.context.close()
        b.context.close()
        t.once('dialog',lambda d:d.accept())
        wait_call(t,'delete',lambda:button(t,'Delete class').click())
        deleted=True
        for op,key in [('teacher',teacher_key),('student',ka),('student',kb),('info',invite_key)]:
            api(req,op,key,404)
        passed('teacher deletes class, all links invalidated')
        assert not PAGE_ERRORS and not CONSOLE and not HTTP_ERRORS,(PAGE_ERRORS, CONSOLE, HTTP_ERRORS)
        passed('no unhandled errors, HTTP failures or horizontal overflow across '+str(len(SNAPSHOTS))+' screens')
    except Exception:
        for name,p in [('teacher',t),('a',a),('b',b)]:
            try: print(name,redacted_locators(p),flush=True)
            except Exception: pass
        print('Error logs',safe((PAGE_ERRORS, CONSOLE, HTTP_ERRORS)),flush=True)
        raise
    finally:
        if teacher_key and not deleted:
            api(req,'delete',teacher_key)
            print('Test room removed',flush=True)


def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='msedge',headless=True,args=BROWSER_ARGS)
        try:
            test(browser)
            print('COMPLETE',len(DONE),'checks. Edge desktop and mobile emulation with mocked speech, prompts and manual grouping.',flush=True)
        finally:
            browser.close()


if __name__=='__main__':
    try: main()
    except Exception:
        print(safe(traceback.format_exc())[-1600:],flush=True)
        sys.exit(1)
