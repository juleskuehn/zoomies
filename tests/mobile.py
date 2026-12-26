"""Two real touch clients. Only this test process deals identical cards."""

import os
from playwright.sync_api import expect, sync_playwright
from browser_server import game_server

errors = []


def touch(page, action, el=None, x=0.5, y=0.5):
    points = []
    if el:
        r = el.bounding_box()
        points = [{"x": r["x"] + r["width"] * x, "y": r["y"] + r["height"] * y}]
    page.cdp.send(
        "Input.dispatchTouchEvent", {"type": "touch" + action, "touchPoints": points}
    )


def switch_apps(page):
    # Headless pages don't reliably hide when another window takes focus.
    page.evaluate("""() => {
      Object.defineProperty(document, 'hidden', {value:true, configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }""")


def tap(p, op):
    p.locator('[data-op="' + op + '"]').tap()


with game_server("mobile") as url, sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium")
    )
    a, b = [
        browser.new_page(
            viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True
        )
        for _ in range(2)
    ]
    for p in (a, b):
        p.cdp = p.context.new_cdp_session(p)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.set_default_timeout(4200)
        p.add_init_script("""
          window.cues = [];
          new MutationObserver(records => {
            for (const r of records) for (const n of r.addedNodes) {
              if (n.matches?.('.returning,.spark,.flying:not(.held)')) cues.push(n.className);
            }
          }).observe(document,{childList: true,subtree: true});
        """)
        p.goto(url)
        p.wait_for_timeout(250)
    # Swiping up on Home must not move the menu. The whole quick reference fits without scrolling.
    menu = a.locator('.menu')
    menu_box = menu.bounding_box()
    touch(a, "Start", menu)
    touch(a, "Move", a.locator("h1"))
    # Release at rest: a fling can consume the following tap to stop momentum.
    a.wait_for_timeout(160)
    touch(a, "End")
    tap(a, "help")
    practice = a.locator('[data-op="practice"]')
    expect(practice).to_be_in_viewport(ratio=1)
    close = a.locator('[data-op="close"]')
    close_box = close.bounding_box()
    touch(a, "Start", a.locator(".guide"))
    touch(a, "Move", practice)
    a.wait_for_timeout(160)
    touch(a, "End")
    expect(a.locator('.guide h2')).to_have_text('How to play')
    expect(a.locator('.guide dt')).to_have_text(['Goal', 'Shared piles', 'Fetch pile', 'Stack piles'])
    expect(a.locator('.guide dd').first).to_contain_text('empty your Dogpile')
    expect(a.locator('.guide')).to_be_in_viewport(ratio=1)
    assert a.locator('dialog').evaluate('el => el.scrollHeight <= el.clientHeight')
    assert close.bounding_box() == close_box
    tap(a, "close")
    assert a.evaluate("scrollY") == 0 and menu.bounding_box() == menu_box
    tap(a, "help")
    expect(practice).to_be_in_viewport(ratio=1)
    tap(a, "practice")
    expect(a.locator(".lesson")).to_be_visible()
    first = a.locator('.lane').first
    for _ in range(2):
        a.locator('.reserve').tap()
        first.tap()
    a.locator('[data-src="0"]').tap()
    a.evaluate("""() => {
      const slot = document.querySelector('[data-src="0"]')
      const observer = new MutationObserver(() => {
        observer.disconnect()
        const face = slot.querySelector('.face')
        const flight = face.getAnimations()[0]
        if (!flight) return
        flight.pause()
        flight.currentTime = 0
        const x = el => el.getBoundingClientRect().x
        window.fromDogpile = Math.abs(x(face) - x(document.querySelector('.reserve'))) < 1
        flight.play()
      })
      observer.observe(slot, {childList:true})
    }""")
    a.locator('[data-src="1"]').tap()
    assert a.evaluate('window.fromDogpile')
    expect(a.locator('.reserve b')).to_have_text('4')
    expect(a.locator('[data-src="0"] b')).to_have_text('8')
    expect(a.locator('.lesson')).to_contain_text('one card left in your Dogpile')
    a.locator('.wood').tap()
    expect(a.locator('.lesson')).to_contain_text('tap Fetch again')
    a.locator('.wood').tap()
    a.locator('.discard').tap()
    first.tap()
    a.locator('.reserve').tap()
    first.tap()
    done = a.locator('.lesson button.primary')
    expect(done).to_have_css('color', 'rgb(17, 17, 17)')
    a.locator('.lesson [data-op=home]').tap()
    for op, panel in (("create", ".room-head"), ("browse", "#join")):
        tap(a, op)
        expect(a.locator(panel)).to_be_visible()
        a.touchscreen.tap(5, 220)
        expect(a.locator(".welcome")).to_be_visible()
    tap(b, "profile")
    expect(b.locator('#edit .preferences input')).to_have_count(4)
    for setting in ["hints", "autoFill", "music", "vibration"]:
        toggle = b.locator(f'#edit [name="{setting}"]')
        expect(toggle).to_be_checked()
        toggle.uncheck()
    tap(b, "dog:4")
    b.locator("#edit input[required]").fill("Second")
    b.locator("#edit button.primary").tap()
    b.reload()
    tap(b, "profile")
    expect(b.locator('#edit input:checked')).to_have_count(0)
    b.locator("#edit button.primary").tap()
    tap(a, "create")
    code = a.locator(".code").inner_text().strip()
    tap(b, "browse")
    expect(b.locator('[data-op="join:' + code + '"]')).to_be_visible()
    tap(a, "privacy")
    expect(b.locator('[data-op="join:' + code + '"]')).to_have_count(0)
    b.locator("#join input").fill(code.lower())
    b.locator("#join button").tap()
    expect(b.locator(".player")).to_have_count(2)
    tap(a, "bot")
    tap(a, "level:2")
    expect(b.locator('[data-op="level:2"].active')).to_have_text("Hard")
    a.locator('[data-op^="remove:"]').tap()
    expect(b.locator(".player")).to_have_count(2)
    tap(a, "start")
    a.locator(".table").wait_for()
    expect(a.locator('[data-op="pause"]')).to_have_count(0)
    for page in (a, b):
        expect(page.locator('.introductions small')).to_have_text('Bean')
    switch_apps(a)  # Multiplayer must remain live for the following moves.
    a.locator(".countdown").wait_for(state="detached")

    def cell(p, index):
        return p.locator(".lane").nth(index)

    def held(p, label, index):
        touch(p, "Start", p.locator(f'.stacks [aria-label="{label}"]'))
        touch(p, "Move", cell(p, index))

    def target(p, index):
        expect(p.locator(".lane.valid")).to_have_count(1)
        expect(p.locator(".lane.valid")).to_have_attribute("data-dst", str(index + 3))

    def check(p, index, label):
        expect(cell(p, index)).to_have_attribute("aria-label", label)

    # No hints through the countdown or during the first three seconds.
    expect(a.locator(".slot.ready")).to_have_count(0)
    a.wait_for_timeout(2350)
    expect(a.locator(".slot.ready")).to_have_count(0)
    expect(a.locator(".slot.ready")).to_have_count(2)
    assert (
        a.locator(".slot.ready .face").first.evaluate(
            "el => getComputedStyle(el,'::after').animationName"
        )
        == "hint"
    )

    expect(b.locator(".slot.ready")).to_have_count(0)
    # Both attempt to open on exactly the same square. The second 1 must
    # take the closest unused spot instead of overwriting or sorting the first.
    for p in (a, b):
        expect(p.locator(".lane .face")).to_have_count(0)
        held(p, "Green 1", 12)
        target(p, 12)
    for p in (a, b):
        expect(p.locator(".remote-card .c3 b")).to_have_text("1")
        expect(p.locator(".lane .face")).to_have_count(0)
        assert cell(p, 12).evaluate(
            "el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2).closest('button')===el}"
        )
    touch(a, "End")
    check(b, 12, "Green 1")
    expect(b.locator(".remote-card")).to_have_count(0)
    assert not b.evaluate("cues.some(c=>c.includes('flying'))")
    touch(b, "End")
    for p in (a, b):
        expect(p.locator(".lane .face")).to_have_count(2)
        check(p, 12, "Green 1")
        check(p, 13, "Green 1")
        expect(p.locator(".lanes img")).to_have_count(0)
    # Only the second player opted out. Tapping the open slot refills it.
    expect(a.locator(".reserve .count-badge")).to_have_text("9")
    expect(b.locator(".reserve .count-badge")).to_have_text("10")
    b.locator(".open-stack").tap()
    expect(b.locator(".open-stack")).to_have_count(0)
    expect(b.locator(".reserve .count-badge")).to_have_text("9")

    # Previews follow the other phone; returning to private space and
    # canceling clear the ghost without placing a card.
    held(a, "Green 2", 12)
    expect(b.locator(".remote-card .c3 b")).to_have_text("2")
    # Even with duplicate legal piles, show the other phone which one
    # was targeted when the finger runs past its right edge.
    touch(a, "Move", cell(a, 13), x=1.2)
    target(a, 13)
    b.wait_for_function(
        "parseFloat(document.querySelector('.remote-card').style.left)>30"
    )
    touch(a, "Move", a.locator(".reserve"))
    expect(b.locator(".remote-card")).to_have_count(0)
    touch(a, "End")
    check(b, 12, "Green 1")
    check(b, 13, "Green 1")

    # A third opening by tap, arbitrarily across the board.
    a.locator('.stacks [aria-label="Yellow 1"]').tap()
    cell(a, 3).tap()
    check(b, 3, "Yellow 1")
    held(a, "Green 2", 3)
    expect(a.locator(".lane.valid")).to_have_count(0)
    touch(a, "Move", cell(a, 12))
    target(a, 12)
    touch(a, "Move", cell(a, 13))
    target(a, 13)
    touch(a, "Move", cell(a, 0))
    expect(a.locator(".lane.valid")).to_have_count(0)
    touch(a, "Move", cell(a, 13))
    held(b, "Green 2", 13)
    for p in (a, b):
        target(p, 13)
        expect(p.locator(".lane.contested")).to_have_count(1)
    # Move off the pile so the card is in flight when the other player wins.
    touch(b, "Move", cell(b, 4))
    expect(a.locator(".lane.contested")).to_have_count(0)
    b.wait_for_timeout(110)
    touch(a, "End")
    check(b, 13, "Green 2")
    # Even though 12 is now the only matching 1, B never aimed there.
    # Check immediately, before the idle timeout could hide a false preview.
    check(a, 13, "Green 2")
    assert not a.locator(".remote-card").count()
    expect(b.locator(".held")).to_have_count(1)
    assert not a.evaluate("cues.includes('spark victory')")
    touch(b, "Move", cell(b, 13))
    touch(b, "End")
    expect(b.locator(".held")).to_have_count(0)
    b.wait_for_function(
        "cues.includes('spark poof') && cues.includes('flying returning')"
    )
    a.wait_for_function("cues.includes('spark victory')")
    assert b.evaluate("cues.filter(c => c.includes('returning')).length") == 1
    expect(b.locator('.stacks [aria-label="Green 2"]')).to_have_count(1)
    expect(b.locator(".reserve .count-badge")).to_have_text("9")
    check(b, 12, "Green 1")
    held(b, "Green 2", 12)
    # The held card still overlaps the bottom row after the finger left the grid.
    touch(b, "Move", cell(b, 12), y=1.2)
    target(b, 12)
    touch(b, "End")
    check(a, 12, "Green 2")
    touch(b, "Start", b.locator(".reserve"))
    touch(b, "Move", b.locator(".open-stack"))
    expect(b.locator(".open-stack.valid")).to_have_count(1)
    touch(b, "End")
    expect(b.locator(".reserve .count-badge")).to_have_text("8")
    a.reload()
    expect(a.locator(".reserve .count-badge")).to_have_text("7")
    for p in (a, b):
        check(p, 3, "Yellow 1")
        check(p, 12, "Green 2")
        check(p, 13, "Green 2")
    expect(a.locator(".rival.top .mini-stock")).to_have_text("27")
    expect(a.locator(".rival.top .mini-slot").nth(4).locator(".face")).to_have_count(0)
    deck = b.locator(".wood").bounding_box()
    expect(b.locator(".wood span")).to_have_text("27")
    # Record the live flip rather than relying on a screenshot at exactly 95 ms.
    b.evaluate("""()=>{
      window.flips=[];
      window.firstFlip=[];
      window.packets=[];
      const pile = document.querySelector('.discard');
      new MutationObserver(()=>{
        const backs = document.querySelectorAll('.fetch-packet .back');
        if (backs.length) packets.push(backs.length);
        const under=pile.querySelector('.under');
        const front=pile.querySelector('.face:not(.under)');
        if (!under && front?.classList.contains('landing')) {
          const record = () => {
            if (front.isConnected && front.classList.contains('landing')) {
              firstFlip.push(getComputedStyle(pile,'::before').content);
              requestAnimationFrame(record);
            }
          };
          record();
        }
        if (under && front.getAnimations().length) {
          flips.push([under.innerText.trim(),front.innerText.trim(),getComputedStyle(under).position]);
          // Both sides move together, turning edge-on halfway between slots.
          if (flips.length === 1) {
            const back = document.querySelector('.fetch-packet .back:last-child');
            const animations = [back,front].map(el => el.getAnimations()[0]);
            window.midFlip = animations.map(a => {
              const duration = a.effect.getTiming().duration;
              a.currentTime = duration / 2;
              const r = a.effect.target.getBoundingClientRect();
              return [duration,r.left,r.top,r.width,r.height];
            });
          }
        }
      }).observe(pile,{childList:true});
    }""")
    # Start a pull and cancel it. No card or draw is committed on pointerdown.
    wood = b.locator(".wood")
    for action in ["Cancel", "End"]:
        touch(b, "Start", wood)
        touch(b, "Move", b.locator(".discard"))
        backs = b.locator(".fetch-packet .back")
        expect(backs).to_have_count(3)
        assert backs.last.bounding_box()['y'] < deck['y'] - deck['height'] * .3
        assert backs.first.bounding_box()['y'] > backs.last.bounding_box()['y'] + 4
        expect(wood.locator("span")).to_have_text("27")
        expect(b.locator(".discard .face")).to_have_count(0)
        touch(b, action)
        if action == "Cancel":
            expect(backs).to_have_count(0)
    for i, left in enumerate([24, 21, 18, 15, 12, 9, 6, 3, 0, 24]):
        if i == 1:
            wood.press("Enter")
        elif i > 1:
            wood.tap()
        expect(b.locator(".wood span")).to_have_text(str(left))
        expect(a.locator(".rival.top .mini-stock")).to_have_text(str(left))
        expect(a.locator(".rival.top .mini-slot").nth(4)).to_have_attribute(
            "aria-label", b.locator(".discard").get_attribute("aria-label")
        )
        if left == 24 and not b.evaluate("flips.length"):
            b.wait_for_function("!document.querySelector('.discard .landing')")
            frames = b.evaluate("firstFlip")
            assert frames and set(frames) == {"none"}, frames
            assert b.evaluate(
                "getComputedStyle(document.querySelector('.discard'),'::before').content !== 'none'"
            )
        assert b.locator(".wood").bounding_box() == deck
        expect(b.locator(".discard .face:not(.under)")).to_be_visible()
        expect(b.locator(".discard.deep")).to_have_count(1)
    expect(b.locator(".discard .under")).to_have_count(0)
    # All ten draws, including the wrap, turn three backs as one packet.
    expect(b.locator(".fetch-packet")).to_have_count(0)
    assert b.evaluate("packets") == [3] * 10
    for duration, x, y, width, height in b.evaluate('midFlip'):
        assert duration == 185 and width < 1 and abs(height - deck['height']) < 1
        assert abs(x - (deck['x'] - .05 * deck['width'])) < 1
        assert y < deck['y'] - deck['height'] * .3
    flips = b.evaluate("flips")
    assert len(flips) >= 9 and all(
        old != new and position == "absolute" for old, new, position in flips
    ), flips
    tap(a, "leave")
    tap(a, "leaveNow")
    expect(b.locator('[data-op="bot"]')).to_have_count(1)
    tap(b, "leave")
    expect(b.locator(".welcome")).to_be_visible()
    # A guest wins the second round but still trails the overall leader.
    tap(a, "create")
    code = a.locator(".code").inner_text().strip()
    expect(a.locator('[data-op="privacy"]')).not_to_be_checked()
    tap(a, "privacy")  # Explicitly reopen the remembered private room for discovery.
    tap(b, "browse")
    tap(b, "join:" + code)
    expect(a.locator(".player")).to_have_count(2)
    for winner in (a, b):
        tap(a, "start")  # First rematch starts without a Ready signal.
        winner.locator(".table").wait_for()
        winner.locator(".countdown").wait_for(state="detached")
        expect(winner.locator(".rival.last-card")).to_have_count(1)
        winner.locator(".reserve.last-card").tap()
        # Check the longer hold and tap guard, including scoreboard insertion.
        winner.evaluate("""() => {
          window.resultLocked = null
          const main = document.querySelector('main')
          const watcher = new MutationObserver(() => {
            if (main.querySelector('.results')) {
              window.resultLocked = main.inert && document.querySelector('header').inert
              watcher.disconnect()
            }
          })
          watcher.observe(main, {childList:true})
        }""")
        cell(winner, 0).tap()
        winner.wait_for_function("""() => {
          const anim = document.querySelector('.finish-banner.mine')?.getAnimations()[0]
          return anim && anim.currentTime - anim.effect.getTiming().delay >= 1100
        }""")
        expect(winner.locator('.finish-ribbon')).to_have_text('First out!')
        assert winner.locator("main").evaluate("el => el.inert")
        assert winner.locator("header").evaluate("el => el.inert")
        winner.touchscreen.tap(32, 35)
        expect(winner.locator("dialog")).not_to_be_visible()
        expect(winner.locator(".finish h2")).to_have_text("You win!")
        assert winner.evaluate('window.resultLocked')
    expect(b.locator(".score-label")).to_have_text("Round scores")
    expect(b.locator(".player .played")).to_have_text(["1 played", "4 played"])
    expect(b.locator(".player .gain")).to_have_text(["+1", "+2"])
    expect(b.locator(".player strong")).to_have_count(0)
    expect(b.locator(".player").first).to_contain_text("Second")
    expect(a.locator(".finish h2")).to_have_text("You win!")
    expect(b.locator(".award")).to_have_text(["First out", "Top score"])
    expect(b.locator(".waiting")).to_contain_text("next round")
    expect(b.locator('main [data-op="leaveNow"]')).to_have_count(0)
    tap(b, "ready")
    expect(b.locator(".ready-done")).to_be_disabled()
    expect(a.locator(".ready-check")).to_have_count(1)
    expect(b.locator(".score-label")).to_have_text("Total scores · 8 points behind")
    expect(a.locator(".score-label")).to_have_text("Total scores · You lead by 8")
    expect(b.locator(".player strong")).to_have_text(["7", "-1"])
    expect(b.locator(".player").last).to_contain_text("Second")
    expect(b.locator(".finish h2")).to_have_text("You win!")
    tap(b, "leave")
    tap(b, "leaveNow")
    expect(b.locator(".welcome")).to_be_visible()
    # Solo play is paused by the server, including when the page reloads.
    tap(a, "bot")
    tap(a, "start")
    tap(a, "pause")
    expect(a.locator("dialog h2")).to_have_text("Game paused")
    a.keyboard.press("Escape")
    a.touchscreen.tap(4, 210)
    expect(a.locator("dialog")).to_be_visible()
    tap(a, "resume")
    expect(a.locator("dialog")).not_to_be_visible()
    a.locator(".countdown").wait_for(state="detached")
    cards = a.locator(".hand .face b").all_text_contents()
    switch_apps(a)
    expect(a.locator("dialog h2")).to_have_text("Game paused")
    tap(a, "resume")
    expect(a.locator(".hand .face b")).to_have_text(cards)
    a.reload()
    expect(a.locator("dialog h2")).to_have_text("Game paused")
    tap(a, "resume")
    expect(a.locator(".hand .face b")).to_have_text(cards)
    tap(a, "leave")
    tap(a, "leaveNow")
    expect(a.locator(".welcome")).to_be_visible()
    b.evaluate("sessionStorage.token='expired';sessionStorage.roomCode='ABCDE'")
    b.reload()
    expect(b.locator("#toast")).to_have_text("That game is no longer available.")
    expect(b.locator(".welcome")).to_be_visible()
    assert not errors, errors
    print(
        "Two-player mobile race, profile, privacy, room ownership, reconnection and draw cycle passed"
    )
    browser.close()
