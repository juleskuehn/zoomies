"""Complete a Park League race from a new profile in both browser engines."""

import os
from playwright.sync_api import expect, sync_playwright
from browser_server import game_server


def tap(page, op):
    page.locator(f'[data-op="{op}"]').tap()


def check_pair_alignment(card):
    assert card.evaluate("""el => {
      const rect = selector => el.querySelector(selector).getBoundingClientRect()
      const left = rect('[data-op="browsePair:-1"]'), right = rect('[data-op="browsePair:1"]')
      const pair = rect('.pair-preview')
      const middle = box => box.top + box.height / 2
      return Math.abs(pair.left + pair.right - left.right - right.left) < 2 &&
        [left, right].every(arrow => Math.abs(middle(arrow) - middle(pair)) < 1)
    }""")


def win_after_reload(page):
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


def race(browser, url, width, height):
    page = browser.new_page(viewport={'width': width, 'height': height}, is_mobile=True, has_touch=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(6000)
    page.goto(url)
    tap(page, 'league')
    expect(page.locator('.park-nav .active')).to_have_text('Rivals')
    expect(page.locator('.pair-unlock')).to_contain_text('Pair races at 50 XP')
    tap(page, 'today')
    expect(page.locator('.trick')).to_have_count(3)
    # WebKit rounds the viewport intersection to fractional pixels.
    expect(page.locator('.dash-link')).to_be_in_viewport(ratio=.99)
    expect(page.locator('.skill')).to_have_count(0)
    expect(page.locator('.park-nav .active')).to_have_text('Today')
    page.locator('dialog [data-op=roster]').tap()
    expect(page.locator('.pair-card')).to_have_count(0)
    expect(page.locator('.roster-row.locked')).to_have_count(5)
    expect(page.locator('.roster .roster-row button')).to_have_count(1)
    tap(page, 'race:0')
    expect(page.locator('.introductions .words')).to_contain_text('I call the first one!')
    expect(page.locator('.countdown > b')).to_be_visible()
    expect(page.locator('.rival-tag')).to_contain_text('Penny')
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
    expect(page.locator('.rival-tag')).to_contain_text('Penny')
    expect(page.locator(".stacks .slot")).to_have_count(5)
    page.locator('.reserve').tap()
    page.locator('.lane').first.tap()
    expect(page.locator('.park-reward')).to_contain_text('Penny medal!')
    expect(page.locator('.my-name + .you-tag')).to_have_text('You')
    expect(page.locator('.my-name')).to_have_css('font-weight', '400')
    assert page.locator('.you-tag').bounding_box()['x'] > page.locator('.my-name').bounding_box()['x']
    tap(page, 'league')
    expect(page.locator('.park-report')).to_contain_text('Daisy unlocked!')
    expect(page.locator('.park-report')).to_contain_text('Bronze Starter patch!')
    tap(page, 'progress')
    expect(page.locator('.trick')).to_have_count(0)
    expect(page.locator('.skill')).to_have_count(6)
    page.locator('.skill.tier-1').tap()
    expect(page.locator('.skills p')).to_contain_text('10/50 for Silver')
    assert page.locator('.park-page').evaluate('el => el.scrollWidth <= el.clientWidth')
    page.locator('dialog [data-op=roster]').tap()
    check_pair_alignment(page.locator('.pair-card'))
    expect(page.locator('.roster .roster-row button')).to_have_count(2)
    expect(page.locator('.roster-row .crown')).to_have_count(1)
    tap(page, 'close')
    tap(page, 'start')
    expect(page.locator('.rival-tag')).to_contain_text('Penny')
    expect(page.locator(".stacks .slot")).to_have_count(5)
    tap(page, 'leave')
    tap(page, 'leaveNow')
    tap(page, 'league')
    expect(page.locator('.pair-card')).to_be_visible()
    tap(page, 'race:1')
    expect(page.locator('.rival-tag')).to_contain_text('Daisy')
    tap(page, 'leave')
    tap(page, 'leaveNow')
    page.set_viewport_size({'width': height, 'height': width})
    tap(page, 'league')
    expect(page.locator('.park-nav .active')).to_have_text('Rivals')
    expect(page.locator('.park-column > :first-child')).to_contain_text('Pair races')
    card = page.locator('.pair-card')
    expect(card).to_contain_text('0/15 won')
    expect(card).to_contain_text('Penny & Daisy')
    tap(page, 'browsePair:-1')
    expect(card).to_contain_text('Howie & Nora')
    tap(page, 'browsePair:1')
    expect(card).to_contain_text('Penny & Daisy')
    check_pair_alignment(card)
    expect(card.locator('.quick')).to_be_in_viewport(ratio=.99)
    assert page.locator('.park-page').evaluate('el => el.scrollWidth <= el.clientWidth')
    tap(page, 'pair:0')
    expect(page.locator('.introductions small')).to_have_text(['Penny', 'Daisy'])
    expect(page.locator('.rival-tag')).to_have_count(2)
    expect(page.locator('.stacks .slot')).to_have_count(3)
    win_after_reload(page)
    expect(page.locator('.finish')).to_contain_text('Pair race')
    expect(page.locator('.result-actions .primary')).to_have_text('Next pair')
    expect(page.locator('.result-actions [data-op=start]')).to_have_text('Rematch')
    for selector in ['.scoreboard', '.park-reward', '.result-actions']:
        expect(page.locator(selector)).to_be_in_viewport(ratio=.99)
    tap(page, 'league')
    tap(page, 'roster')
    expect(card).to_contain_text('1/15 won')
    expect(page.locator('.pair-card')).to_contain_text('Won! · Best score: 1')
    expect(page.locator('.roster-row .crown')).to_have_count(1)
    tap(page, 'close')
    tap(page, 'pair:1')
    expect(page.locator('.rival-tag')).to_have_count(2)
    expect(page.locator('.rival-tag').nth(0)).to_contain_text('Penny')
    expect(page.locator('.rival-tag').nth(1)).to_contain_text('Otis')
    # A game paused before the removal of Weekly Double should resume as
    # the same pair, including the bots' individual identities and speeds.
    tap(page, 'pause')
    page.evaluate('''() => {
      const r = JSON.parse(sessionStorage['zoomies.quick.v1'])
      delete r.pair
      r.week = 3004 // Penny and Otis in the old rotation
      r.players[1].hand.reserve = [0]
      r.players[1].plan = null
      r.players[1].due = r.pausedAt
      r.players[2].due += 30
      r.start = r.pausedAt - 1
      sessionStorage['zoomies.quick.v1'] = JSON.stringify(r)
    }''')
    page.reload()
    tap(page, 'resume')
    assert page.evaluate("JSON.parse(sessionStorage['zoomies.quick.v1']).pair") == 1
    expect(page.locator('.finish')).to_contain_text('Penny finished first!')
    expect(page.locator('.result-actions .primary')).to_have_text('Rematch')
    tap(page, 'pair:2')
    expect(page.locator('.rival-tag').nth(0)).to_contain_text('Daisy')
    expect(page.locator('.rival-tag').nth(1)).to_contain_text('Otis')
    tap(page, 'leave')
    tap(page, 'leaveNow')
    tap(page, 'league')
    expect(page.locator('.monty-card')).to_contain_text('The Full Monty')
    assert page.locator('.park-page').evaluate('el => el.scrollWidth <= el.clientWidth')
    tap(page, 'monty')
    expect(page.locator('.introductions small')).to_have_text(['Blonde Monty', 'Black Monty', 'Pom Monty'])
    expect(page.locator('.introductions .words').last).to_contain_text('I’M MONTY!')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    expect(page.locator('.rival-tag')).to_have_count(3)
    expect(page.locator('.rival-tag span')).to_have_text(['Blonde', 'Black', 'Pom'])
    assert page.locator('.rival-tag span').evaluate_all('tags => tags.every(t => t.scrollWidth <= t.clientWidth)')
    win_after_reload(page)
    expect(page.locator('.finish')).to_contain_text('The Full Monty')
    expect(page.locator('.results .words')).to_contain_text('You beat all THREE of us!')
    expect(page.locator('.results .words')).to_be_in_viewport(ratio=.99)
    expect(page.locator('.introductions')).to_have_count(0)
    expect(page.locator('.result-actions .primary')).to_have_text('Rematch')
    for selector in ['.scoreboard', '.park-reward', '.result-actions']:
        expect(page.locator(selector)).to_be_in_viewport(ratio=.99)
    tap(page, 'roster')
    expect(page.locator('.monty-card')).to_contain_text('Won! · Best: 1')
    expect(card).to_contain_text('1/15 won')
    tap(page, 'close')
    tap(page, 'start')
    expect(page.locator('.rival-tag')).to_have_count(3)
    assert not errors, errors
    page.close()


with game_server() as url, sync_playwright() as pw:
    with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium')) as chrome:
        race(chrome, url, 390, 844)
    with pw.webkit.launch() as webkit:
        race(webkit, url, 320, 568)
    print('Park League: race, pause, medal, level up, rematch, new rival pair races and The Full Monty passed')
