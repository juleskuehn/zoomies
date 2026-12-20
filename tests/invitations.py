"""Phone setup and first-time/returning invitations on two isolated profiles."""
import os

from playwright.sync_api import expect, sync_playwright
from browser_server import game_server


def tap(page, op):
    page.locator(f'[data-op="{op}"]').tap()


with game_server() as url, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
    host, guest = [browser.new_page(viewport={'width': 320, 'height': 568}, is_mobile=True,
                                    has_touch=True) for _ in range(2)]
    errors = []
    for page in [host, guest]:
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(4500)
    host.add_init_script('''
      navigator.share = async data => window.shared = data.url
      navigator.clipboard.writeText = async text => window.copied = text
    ''')
    host.goto(url)
    host.wait_for_function('sessionStorage.token')
    expect(host.locator('.menu button')).to_have_text(['Host a game', 'Join a game', 'Play solo'])
    bots = {'Nora', 'Otis', 'Penny', 'Helen', 'Howie', 'Daisy', 'Kylo', 'Maddox', 'Zepple', 'Blonde Monty', 'Pom Monty', 'Sunny',
            'Cleo', 'Willow', 'Frankie', 'Hakka', 'Cocoa', 'Monty', 'Barkley', 'Lucy Loo',
            'Sadie', 'Lady', 'Willa', 'Toto'}
    name = host.locator('.profile span').inner_text()
    assert name and name not in bots
    host.reload()
    expect(host.locator('.profile span')).to_have_text(name)
    host.wait_for_function('sessionStorage.token')
    tap(host, 'help')
    expect(host.locator('.install summary')).to_be_in_viewport(ratio=.99)
    host.locator('.install summary').tap()
    expect(host.locator('.install')).to_contain_text('Safari')
    expect(host.locator('.install')).to_contain_text('Android')
    tap(host, 'close')
    # The last dog and Save must both be reachable without scrolling.
    tap(host, 'profile')
    expect(host.locator('.install')).to_have_count(0)
    expect(host.locator('.dogs button')).to_have_count(24)
    for width, height in [(390, 844), (667, 375), (568, 320), (320, 568)]:
        host.set_viewport_size({'width': width, 'height': height})
        expect(host.locator('.dogs')).to_be_in_viewport(ratio=.99)
        expect(host.locator('#edit button.primary')).to_be_in_viewport(ratio=.99)
        assert host.locator('.dogs').evaluate('''grid =>
          grid.scrollHeight <= grid.clientHeight && grid.scrollWidth <= grid.clientWidth &&
          [...grid.children].every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44)
        ''')
    # Picking another portrait never changes the suggested nickname.
    nickname = host.get_by_label('Nickname')
    tap(host, 'dog:3')
    expect(nickname).to_have_value(name)
    tap(host, 'dog:1')
    expect(nickname).to_have_value(name)
    host.locator('#edit button.primary').tap()
    host.reload()
    tap(host, 'profile')
    tap(host, 'dog:3')
    expect(nickname).to_have_value(name)
    nickname.fill('Jules')
    tap(host, 'dog:4')
    expect(nickname).to_have_value('Jules')
    host.locator('#edit button.primary').tap()
    host.reload()
    tap(host, 'profile')
    tap(host, 'dog:3')
    expect(nickname).to_have_value('Jules')
    host.locator('#edit button.primary').tap()
    name = 'Jules'
    expect(host.locator('.profile span')).to_have_text(name)
    tap(host, 'create')
    code = host.locator('.code').inner_text().strip()
    link = f'{url}?room={code}'
    expect(host.locator('.levels .active')).to_have_text(['3'])
    expect(host.get_by_role('checkbox', name='List in “Open games”')).to_be_checked()
    expect(host.locator('.room-head .links > *')).to_have_text(['Share link', code])
    expect(host.locator('.settings .privacy')).to_have_count(0)
    expect(host.get_by_role('button', name='Copy game code ' + code)).to_have_count(1)
    scan = host.locator('.scan').bounding_box()
    share = host.locator('[data-op="share"]').bounding_box()
    copy = host.locator('.code').bounding_box()
    listing = host.locator('.privacy').bounding_box()
    assert scan['y'] == share['y'] and scan['x'] == listing['x']
    assert share['x'] == copy['x'] and share['width'] == copy['width']
    assert listing['y'] >= max(scan['y'] + scan['height'], copy['y'] + copy['height'])
    host.wait_for_function("document.querySelector('.scan img')?.naturalWidth > 0")
    tap(host, 'code')
    assert host.evaluate('window.copied') == code
    tap(host, 'share')
    assert host.evaluate('window.shared') == link, (host.evaluate('window.shared'), link)
    tap(host, 'invite')
    tap(host, 'copy')
    assert host.evaluate('window.copied') == link
    tap(host, 'privacy')
    expect(host.locator('#toast')).to_contain_text('Invite only')
    guest.goto(link)
    expect(guest.locator('dialog h2')).to_have_text(f'Join {name}’s game')
    assert guest.locator('#edit input[required]').input_value() not in bots | {name}
    expect(guest.locator('#edit input[required]')).not_to_have_value('')
    expect(guest.locator('[data-op="dog:3"]')).not_to_have_class('plain active')
    expect(host.locator('.player')).to_have_count(1)
    expect(guest.locator('.dogs button')).to_have_count(24)
    expect(guest.locator('.install')).to_have_count(0)
    expect(guest.locator('.dogs')).to_have_text('')
    suggestion = guest.get_by_label('Nickname').input_value()
    expect(guest.locator('#edit button.primary')).to_be_in_viewport(ratio=.99)
    tap(guest, 'dog:0')
    expect(guest.get_by_role('button', name='Blonde Doodle')).to_have_attribute('aria-pressed', 'true')
    expect(guest.get_by_label('Nickname')).to_have_value(suggestion)
    guest.get_by_label('Nickname').fill('Muffin')
    tap(guest, 'dog:19')
    expect(guest.get_by_role('button', name='Miniature Schnauzer')).to_have_attribute('aria-pressed', 'true')
    tap(guest, 'dog:23')
    expect(guest.get_by_role('button', name='Black and white Border Collie')).to_have_attribute('aria-pressed', 'true')
    expect(guest.get_by_label('Nickname')).to_have_value('Muffin')
    guest.locator('#edit button.primary').tap()
    expect(host.locator('.player')).to_have_count(2)
    expect(host.locator('.player').filter(has_text='Muffin').locator('.dog')).to_have_attribute('src', '/static/art/dog23.png')
    expect(guest.locator('.my-name')).to_have_text('Muffin')
    expect(guest.locator('.privacy')).to_have_count(0)
    host.emulate_media(reduced_motion='reduce')
    host.get_by_role('button', name='Paw-five Muffin').tap()
    for page in (host, guest):
        expect(page.locator('.setup .paw-five')).to_be_visible()
        expect(page.locator('.greet')).to_have_count(1)
    expect(guest.locator('.setup .paw-five')).to_have_count(0)
    tap(guest, 'leave')
    tap(guest, 'leaveNow')
    expect(guest.locator('.welcome')).to_be_visible()
    guest.goto(link)
    expect(guest.locator('.my-name')).to_have_text('Muffin')
    expect(guest.locator('dialog')).not_to_be_visible()
    tap(host, 'rounds:0')
    expect(guest.locator('[data-op="rounds:0"].active')).to_be_disabled()
    for count in [3, 4]:
        tap(host, 'bot')
        expect(host.locator('.player')).to_have_count(count)
    expect(host.locator('.name-line .you-tag')).to_have_count(1)
    speed = host.get_by_role('group', name='Speed')
    expect(speed.locator('button')).to_have_count(4)
    assert speed.evaluate('''row => {
      const label = row.firstChild.getBoundingClientRect()
      return [...row.querySelectorAll('button')].every(button => {
        const r = button.getBoundingClientRect()
        return r.left >= label.right && r.top <= label.top && r.bottom >= label.bottom
      })
    }''')
    tap(host, 'level:2')
    expect(guest.locator('.levels .active')).to_have_text(['Hard', '1'])
    for p in (host, guest):
        assert p.evaluate('document.documentElement.scrollHeight <= innerHeight')
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    guest.touchscreen.tap(3, 220)
    expect(guest.locator('dialog h2')).to_have_text('Leave game?')
    tap(guest, 'close')
    host.touchscreen.tap(3, 220)
    expect(host.locator('dialog h2')).to_have_text('Cancel game?')
    host.locator('dialog .wide[data-op="close"]').tap()
    tap(host, 'leave')
    tap(host, 'cancelGame')
    for p in host, guest:
        expect(p.locator('.welcome')).to_be_visible()
    expect(guest.locator('#toast')).to_contain_text('host cancelled')
    assert not errors, errors
    browser.close()
    print('Invite sharing, new/returning players and compact multiplayer setup passed')
