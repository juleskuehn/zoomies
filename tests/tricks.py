"""Solve Stack tricks with both refill settings, including the dead end."""
import os
from browser_server import game_server
from playwright.sync_api import sync_playwright, expect


def solve(browser, url, auto, width, height):
    p = browser.new_page(viewport=dict(width=width, height=height), is_mobile=True, has_touch=True)
    p.set_default_timeout(3500)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    tap = lambda op: p.locator(f'[data-op="{op}"]').tap()
    source = lambda i: p.locator(f'[data-src="{i}"]').tap()

    def play(*indices):
        for i in indices:
            source(i)

    p.goto(url)
    if auto:
        tap('league')
    else:
        tap('profile')
        p.locator('[name="autoFill"]').uncheck()
        p.locator('#edit button.primary').tap()
        tap('help')
    tap('tricks:0')
    for level in range(3):
        assert p.evaluate('''() => {
          const prompt = document.querySelector('.trick-guide').getBoundingClientRect()
          const hand = document.querySelector('.hand').getBoundingClientRect()
          return prompt.top >= 42 && (prompt.bottom < hand.top || prompt.right < hand.left) && hand.right <= innerWidth
        }''')
        if level == 0:
            play(3, 0, 3, 0)
        elif level == 1:
            play(0, 1)
            if not auto:
                source(0)
            play(3, 0)
        else:
            play(2, 1)
            if not auto:
                source(2)
            expect(p.locator('.trick-guide')).to_contain_text('No moves left')
            tap('undo')
            if not auto:
                tap('undo')
            play(1, 0)
            if not auto:
                source(1)
            play(2, 0)
            if not auto:
                source(2)
            play(5, 2, 5, 2)
        expect(p.locator('.trick-guide')).to_contain_text('Not a single card')
        if level < 2:
            tap(f'tricks:{level + 1}')
    p.locator('.trick-guide button').tap()
    expect(p.locator('.welcome')).to_be_visible()
    assert not p.evaluate('localStorage["zoomies.park.v1"]')
    assert not errors, errors
    p.close()


with game_server() as url, sync_playwright() as pw:
    for browser in [pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium')), pw.webkit.launch()]:
        solve(browser, url, True, 740, 320)
        solve(browser, url, False, 320, 568)
        browser.close()
    print('Stack tricks: real moves, dead end, undo, manual refills and no XP passed')
