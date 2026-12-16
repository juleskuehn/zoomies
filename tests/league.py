"""Complete a Park League race from a new profile in both browser engines."""

import os
from playwright.sync_api import expect, sync_playwright
from browser_server import game_server


def tap(page, op):
    page.locator(f'[data-op="{op}"]').tap()


def race(browser, url, width, height):
    page = browser.new_page(viewport={'width': width, 'height': height}, is_mobile=True, has_touch=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(6000)
    page.goto(url)
    tap(page, 'league')
    expect(page.locator('.trick')).to_have_count(3)
    expect(page.locator('.next-race')).to_contain_text('Race Maple')
    # WebKit rounds the viewport intersection to fractional pixels.
    expect(page.locator('.dash-link')).to_be_in_viewport(ratio=.99)
    expect(page.locator('.skill')).to_have_count(0)
    expect(page.locator('.park-nav .active')).to_have_text('Today')
    page.locator('dialog [data-op=roster]').tap()
    expect(page.locator('.weekly')).to_have_count(0)
    expect(page.locator('.roster-row.locked')).to_have_count(5)
    expect(page.locator('.roster .roster-row button')).to_have_count(1)
    tap(page, 'race:0')
    expect(page.locator('.rival-tag')).to_contain_text('Maple')
    expect(page.locator(".stacks .slot")).to_have_count(5)
    tap(page, 'pause')
    # Keep this test hand short; set the winner one play from going out and
    # within 7 XP of level two. The race identity must survive a reload.
    page.evaluate('''async () => {
      const { emptyProgress } = await import('/static/shared/progress.js')
      const p = emptyProgress()
      p.xp = 43
      p.openings = 9
      localStorage['zoomies.park.v1'] = JSON.stringify(p)
      const r = JSON.parse(sessionStorage['zoomies.quick.v1'])
      r.players[0].hand.reserve = [0]
      r.players[1].due += 30
      r.start = r.pausedAt - 1
      sessionStorage['zoomies.quick.v1'] = JSON.stringify(r)
    }''')
    page.reload()
    tap(page, 'resume')
    expect(page.locator('.rival-tag')).to_contain_text('Maple')
    expect(page.locator(".stacks .slot")).to_have_count(5)
    page.locator('.reserve').tap()
    page.locator('.lane').first.tap()
    expect(page.locator('.park-reward')).to_contain_text('Maple medal!')
    tap(page, 'league')
    expect(page.locator('.park-report')).to_contain_text('Rusty unlocked!')
    expect(page.locator('.park-report')).to_contain_text('Bronze Starter patch!')
    tap(page, 'progress')
    expect(page.locator('.trick')).to_have_count(0)
    expect(page.locator('.skill')).to_have_count(6)
    page.locator('.skill.tier-1').tap()
    expect(page.locator('.skills p')).to_contain_text('10/50 for Silver')
    assert page.locator('.park-page').evaluate('el => el.scrollWidth <= el.clientWidth')
    page.locator('dialog [data-op=roster]').tap()
    expect(page.locator('.roster .roster-row button')).to_have_count(2)
    expect(page.locator('.roster-row .crown')).to_have_count(1)
    tap(page, 'close')
    tap(page, 'start')
    expect(page.locator('.rival-tag')).to_contain_text('Maple')
    expect(page.locator(".stacks .slot")).to_have_count(5)
    tap(page, 'leave')
    tap(page, 'leaveNow')
    tap(page, 'league')
    expect(page.locator('.next-race')).to_contain_text('Race Rusty')
    page.locator('.next-race').tap()
    expect(page.locator('.rival-tag')).to_contain_text('Rusty')
    tap(page, 'leave')
    tap(page, 'leaveNow')
    page.set_viewport_size({'width': height, 'height': width})
    tap(page, 'league')
    expect(page.locator('.next-race')).to_be_in_viewport(ratio=.99)
    expect(page.locator('.dash-link')).to_be_in_viewport(ratio=.99)
    assert page.locator('.park-page').evaluate('el => el.scrollHeight <= el.clientHeight')
    tap(page, 'roster')
    expect(page.locator('.weekly')).to_contain_text('Weekly Double')
    assert page.locator('.park-page').evaluate('el => el.scrollWidth <= el.clientWidth')
    page.locator('.weekly button').tap()
    expect(page.locator('.rival-tag')).to_have_count(2)
    expect(page.locator('.stacks .slot')).to_have_count(3)
    tap(page, 'pause')
    page.evaluate('''() => {
      const r = JSON.parse(sessionStorage['zoomies.quick.v1'])
      r.players[0].hand.reserve = [0]
      r.players.slice(1).forEach(p => p.due += 30)
      r.start = r.pausedAt - 1
      sessionStorage['zoomies.quick.v1'] = JSON.stringify(r)
    }''')
    page.reload()
    tap(page, 'resume')
    page.locator('.reserve').tap()
    page.locator('.lane').first.tap()
    expect(page.locator('.finish')).to_contain_text('Weekly Double')
    tap(page, 'roster')
    expect(page.locator('.weekly')).to_contain_text('Won! · Best score: 1')
    expect(page.locator('.roster-row .crown')).to_have_count(1)
    page.locator('dialog [data-op="race:0"]').tap()
    expect(page.locator('.rival-tag')).to_contain_text('Maple')
    assert not errors, errors
    page.close()


with game_server() as url, sync_playwright() as pw:
    with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium')) as chrome:
        race(chrome, url, 390, 844)
    with pw.webkit.launch() as webkit:
        race(webkit, url, 320, 568)
    print('Park League: race, pause, medal, level up, rematch, new rival and Weekly Double passed')
