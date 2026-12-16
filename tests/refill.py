"""Check the manual refill area with real drag input, including the caption."""
import os
from playwright.sync_api import expect, sync_playwright
from browser_server import game_server


def run(browser, url):
    page = browser.new_page(viewport={'width': 320, 'height': 568}, is_mobile=True, has_touch=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url)
    page.evaluate('''async () => {
      const { Board } = await import('/static/board.js')
      document.body.className = 'play'
      window.moves = []
      window.setup = count => {
        window.board?.destroy()
        const send = (op, data) => { if (op === 'move') moves.push(data.dst) }
        window.board = new Board(document.querySelector('main'), send, 'a', {count, autoFill:false})
        const stacks = count === 5 ? [[], [25], [15], [8], []] : [[], [25], [15]]
        board.update({players:[{id:'a'}], lanes:Array(16).fill(0), delay:0},
            {stacks, reserve:4, left:5, wood:10, discard:24, used:1})
      }
    }''')

    def point(sel, fraction=.5):
        box = page.locator(sel).bounding_box()
        return box['x'] + box['width'] * fraction, box['y'] + box['height'] / 2

    for count in [3, 5]:
        # Red 5 can stack on yellow 6, not blue 6. Empty slots at the ends.
        for target, fraction, expected in [('[data-src="1"]', .5, 0), ('[data-src="2"]', .5, 2),
                                           ('#stack-label', .9, 0 if count == 3 else 4),
                                           ('.discard', .5, None)]:
            page.evaluate('setup', count)
            page.mouse.move(*point('.reserve'))
            page.mouse.down()
            page.mouse.move(*point(target, fraction))
            if expected is None:
                expect(page.locator('.slot.valid')).to_have_count(0)
            else:
                expect(page.locator('.slot.valid')).to_have_attribute('data-dst', str(expected))
            page.mouse.up()
            assert page.evaluate('moves.splice(0)') == ([] if expected is None else [expected])
        page.evaluate('setup', count)
        page.mouse.move(*point('.discard'))
        page.mouse.down()
        page.mouse.move(*point('#stack-label'))
        page.mouse.up()
        assert not page.evaluate('moves.length')
    assert not errors, errors
    page.close()


with game_server() as url, sync_playwright() as pw:
    with pw.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium')) as chrome:
        run(chrome, url)
    with pw.webkit.launch() as webkit:
        run(webkit, url)
    print('Manual refill targeting passed in Chromium and WebKit')
