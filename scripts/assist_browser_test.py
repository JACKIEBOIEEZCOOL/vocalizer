"""Teacher review and reuse against scripts/dialogue-local.json. Never contacts a provider."""
from browser_test import ROOT, CLASS, api, button, sync_playwright, expect
from pathlib import Path
import secrets
import re

def audit(page, selector):
    source=Path(__file__).resolve().parents[2]/'check-ui/node_modules/axe-core/axe.min.js'
    if source.exists():
        page.add_script_tag(path=str(source))
        issues=page.evaluate("""async selector => (await axe.run(selector,{runOnly:{type:'tag',
            values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>v.id)""",selector)
        assert not issues,issues
        print('PASS axe',selector)

def key():
    return secrets.token_hex(32)

def test(browser,req,teacher):
    lesson=dict(question='Find the area of a square with side 9.',answer='81',language='en',
                retry='Find the area of a square with side 4.',retryAnswer='16',
                mistakes=[dict(title='Perimeter',description='Added the sides.',hint='What covers the inside?')])
    api(req,'create',teacher,title='Synthetic class',lesson=lesson)
    roster=lambda:api(req,'teacher',teacher)
    invite=roster()['invite']
    def answer(name,explanation,consent):
        ticket=key()
        api(req,'submit',invite,ticket=ticket,nickname=name,answer='36',explanation=explanation,consent=consent)
        return ticket
    def read(ticket):
        return api(req,'student',ticket)['item']
    original=answer('First','I remember the sides.',True)
    private=answer('PRIVATE','I remember the sides.',False)
    failed=answer('Second','Bad quote',True)
    revoked=answer('Third','I remember the sides.',True)
    api(req,'clarify',revoked,detail='I added the four sides.',rev=1,consent=False)
    for detail in ['I simplified.','I cannot recall.']:
        api(req,'clarify',original,detail=detail,rev=read(original)['rev'],consent=True)
    row=read(original)
    assert 'review' not in row and row['method']=='manual'
    check=dict(bucket='manual',id=row['id'],rev=row['rev'])
    for unauthorized in [invite,original]:
        api(req,'compare',unauthorized,expected=404,**check)
        api(req,'related',unauthorized,expected=404,bucket='mistake-0',topics=['a'])
    for ticket in [private,revoked]:
        item=read(ticket)
        api(req,'compare',teacher,expected=409,bucket='manual',id=item['id'],rev=item['rev'])
    assert [s['review'] for s in roster()['items'] if s['id']==row['id']]==['limit']
    api(req,'send',teacher,expected=409,body='Too early',lang='English',bucket='manual',
        recipients=[{k:read(t)[k] for k in ['id','rev']} for t in [original,private]])
    assert not read(original)['reply'] and not read(private)['reply']
    print('PASS teacher-only access, consent withdrawal, hidden review data and blocked unreviewed group send')
    t=browser.new_page(viewport={'width':1280,'height':850})
    t.set_default_timeout(7000)
    calls=[]
    def track(request):
        if request.url.endswith('/api/classroom'):
            data=request.post_data_json
            if data.get('op') in ('compare','related'):
                calls.append(data['op'])
    t.on('request',track)
    t.goto(CLASS+'#teach='+teacher)
    t.locator('[data-review=limit]').wait_for()
    assert not calls
    button(t,re.compile('Check this explanation')).click()
    flagged=t.locator('[data-review=limit]')
    expect(flagged).to_be_focused()
    expect(flagged.get_by_role('checkbox')).to_be_disabled()
    button(flagged,'Compare groups · Prism').click()
    expect(flagged.get_by_text('Prism · No clear match',exact=True)).to_be_visible()
    expect(flagged.locator('.scoreLine')).to_have_count(0)
    expect(flagged.get_by_role('checkbox')).to_be_disabled()
    assert read(original)['rev']==row['rev'] and not read(original)['reply']
    audit(t,'[data-review=limit]')
    waiting=answer('Waiting','I remember the sides.',True)
    pending=t.locator('[data-review=waiting]')
    button(pending,'Compare groups · Prism').click()
    expect(pending.locator('.scoreLine').first).to_contain_text('60%')
    assert not read(waiting)['reply']
    other=t.locator('[data-review=unclear]')
    button(other,'Compare groups · Prism').click()
    expect(other.get_by_role('alert')).to_be_visible()
    button(other,'Keep in group').click()
    expect(other).to_have_count(0)
    flagged.get_by_role('combobox').select_option('mistake-0')
    moved=t.locator('[data-group=mistake-0]')
    moved.get_by_role('checkbox').check()
    api(req,'compare',teacher,expected=409,**check)
    print('PASS Prism estimates use probability, no silent move, outage fallback, explicit keep or change')
    await_seed="""async () => {
      const db = await new Promise((ok,no)=>{
        const q=indexedDB.open('phirse-library',1)
        q.onupgradeneeded=()=>q.result.createObjectStore('clips',{keyPath:'id'})
        q.onsuccess=()=>ok(q.result);q.onerror=no
      })
      const tx=db.transaction('clips','readwrite')
      for(const [id,title,description,question,lang] of [
        ['wrong','Perimeter','Added the sides.','Another exercise','Tamil'],
        ['match','Perimeter','Added the sides.','Find the area of a square with side 9.','English'],
        ['other','Boundary','Summing the edges.','Find surface coverage','English'],
        ['legacy','Perimeter',undefined,undefined,'English']]){
        tx.objectStore('clips').put({id,title,description,question,lang,body:'PRIVATE '+id})
      }
      await new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=no})
      db.close()
    }"""
    t.evaluate(await_seed)
    t.reload()
    moved.get_by_role('checkbox').check()
    selector=moved.get_by_label('Suggested replies')
    expect(selector.locator('option')).to_have_count(2)
    assert selector.locator('option').last.get_attribute('value')=='match'
    panel=moved.locator('.replyFinder')
    panel.locator('summary').press('Enter')
    expect(panel.locator('article')).to_have_count(4)
    assert calls==['compare']*3
    button(panel,'Find similar replies · Sarvam').click()
    expect(panel.locator('article').nth(1)).to_contain_text('Boundary')
    assert calls==['compare']*3+['related']
    for width in [1280,390,320]:
        t.set_viewport_size({'width':width,'height':840})
        assert t.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
        assert panel.evaluate('el=>el.scrollWidth<=el.clientWidth'),width
    audit(t,'.replyFinder')
    panel.get_by_label('Filter by language').select_option('Tamil')
    expect(panel.locator('article')).to_have_count(1)
    expect(panel.locator('article')).to_contain_text('Another exercise')
    panel.get_by_label('Filter by language').select_option('')
    button(panel.locator('article').filter(has_text='Boundary'),'Use for Perimeter').click()
    expect(panel.locator('summary')).to_be_focused()
    expect(moved.get_by_label('Written reply (optional)')).to_have_value('PRIVATE other')
    assert not read(original)['reply']
    button(moved,'Approve & send to 1').click()
    expect(moved.get_by_text('Reply again',exact=True)).to_be_visible()
    assert read(original)['body']=='PRIVATE other' and not read(private)['reply']
    print('PASS same-title mismatch, exact selection, private draft exclusion, semantic ordering, language filter, mobile, approval')
    t.close()

with sync_playwright() as p:
    req=p.request.new_context(base_url=ROOT)
    assert req.get(ROOT+'/healthz',headers={'x-offline-test':'1'}).status==204
    b=p.chromium.launch(channel='msedge',headless=True)
    teacher=key()
    try:
        test(b,req,teacher)
    finally:
        b.close()
        api(req,'delete',teacher)
