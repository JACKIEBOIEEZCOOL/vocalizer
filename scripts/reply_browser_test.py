"""Local classroom with two phones, one teacher and a stubbed Sarvam endpoint.
Run with the browser_test.py dependencies and a migrated local worker.
"""
import json
import secrets
import re
from pathlib import Path
from browser_test import api, record, BROWSER_ARGS, CLASS, ROOT, ENDPOINT, button, sync_playwright, expect

copy = json.loads((Path(__file__).resolve().parents[1] / 'app/ui-strings.json').read_text('utf8'))
source = 'What if x = 0?'
translated = 'x = 0 అయితే ఏమవుతుంది?'
custom = 'x = 0 అయినప్పుడు ఏమవుతుంది?'
teacher = secrets.token_hex(32)
calls = []

def intercept(route):
    if route.request.url == ROOT+'/api/sarvam':
        assert route.request.headers['x-phirse-turn'] == 'reply'
        assert route.request.headers['x-phirse-language'] == 'en'
        assert route.request.post_data_buffer.startswith(b'RIFF')
        return route.fulfill(json={'text':source})
    if route.request.url != ENDPOINT:
        return route.abort()
    data = route.request.post_data_json
    if data['op'] == 'translate':
        calls.append(data)
        assert data['body'] == source and data['from'] == 'en'
        if data['to'] == 'te':
            return route.fulfill(json={'translation': translated})
        return route.fulfill(status=429, json={'error':'No quota'})
    assert data['op'] not in ['generate','diagnose'] and not data.get('consent')
    route.continue_()

def run(browser, request):
    invite = api(request, 'teacher', teacher)['invite']
    pages = []
    for lang in ['te','ta']:
        phone = browser.new_page(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True)
        phone.route('**/api/**', intercept)
        phone.goto(CLASS+'#join='+invite)
        phone.get_by_label('Voice language',exact=True).select_option(lang)
        button(phone,copy[lang]['Type instead']).click()
        phone.get_by_label(copy[lang]['Your answer'],exact=True).fill('3')
        phone.locator('textarea').first.fill('I only checked 3.')
        button(phone,copy[lang]['Submit answer']).click()
        phone.get_by_text(copy[lang]['Answer submitted'], exact=True).wait_for()
        pages.append(phone)
    t = browser.new_page(viewport={'width':1280,'height':900})
    t.route('**/api/**',intercept)
    t.goto(CLASS+'#teach='+teacher)
    group=t.locator('[data-group=manual]')
    expect(group.locator('article')).to_have_count(2)
    for check in group.get_by_role('checkbox').all():
        check.check()
    record(t,'Record reply',group)
    button(group,'Transcribe recording · Sarvam').click()
    original=group.get_by_label('Written reply (optional)')
    expect(original).to_have_value(source)
    original.press('Tab')
    translate=button(group,'Translate · Telugu · Sarvam')
    expect(translate).to_be_focused()
    assert translate.evaluate('el => getComputedStyle(el).outlineStyle !== "none"')
    translate.press('Enter')
    draft=group.get_by_role('textbox',name=re.compile('Check the maths.*Telugu'))
    expect(draft).to_have_value(translated)
    expect(draft).to_be_focused()
    draft.press('Tab')
    button(group,'Use original · English').press('Enter')
    expect(translate).to_be_focused()
    translate.press('Enter')
    expect(draft).to_have_value(translated)
    assert len(calls)==1
    draft.fill(custom)
    button(group,'Translate · Tamil · Sarvam').click()
    expect(group.get_by_role('alert')).to_contain_text('Translation unavailable')
    expect(original).to_have_value(source)
    expect(draft).to_have_value(custom)
    assert len(calls)==2
    original.fill('What happens when x = 0?')
    expect(draft).to_have_value(custom)
    expect(button(group,'Approve & send to 2')).to_be_disabled()
    original.fill(source)
    expect(button(group,'Approve & send to 2')).to_be_enabled()
    assert not any(s['reply'] for s in api(request,'teacher',teacher)['items'])
    for width in (1280,390,320):
        t.set_viewport_size({'width':width,'height':800})
        assert t.evaluate('document.documentElement.scrollWidth <= innerWidth'),width
        assert group.locator('.liveComposer').evaluate('e=>e.scrollWidth<=e.clientWidth'),width
    axe_source=Path(__file__).resolve().parents[2]/'check-ui/node_modules/axe-core/axe.min.js'
    if axe_source.exists():
        t.add_script_tag(path=str(axe_source))
        violations=t.evaluate("""async () => (await axe.run('.liveComposer',{runOnly:{type:'tag',
            values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>v.id)""")
        assert not violations,violations
        print('PASS composer axe checks')
    button(group,'Approve & send to 2').click()
    expect(pages[0].get_by_text(custom,exact=True)).to_be_visible(timeout=12000)
    expect(pages[1].get_by_text(source,exact=True)).to_be_visible(timeout=12000)
    assert not pages[1].get_by_text(custom,exact=True).count()
    pages[0].locator('details').filter(has_text=source).locator('summary').click()
    expect(pages[0].get_by_text(source,exact=True)).to_be_visible()
    print('PASS phone language selection, keyboard focus, cached translation, manual edit, fallback, one approval, original and language isolation')

with sync_playwright() as p:
    req=p.request.new_context(base_url=ROOT)
    b=p.chromium.launch(channel='msedge',headless=True,args=BROWSER_ARGS)
    api(req,'create',teacher,title='Local language test')
    try:
        run(b,req)
    finally:
        b.close()
        api(req,'delete',teacher)
