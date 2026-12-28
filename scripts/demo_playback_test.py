"""Static demo, no mic or provider requests. Exercise the browser player against synthetic WAVs."""
from pathlib import Path
import json
import sys
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

root = sys.argv[1].rstrip('/')
assert urlsplit(root).hostname in ('localhost', '127.0.0.1', 'phir-se-classroom.jackieboieezcool.workers.dev')
entries = json.loads((Path(__file__).resolve().parents[1] / 'app/examples.json').read_text('utf8'))
assert len(set(x['language'] for x in entries)) == 10
assert all(e['quote'] in e['text'] for e in entries)
errors, calls = [], []
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='msedge', headless=True, args=['--mute-audio'])
    p = b.new_page(viewport={'width': 1366, 'height': 900})
    p.set_default_timeout(11000)
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.route('**/api/**', lambda r: (calls.append(r.request.url), r.abort()))
    # Delay only the initial audio fetch. An earlier release swapped src mid-playback.
    p.add_init_script("""const fetchFile = window.fetch;
      window.fetch = async (...args) => {
        const res = await fetchFile(...args)
        if (String(args[0]).includes('examples/1.wav')) await new Promise(r=>setTimeout(r,1100))
        return res
      }""")
    p.goto(root + '/demo')
    play = p.locator('.recordDetail .play')
    track = p.locator('.recordDetail audio')
    position = p.locator('.recordDetail input[type=range]')
    p.locator('.recordDetail').wait_for()
    expect(play).to_be_enabled()
    play.click()
    p.wait_for_timeout(1580)
    assert track.evaluate('a => !a.paused && a.currentTime > 1')
    play.click()
    assert track.evaluate('a => a.paused')
    play.click()
    p.wait_for_function("document.querySelector('.recordDetail audio').currentTime > 1.65")
    print('PASS delayed start, pause and resume')
    for e in entries:
        old = track.element_handle()
        p.locator('.queuePane .rowName').filter(has_text=e['name']).click()
        expect(p.locator('#active-person')).to_have_text(e['name'])
        if e != entries[0]:
            assert old.evaluate('a => a.paused'), 'previous clip kept playing'
        expect(play).to_be_enabled()
        p.wait_for_function("document.querySelector('.recordDetail audio').readyState >= 1")
        duration = track.evaluate('a => a.duration')
        assert abs(duration-e['duration']) < .06, (duration, e['duration'])
        assert track.evaluate('a=>!a.error')
        if p.locator('.recordDetail .excerpt').count():
            p.locator('.recordDetail .excerpt').click()
            p.wait_for_function("document.querySelector('.recordDetail audio').currentTime > 0")
            p.wait_for_function("document.querySelector('.recordDetail audio').paused")
            assert track.evaluate('a=>a.ended || a.currentTime < 0.1')
        position.focus()
        position.press('Home')
        play.click()
        p.wait_for_function("document.querySelector('.recordDetail audio').currentTime > .14")
        position.press('ArrowRight')
        p.locator('.recordDetail .speed').click()
        assert track.evaluate('a=>a.playbackRate === 1.25 && !a.paused')
        print('PASS', e['name'],e['language'],round(duration,2),flush=True)
    p.set_viewport_size({'width':390,'height':844})
    assert p.locator('.sampleVoices button').count()==10
    for chip in p.locator('.sampleVoices button').all():
        chip.click()
        expect(chip).to_have_attribute('aria-pressed','true')
        p.wait_for_function("document.querySelector('.recordDetail audio').currentTime > .1")
    expect(play).to_be_enabled()
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors and not calls,(errors,calls)
    print('PASS mobile switching, all clips, no API calls')
    b.close()
