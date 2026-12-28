"""Exercise the cached Quick play code, with no live server or connection."""

import os
from playwright.sync_api import expect, sync_playwright
from browser_server import game_server


def tap(page, op):
    page.locator(f'[data-op="{op}"]').tap()


def saved(page):
    return page.evaluate("JSON.parse(sessionStorage.getItem('zoomies.quick.v1'))")


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
    context = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    page = context.new_page()
    errors, sockets = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(6000)
    with game_server() as url:
        page.goto(url)
        page.wait_for_function('!!navigator.serviceWorker.controller && sessionStorage.token')
        tap(page, 'quick')
        expect(page.locator('dialog .levels .active')).to_have_text(['2', 'Chill', '1'])
        tap(page, 'soloRounds:1')
        tap(page, 'bots:0')
        tap(page, 'difficulty:2')
        tap(page, 'deal')
        expect(page.locator('.rival')).to_have_count(1)
        assert saved(page)['level'] == 2 and saved(page)['rounds'] == 3
        assert not page.evaluate('sessionStorage.roomCode')
        page.on('websocket', lambda ws: sockets.append(ws.url))
        context.set_offline(True)
        page.locator('.countdown').wait_for(state='detached')
        page.locator('.wood').tap()
        expect(page.locator('.wood span')).to_have_text('22')
        # The first bot action (a draw, a play or a private stack move) ran locally.
        page.wait_for_function('''() => {
          const p = JSON.parse(sessionStorage.getItem('zoomies.quick.v1')).players[1];
          return p.hand.played || p.hand.reserve.length < 10 || p.hand.wood.length < 25;
        }''')
        tap(page, 'pause')
        before = saved(page)
        assert page.reload().from_service_worker
        expect(page.locator('[data-op="resume"]')).to_be_visible()
        assert before == saved(page)
        tap(page, 'resume')
        expect(page.locator('.wood span')).to_have_text('22')
        context.set_offline(False)
        page.wait_for_timeout(1200)
        assert not sockets
        tap(page, 'leave')
        tap(page, 'leaveNow')
        expect(page.locator('.welcome')).to_be_visible()
        assert not saved(page)
        page.wait_for_function('navigator.onLine')
        page.wait_for_timeout(350)
        tap(page, 'create')
        expect(page.locator('.code')).to_be_visible()
        tap(page, 'leave')
        expect(page.locator('.welcome')).to_be_visible()
        context.set_offline(True)
    # Server stopped. Boot only from the service worker, with a fresh tab.
    offline = context.new_page()
    offline.on('pageerror', lambda e: errors.append(str(e)))
    offline.on('websocket', lambda ws: sockets.append(ws.url))
    sockets.clear()
    assert offline.goto(url).from_service_worker
    expect(offline.locator('#offline')).to_be_visible()
    # All portraits are available before any player has opened Settings online.
    tap(offline, 'profile')
    expect(offline.locator('.dogs img')).to_have_count(24)
    offline.wait_for_function("[...document.querySelectorAll('.dogs img')].every(img => img.naturalWidth === 60)")
    tap(offline, 'dog:22')
    offline.locator('#edit button.primary').tap()
    expect(offline.locator('.profile .dog')).to_have_attribute('src', '/static/art/dog22.png')
    # Bean and both lessons are part of the cached app, not a live room.
    tap(offline, 'help')
    offline.get_by_role('button', name='Start tutorial').tap()
    offline.wait_for_function("document.querySelector('.bean').naturalWidth > 0")
    # Finish the practice hand to unlock the guided race without a connection.
    for selector in ['[data-src="3"]', '.lane', '[data-src="3"]', '.lane',
                     '[data-src="0"]', '[data-src="1"]', '.wood', '.wood',
                     '.discard', '.lane', '[data-src="3"]', '.lane']:
        offline.locator(selector).first.tap()
    tap(offline, 'guided')
    expect(offline.locator('.bubble')).to_be_visible()
    expect(offline.locator('.rival')).to_have_count(2)
    tap(offline, 'home')
    assert not saved(offline)
    offline.wait_for_function("document.querySelector('h1 picture img').naturalWidth === 210")
    tap(offline, 'create')
    expect(offline.locator('#toast')).to_contain_text('Play solo')
    tap(offline, 'quick')
    expect(offline.locator('dialog .levels .active')).to_have_text(['1', 'Hard', '1'])
    tap(offline, 'deal')
    expect(offline.locator('.rival')).to_have_count(1)
    tap(offline, 'pause')
    expect(offline.locator('dialog h2')).to_have_text('Game paused')
    tap(offline, 'resume')
    offline.locator('.countdown').wait_for(state='detached')
    offline.locator('.wood').tap()
    expect(offline.locator('.wood span')).to_have_text('22')
    tap(offline, 'leave')
    tap(offline, 'leaveNow')
    # Keep each deal short using only the test page's cached module instance.
    # The human plays a 1 before the bot's first reaction.
    offline.set_default_timeout(6000)
    quick_deal = """async () => {
      const { Hand } = await import('/static/shared/engine.js')
      Hand.deal = () => new Hand([0], [[5], [7], [9]], [])
    }"""
    offline.evaluate(quick_deal)
    tap(offline, 'quick')
    tap(offline, 'difficulty:0')
    tap(offline, 'deal')
    offline.locator('.countdown').wait_for(state='detached')
    offline.locator('.reserve').tap()
    offline.locator('.lane').first.tap()
    expect(offline.locator('.finish h2')).to_have_text('You win!')
    expect(offline.locator('.finish')).not_to_contain_text('Round')
    expect(offline.locator('.score-label')).to_have_text('Scores')
    expect(offline.locator('[data-op="quick"]')).to_have_text('Play again')
    expect(offline.locator('[data-op="leaveNow"]')).to_have_text('Main menu')
    offline.wait_for_function('!document.querySelector("main").inert')
    tap(offline, 'league')
    expect(offline.locator('.park-report')).to_contain_text('First out +5')
    earned = offline.evaluate("localStorage['zoomies.park.v1']")
    # Restoring a result should present its receipt without awarding XP twice.
    assert offline.reload().from_service_worker
    expect(offline.locator('.park-reward')).to_contain_text('XP')
    assert offline.evaluate("localStorage['zoomies.park.v1']") == earned
    offline.wait_for_function('!document.querySelector("main").inert')
    tap(offline, 'quick')
    expect(offline.locator('dialog .levels .active')).to_have_text(['1', 'Easy', '1'])
    tap(offline, 'close')
    offline.mouse.click(2, 220)
    expect(offline.locator('.welcome')).to_be_visible()
    # Recreate the animated logo after a completed offline single-player game.
    offline.wait_for_function("""() => {
      const img = document.querySelector('h1 picture img')
      return img.currentSrc.endsWith('/logo-animated.png') && img.naturalWidth === 210
    }""")
    tap(offline, 'quick')
    offline.evaluate(quick_deal)
    tap(offline, 'soloRounds:2')
    tap(offline, 'deal')
    for n in range(1, 6):
        expect(offline.locator('.introductions .words')).to_be_visible()
        offline.locator('.countdown').wait_for(state='detached')
        offline.locator('.reserve').tap()
        offline.locator('.lane').first.tap()
        expect(offline.locator('.finish h2')).to_have_text('You win!')
        expect(offline.locator('.results .words')).to_be_visible()
        expect(offline.locator('.park-reward')).to_have_count(int(n == 5))
        state = saved(offline)
        assert state['round'] == n and state['players'][0]['score'] == n
        offline.wait_for_function('!document.querySelector("main").inert')
        if n == 5:
            expect(offline.locator('.rank-1 strong')).to_have_text('5 pts')
            assert offline.reload().from_service_worker
            expect(offline.locator('.rank-1 strong')).to_have_text('5 pts')
            assert saved(offline)['players'][0]['score'] == 5
            offline.get_by_role('button', name='Highlights').tap()
            expect(offline.locator('.prize > span').first).to_have_text('5')
            offline.wait_for_function('!document.querySelector("main").inert')
        if n < 5:
            tap(offline, 'start')
    tap(offline, 'league')
    tap(offline, 'roster')
    expect(offline.locator('[data-op="race:0"]')).to_be_enabled()
    tap(offline, 'close')
    tap(offline, 'quick')
    expect(offline.locator('dialog .levels .active')).to_have_text(['1', 'Easy', '5'])
    tap(offline, 'bots:1')
    tap(offline, 'difficulty:1')
    tap(offline, 'soloRounds:0')
    tap(offline, 'deal')
    expect(offline.locator('.rival')).to_have_count(2)
    assert saved(offline)['level'] == 1 and saved(offline)['rounds'] == 1
    expect(offline.locator('.reserve')).to_be_visible()
    assert len(saved(offline)['players'][0]['hand']['reserve']) == 10
    assert saved(offline)['round'] == 1 and saved(offline)['players'][0]['score'] == 0
    assert not sockets, sockets
    assert not errors, errors
    print('Cached offline startup, bot play, reload, pause, resume, multiplayer return, podium and rematch passed')
    browser.close()
