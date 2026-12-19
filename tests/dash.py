"""Clear today's dash with touch input. No hooks into the board or timers."""
import os
from playwright.sync_api import expect, sync_playwright
from browser_server import game_server


def run(browser, url):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    page.set_default_timeout(3200)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url)
    def today():
        page.locator('.park-link').tap()
        page.locator('[data-op=today]').tap()

    for hard in [False, True]:
        if hard:
            # Leveling up after opening the daily deal leaves the layout locked.
            page.evaluate('''async () => {
              const {emptyProgress} = await import('/static/shared/progress.js')
              localStorage['zoomies.park.v1'] = JSON.stringify({...emptyProgress(), xp:130})
            }''')
            page.reload()
            today()
            expect(page.locator('.dash-link')).to_contain_text('Best:')
            page.locator('.dash-link').tap()
            assert visible() == initial
            page.locator('header [data-op=home]').tap()
            page.evaluate('''() => {
              const key = 'zoomies.dash.layout', saved = JSON.parse(localStorage[key])
              localStorage[key] = JSON.stringify({...saved, day:saved.day - 1})
            }''')
        today()
        goal = '11.00s' if hard else '10.00s'
        expect(page.locator('.dash-link')).to_contain_text('Beat ' + goal)
        page.locator('.dash-link').tap()
        expect(page.locator('.dash-hud b')).to_have_text('Beat ' + goal)
        expect(page.locator('.dash-hud button')).to_have_count(0)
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
        def clear(slow=False):
            for i in range(12):
                stacks, lanes = visible()
                src, dst = next((s, lanes.index(card-1)) for s, card in enumerate(stacks) if card and card-1 in lanes)
                page.locator('.stacks .slot').nth(src).tap()
                page.locator('.lane').nth(dst).tap()
                if slow and i == 0:
                    page.wait_for_timeout(10100)
                expect(page.locator('.dash-hud span')).to_have_text(f'{i+1} / 12')
        clear()
        expect(page.locator('.dash-result')).to_contain_text('Goal ' + goal)
        expect(page.locator('[data-op=challenge]')).to_have_count(0)
        key = 'zoomies.dash.hard.v1' if hard else 'zoomies.dash.v1'
        saved = page.evaluate("key => JSON.parse(localStorage[key])", key)
        assert len(saved['splits']) == 12 and saved['splits'][0] == 0 < saved['splits'][-1]
        assert page.evaluate("JSON.parse(localStorage['zoomies.park.v1'] || '{}').xp || 0") == (130 if hard else 0)
        expect(page.locator('dialog h2')).to_have_text('Goal beaten!')
        expect(page.locator('.dash-result')).to_contain_text('under')
        page.locator('dialog [data-op=dash]').tap()
        expect(page.locator('.dash-hud small')).to_contain_text('Best:')
        assert visible() == initial
        if not hard:
            clear(slow=True)
            expect(page.locator('.dash-result')).to_contain_text('over')
            assert page.evaluate('key => JSON.parse(localStorage[key])', key) == saved
            page.locator('dialog [data-op=home]').tap()
        else:
            page.locator('header [data-op=home]').tap()
    page.reload()
    today()
    expect(page.locator('.dash-link')).to_contain_text('Best:')
    expect(page.locator('.dash-link')).to_contain_text('Goal beaten')
    # A displayed tie isn't a win, even if the raw time was slightly faster.
    page.evaluate('''key => {
      const record = JSON.parse(localStorage[key])
      record.splits[11] = 10999
      localStorage[key] = JSON.stringify(record)
    }''', key)
    page.locator('[data-op=today]').tap()
    expect(page.locator('.dash-link')).to_contain_text('Beat 11.00s')
    expect(page.locator('.dash-link')).to_contain_text('Best: 11.00s')
    assert not errors, errors
    page.close()


with game_server() as url, sync_playwright() as pw:
    with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium')) as chrome:
        run(chrome, url)
    with pw.webkit.launch() as webkit:
        run(webkit, url)
    print('Daily Dash touch controls, timer, replay and best time passed')
