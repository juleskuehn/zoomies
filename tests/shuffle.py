"""Resume just before a Fetch shuffle and verify the countdown and input gate."""
import os
from playwright.sync_api import expect, sync_playwright
from browser_server import game_server


def check(browser, url):
    page = browser.new_page(viewport={'width': 320, 'height': 568}, is_mobile=True, has_touch=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url)
    page.locator('.park-link').tap()
    page.locator('[data-op="race:0"]').tap()
    page.locator('[data-op=pause]').tap()
    page.evaluate('''() => {
      const r = JSON.parse(sessionStorage['zoomies.quick.v1'])
      r.start = r.pausedAt - 29.5
      r.stall = r.start + 30
      r.players[0].hand.reserve = [9, 0]
      r.players[1].due += 30
      sessionStorage['zoomies.quick.v1'] = JSON.stringify(r)
    }''')
    page.reload()
    page.locator('[data-op=resume]').tap()
    countdown = page.locator('.countdown.shuffle')
    expect(countdown).to_contain_text('Shuffling')
    expect(page.locator('.quip')).to_have_count(0)
    page.touchscreen.tap(302, 485)
    expect(page.locator('.wood span')).to_have_text('25')
    countdown.wait_for(state='detached')
    page.locator('.wood').tap()
    expect(page.locator('.wood span')).to_have_text('22')
    assert not errors, errors
    page.close()


with game_server() as url, sync_playwright() as pw:
    with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium')) as chrome:
        check(chrome, url)
    with pw.webkit.launch() as webkit:
        check(webkit, url)
    print('Fetch shuffle and recovery passed in Chromium and WebKit')
