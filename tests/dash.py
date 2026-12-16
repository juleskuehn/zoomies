"""Clear today's dash with touch input. No hooks into the board or timers."""
import os, re
from playwright.sync_api import expect, sync_playwright
from browser_server import game_server


def run(browser, url):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    page.set_default_timeout(3200)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script('''Object.defineProperty(navigator, 'share', {value: undefined});
      Object.defineProperty(navigator, 'clipboard', {value: { writeText: str => window.clip = str }})''')
    page.goto(url)
    page.locator('.park-link').tap()
    page.locator('.dash-link').tap()
    for hard in [False, True]:
        if hard:
            page.locator('[data-op="dash:hard"]').tap()
            expect(page.locator('.dash-hud small')).not_to_contain_text('Best:')
        expect(page.locator('.dash-hud time')).to_have_text('0.00s')
        page.evaluate('document.fonts.ready')
        for w, h in [(320, 568), (390, 844), (740, 370), (1440, 900)]:
            page.set_viewport_size({'width': w, 'height': h})
            page.wait_for_timeout(80)
            page.evaluate('''() => {
                const nodes = [...document.querySelectorAll('.dash-hud, .face, header button')]
                const rects = nodes.map(n => n.getBoundingClientRect())
                for(const [i, a] of rects.entries()) {
                    if(a.top<0 || a.left<0 || a.right>innerWidth || a.bottom>innerHeight)throw Error('offscreen')
                    for(const b of rects.slice(i+1)) {
                        if(a.left<b.right && b.left<a.right && a.top<b.bottom && b.top<a.bottom)throw Error('overlap '+innerWidth)
                    }
                }
            }''')
        page.set_viewport_size({'width': 390, 'height': 844})
        def visible():
            return page.evaluate('''() => {
              const cards = s => [...document.querySelectorAll(s)].filter(el=>el.offsetWidth>0).map(el=> {
                const c = el.querySelector('.face')
                return c && Number(c.className.match(/c([0-3])/)[1])*10 + Number(c.querySelector('b').textContent)
              })
              return [cards('.stacks .slot'), cards('.lane')]
            }''')
        initial = visible()
        assert list(map(len, initial)) == ([5, 8] if hard else [3, 4])
        def clear(friend=False):
            for i in range(12):
                stacks, lanes = visible()
                src, dst = next((s, lanes.index(card-1)) for s, card in enumerate(stacks) if card and card-1 in lanes)
                page.locator('.stacks .slot').nth(src).tap()
                page.locator('.lane').nth(dst).tap()
                expect(page.locator('.dash-hud span')).to_have_text(f'{i+1} / 12')
                if friend and i == 2:
                    expect(page.locator('.friend b')).to_contain_text('Friend ')
                    expect(page.locator('.dash-hud small')).to_have_text(re.compile('ahead|behind|Tied'))
        clear()
        expect(page.locator('dialog h2')).to_have_text('Dash complete!')
        key = 'zoomies.dash.hard.v1' if hard else 'zoomies.dash.v1'
        saved = page.evaluate("key => JSON.parse(localStorage[key])", key)
        assert len(saved['splits']) == 12 and saved['splits'][0] == 0 < saved['splits'][-1]
        assert not page.evaluate("localStorage['zoomies.park.v1']")
        def share():
            page.locator('[data-op=challenge]').tap()
            expect(page.locator('[data-op=challenge]')).to_contain_text('Link copied')
            return page.evaluate('clip')
        link = share()
        assert link.startswith(url.rstrip('/') + '/#dash=2' + ('h' if hard else 'n'))
        page.locator('dialog [data-op^=dash]').tap()
        expect(page.locator('.dash-hud small')).to_contain_text('Best:')
        assert visible() == initial
    page.goto(url + '?test=friend')
    page.goto(link)
    expect(page.locator('.friend b')).to_contain_text('Hard')
    assert visible() == initial
    clear(True)
    expect(page.locator('.dash-result')).to_contain_text('Friend:')
    page.locator('dialog [data-op^=dash]').tap()
    expect(page.locator('.friend b')).to_contain_text('Hard')
    page.locator('header [data-op=home]').tap()
    record = page.evaluate('key => localStorage[key]', key)
    page.goto(link.replace(str(saved['day']), str(saved['day']-1)))
    expect(page.locator('.friend b')).to_contain_text('Hard')
    assert visible() != initial
    clear(True)
    assert str(saved['day']-1) in share()
    assert page.evaluate('key => localStorage[key]', key) == record
    page.locator('dialog [data-op=home]').tap()
    page.reload()
    page.locator('.park-link').tap()
    expect(page.locator('.dash-link')).to_contain_text('Best:')
    assert not errors, errors
    page.close()


with game_server() as url, sync_playwright() as pw:
    with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium')) as chrome:
        run(chrome, url)
    with pw.webkit.launch() as webkit:
        run(webkit, url)
    print('Daily Dash touch controls, timer, replay and best time passed')
