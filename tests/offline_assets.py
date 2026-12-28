"""Verify the installed shell under host errors and a cold, offline launch."""

import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
from browser_server import game_server

ROOT = Path(__file__).resolve().parents[1]
RUNTIME_ASSETS = {'/', '/static/manifest.webmanifest', '/static/Jersey10.ttf'} | {
    '/' + f.relative_to(ROOT).as_posix()
    for pattern in ('static/*.js', 'static/*.css', 'static/art/*.png', 'static/art/*.svg')
    for f in ROOT.glob(pattern) if f.name != 'sw.js'
} | {'/static/shared/' + f.stem + '.js' for f in (ROOT / 'shared').glob('*.ts')}


def assert_art(page, animated=True):
    logo = page.locator('h1 picture img')
    expect(logo).to_be_visible()
    page.wait_for_function('''suffix => {
      const img = document.querySelector('h1 picture img')
      return img.currentSrc.endsWith(suffix) && img.naturalWidth === 210
    }''', arg='/logo-animated.png' if animated else '/logo.png')
    page.locator('[data-op=profile]').tap()
    expect(page.locator('.dogs img')).to_have_count(24)
    page.wait_for_function('''() => [...document.querySelectorAll('.dogs img')]
      .every(img => img.complete && img.naturalWidth === 60)''')
    page.locator('[data-op=close]').tap()


def check(browser):
    with game_server('offline-assets') as url:
        context = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True)
        setup = context.new_page()
        setup.goto(url)
        setup.wait_for_function('!!navigator.serviceWorker.controller')
        cached = setup.evaluate('''async () => {
          const keys = (await caches.keys()).filter(key => key.startsWith('zoomies-shell-'))
          if (keys.length !== 1) throw Error(keys.join(','))
          return (await (await caches.open(keys[0])).keys()).map(req => new URL(req.url).pathname)
        }''')
        assert RUNTIME_ASSETS <= set(cached), sorted(RUNTIME_ASSETS - set(cached))
        assert all(path == '/' or path.startswith('/static/') for path in cached)
        # The app hasn't opened Settings. A failing host must not break a
        # first request for a portrait, a fresh launch, or a query-string link.
        context.request.get(url + '__test__/outage')
        assert context.request.get(url).status == 503
        assert_art(setup)  # Art also loads when the already-open tab stays online.
        broken_host = context.new_page()
        failed = []
        broken_host.on('pageerror', lambda e: failed.append(str(e)))
        assert broken_host.goto(url).from_service_worker
        assert_art(broken_host)
        assert broken_host.goto(url + '?source=installed').from_service_worker
        assert broken_host.evaluate('navigator.onLine')
        assert_art(broken_host)
        assert not failed, failed
        setup.close()
        broken_host.close()
        context.set_offline(True)
    # Stop the server too: no cached HTTP errors or live multiplayer data can
    # help this fresh tab. An invite still opens a usable Home screen.
    offline = context.new_page()
    assert offline.goto(url + '?room=ABCDE').from_service_worker
    assert urlsplit(offline.url).query == 'room=ABCDE'
    expect(offline.locator('#offline')).to_be_visible()
    assert_art(offline)
    for op in ('create', 'browse'):
        offline.locator(f'[data-op={op}]').tap()
        expect(offline.locator('#toast')).to_contain_text('Play solo')
    offline.emulate_media(reduced_motion='reduce')
    assert_art(offline, animated=False)
    offline.locator('.park-link').tap()
    offline.locator('[data-op=today]').tap()
    offline.locator('.dash-link').tap()
    expect(offline.locator('.dash-hud span')).to_have_text('0 / 12')
    offline.locator('header [data-op=home]').tap()
    offline.locator('[data-op=quick]').tap()
    offline.locator('[data-op=deal]').tap()
    expect(offline.locator('.table')).to_be_visible()
    assert 'room=' not in urlsplit(offline.url).query
    assert offline.reload().from_service_worker
    expect(offline.locator('[data-op=resume]')).to_be_visible()
    context.close()


with sync_playwright() as pw:
    for engine, options in ((pw.chromium, {'executable_path': os.getenv('CHROMIUM', '/usr/bin/chromium')}),
                            (pw.webkit, {})):
        with engine.launch(**options) as browser:
            check(browser)
        print(f'{engine.name}: Complete precache, host errors, offline deep link, art, Settings and Dash passed')
