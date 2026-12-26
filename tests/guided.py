"""Play both lessons with real touch controls and the regular in-browser engine."""
import os
from browser_server import game_server
from playwright.sync_api import sync_playwright, expect


def learn(browser, url, auto, width, height):
    p = browser.new_page(viewport=dict(width=width, height=height), is_mobile=True, has_touch=True)
    p.set_default_timeout(3500)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    tap = lambda op: p.locator(f'[data-op="{op}"]').tap()
    src = lambda i: p.locator(f'[data-src="{i}"]').tap()
    lane = lambda i: p.locator('.lane').nth(i).tap()
    fetch = lambda: p.locator('.wood').tap()

    def check_prompt():
        assert p.evaluate('''() => {
          const r = document.querySelector('.lesson,.coaching').getBoundingClientRect()
          const clear = el => {
            const b = el.getBoundingClientRect()
            return r.bottom <= b.top || r.right <= b.left || r.left >= b.right || r.top >= b.bottom
          }
          return r.left >= 0 && r.right <= innerWidth && [...document.querySelectorAll('.lane,.hand,.rival,header button')].every(clear)
        }'''), p.locator('.lesson,.coaching').inner_text()

    p.goto(url)
    if not auto:
        tap('profile')
        p.locator('[name="autoFill"]').uncheck()
        p.locator('[name="hints"]').uncheck()
        p.locator('#edit button.primary').tap()
    expect(p.locator('main [data-op=learn]')).to_be_in_viewport(ratio=1)
    if auto:
        tap('quick')
        p.locator('dialog [data-op=learn]').tap()
    else:
        p.locator('main [data-op=learn]').tap()
    for _ in range(2):
        check_prompt()
        src(3)
        lane(5)
    check_prompt()
    expect(p.locator('.bubble')).to_contain_text('Make room for the 8')
    src(0)
    src(1)
    if not auto:
        check_prompt()
        src(0)
    check_prompt()
    expect(p.locator('.reserve .count-badge')).to_have_text('1')
    expect(p.locator('.bubble')).to_contain_text('one card left in your Dogpile')
    # Inspect the first flip in both lessons while the face is in flight.
    # Clearing a coach target must never reveal a white pile underneath.
    def first_flip():
        p.evaluate("""() => {
            const pile = document.querySelector('.discard')
            window.flipStyles = null
            const observer = new MutationObserver(() => {
                const face = pile.querySelector('.face')
                if (!face) return
                observer.disconnect()
                window.flipStyles = [getComputedStyle(pile,'::before').content,
                    getComputedStyle(face).outlineStyle]
            })
            observer.observe(pile, { childList: true })
        }""")
        fetch()
        assert p.evaluate('window.flipStyles') == ['none', 'none']

    first_flip()
    expect(p.locator('.discard')).to_have_attribute('aria-label', 'Yellow 9')
    # Bean says the 9 can't go anywhere. Check all visible destinations,
    # including the Stacks, independently of which buttons are disabled.
    assert p.evaluate("""async () => {
        const {fits, targets, DISCARD} = await import('/static/shared/engine.js')
        const {cardName} = await import('/static/ui.js')
        const cards = Array.from({length: 40}, (_, i) => cardName(i))
        const id = el => cards.indexOf(el.getAttribute('aria-label'))
        const nine = id(document.querySelector('.discard'))
        const lanes = Array.from(document.querySelectorAll('.lane'), el => id(el) + 1)
        const stacks = Array.from(document.querySelectorAll('.stacks [data-src]'), id)
        return stacks.length === 3 && stacks.every(c => c >= 0 && !fits(nine, c, DISCARD)) &&
          lanes.length === 16 && !targets(nine, lanes).length
    }""")
    check_prompt()
    fetch()
    check_prompt()
    src(4)
    lane(5)
    src(3)
    lane(5)
    p.locator('.lesson [data-op=guided]').tap()
    expect(p.locator('.rival')).to_have_count(2)
    check_prompt()
    ask = p.locator('.ask')
    bubble = p.locator('.bubble')
    expect(ask).to_contain_text('Start')
    expect(bubble).to_contain_text('Play the green 1 in the middle.')
    if not auto:
        # Stop the lesson on the first bot flight, before the move commits.
        # Reading Bean's tip shouldn't leave a playable-looking 1 on the felt.
        p.evaluate("""() => {
          const grid = document.querySelector('.lanes')
          const observer = new MutationObserver(() => {
            if (!grid.querySelector('.remote-card')) return
            observer.disconnect()
            document.querySelector('.ask').click()
          })
          observer.observe(grid, {childList: true})
        }""")
        ask.tap()
        expect(ask).to_contain_text('Resume', timeout=6500)
        expect(p.locator('.lanes .face')).to_have_count(0)
    # Move while paused, choosing a different legal move from Bean's.
    src(0)
    src(1)
    if not auto:
        ask.tap()
        expect(bubble).to_contain_text('green 1', ignore_case=True)
        src(0)
    expect(bubble).to_be_hidden()
    if auto:
        expect(ask).to_contain_text('Resume', timeout=8500)
        snapshot = p.locator('.rivals').inner_text()
        p.wait_for_timeout(7000)
        assert snapshot == p.locator('.rivals').inner_text()
        expect(p.locator('.hand .ready')).to_have_count(0)
    # Refilling moved the 1 (and then the 2) out of the Dogpile.
    for i in range(2):
        src(0)
        p.locator('.lane.bare' if not i else '.lane[aria-label="Green 1"]').first.tap()
        if not auto:
            src(0)
    ask.tap()
    expect(bubble).to_contain_text('Fetch')
    check_prompt()
    first_flip()
    fetch()
    ask.tap()
    expect(bubble).to_contain_text('blue 1')
    ask.tap()
    src(4)
    p.locator('.lane.bare').first.tap()
    fetch()
    for rank, i in enumerate((4, 3, 3), 1):
        src(i)
        p.locator(f'.lane[aria-label="Blue {rank}"]').tap()
    expect(p.locator('.lesson.done')).to_contain_text('Dogpile empty!')
    assert not p.evaluate("localStorage['zoomies.park.v1'] || sessionStorage['zoomies.quick.v1']")
    if not auto:
        p.locator('.lesson [data-op=home]').tap()
        expect(p.locator('main [data-op=learn]')).to_have_count(0)
        tap('quick')
        expect(p.locator('dialog [data-op=learn]')).to_have_count(0)
        tap('close')
        tap('help')
        expect(p.locator('.study button')).to_have_text(['Start tutorial'])
        p.get_by_role('button', name='Start tutorial').tap()
        expect(p.locator('.lesson .bubble')).to_be_visible()
        assert not errors, errors
        p.close()
        return
    tap('relaxed')
    expect(p.locator('.introductions .words').first).to_be_visible()
    expect(p.locator('.coaching-table')).to_have_count(0)
    expect(p.locator('.reserve .count-badge')).to_have_text('10')
    assert p.evaluate("JSON.parse(sessionStorage['zoomies.quick.v1']).level === 3")
    expect(p.locator('.companion')).to_have_text('Ask Bean')
    # Real hand: still scored, no automatic pauses. Reload a controlled
    # finish, leaving a comfortable margin to test the Easy invitation.
    tap('pause')
    p.evaluate("""() => {
        const state = JSON.parse(sessionStorage['zoomies.quick.v1'])
        state.players[0].hand.reserve = [0]
        state.players.slice(1).forEach(bot => bot.due += 60)
        state.start = state.pausedAt - 1
        sessionStorage['zoomies.quick.v1'] = JSON.stringify(state)
    }""")
    p.reload()
    tap('resume')
    p.wait_for_timeout(5800)
    expect(p.locator('dialog')).not_to_be_visible()
    tap('askBean')
    expect(p.locator('dialog .bubble')).to_contain_text('red 1')
    assert p.locator('.bean-pause button').evaluate('el => el.scrollWidth <= el.clientWidth')
    expect(p.locator('.reserve.coach')).to_have_count(1)
    state = p.evaluate("sessionStorage['zoomies.quick.v1']")
    p.wait_for_timeout(500)
    assert state == p.evaluate("sessionStorage['zoomies.quick.v1']")
    tap('resume')
    src(3)
    lane(5)
    expect(p.locator('.park-reward + .result-actions .bean-finish')).to_contain_text('Ready to try Easy?')
    expect(p.locator('.bean-finish + [data-op=quick]')).to_have_text('Play again')
    assert p.evaluate("JSON.parse(localStorage['zoomies.park.v1']).rounds === 1")
    tap('quick')
    expect(p.locator('dialog .levels .active')).to_have_text(['2', 'Chill', '1'])
    tap('deal')
    expect(p.locator('.reserve .count-badge')).to_have_text('10')
    expect(p.locator('.companion')).to_have_count(0)
    assert not errors, errors
    p.close()


with game_server() as url, sync_playwright() as pw:
    for browser in [pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium')), pw.webkit.launch()]:
        learn(browser, url, False, 320, 568)
        learn(browser, url, True, 568, 320)
        browser.close()
print('Coach, manual refill, paused bots, unscripted plays and Chill handoff passed')
