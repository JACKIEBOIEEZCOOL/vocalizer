"""Run locally with python scripts/sample_voice_test.py http://127.0.0.1:8871.

Synthetic microphone in Edge. The prompt, transcription and analysis routes are
intercepted. This exercises the real controls without using provider credits.
"""
from playwright.sync_api import expect, sync_playwright

from browser_test import (
    BROWSER_ARGS, CONSOLE, HTTP_ERRORS, PAGE_ERRORS, PROMPTS, ROOT, SPEECH,
    axe, button, no_live_mic, open_page, see,
)


def sample(browser):
    page = open_page(browser, 'voice', [])
    follow = 'I only wrote the positive value.'
    lines = iter(['Zero and seven.', follow, SPEECH])
    calls = []

    def speech(route):
        req = route.request
        if req.headers['content-type'].startswith('application/json'):
            payload = req.post_data_json
            assert payload == {'answer': '3', 'text': SPEECH}
            calls.append('analysis')
            route.fulfill(json={'label': 'divide', 'quote': 'cancelled x'})
        else:
            assert req.post_data_buffer.startswith(b'RIFF')
            calls.append('audio')
            line = next(lines)
            turn, answer = {'Zero and seven.': ('retry','0, 7'), follow: ('followup',''), SPEECH: ('explain','3')}[line]
            assert req.headers.get('x-phirse-turn') == turn
            route.fulfill(json={'text': line, 'answer': answer})

    def click(name):
        button(page, name).click()

    def no_fields():
        expect(page.get_by_role('textbox')).to_have_count(0)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')

    def speak(label, expected):
        no_fields()
        expect(button(page, label)).to_be_visible()
        assert button(page, label).bounding_box()['height'] < 96
        click(label)
        page.locator('.stop').wait_for(timeout=10000)
        expect(page.locator('[data-spoken-value]')).to_have_text(expected, timeout=20000)
        no_live_mic(page)
        no_fields()

    page.route('**/api/sarvam', speech)
    try:
        page.goto(ROOT + '/demo', wait_until='networkidle')
        tara = page.locator('.directoryBlock').filter(has_text='Tara')
        expect(tara.locator('.directoryTitle')).to_contain_text('Ask a follow-up')
        for _ in range(3):
            page.locator('.decision .primary').click()
        languages=set()
        for _ in range(3):
            no_fields()
            click('Preview & send')
            for text in page.locator('dialog .replyVersions strong').all_text_contents():
                languages.add(text.split(' · ')[0])
            page.locator('dialog .primary').click()
        assert len(languages)==10, languages
        page.locator('.retry').wait_for()
        assert not calls and not PROMPTS, 'Preview should never spend speech credits'
        speak('Speak my answer', '0, 7')
        click('Check answer')
        see(page, 'Answered correctly on retry')
        print('PASS sample spoken retry with no keyboard')
        page.locator('.smallSwitch select').select_option(index=4)
        speak('Speak my next step', follow)
        click('Return to teacher review')
        see(page, follow)
        assert [name for _, name in PROMPTS] == ['retry', 'followup']
        print('PASS spoken follow-up visible to teacher')
        click('Try answering')
        no_fields()
        axe(page, 'sample microphone')
        click('Record explanation')
        page.locator('.stop').wait_for()
        page.wait_for_timeout(1350)
        page.locator('.stop').click()
        see(page, 'Remove audio')
        no_live_mic(page)
        click('Transcribe & edit')
        see(page, 'Allow Sarvam processing')
        assert calls == ['audio', 'audio'], 'Recording must stay local until consent'
        page.get_by_role('checkbox').check()
        click('Transcribe & edit')
        see(page, 'Answer · 3')
        no_fields()
        click('Analyse with Sarvam')
        click('Review as teacher')
        see(page, 'Live Sarvam')
        assert calls == ['audio', 'audio', 'audio', 'analysis']
        assert not PAGE_ERRORS and not CONSOLE and not HTTP_ERRORS, (PAGE_ERRORS, CONSOLE, HTTP_ERRORS)
        print('PASS sample voice explanation to parsed answer and teacher review, consent enforced')
    finally:
        page.context.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='msedge', headless=True, args=BROWSER_ARGS)
        try:
            sample(browser)
        finally:
            browser.close()
