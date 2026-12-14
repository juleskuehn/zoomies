"""Two real touch clients. Only this test process deals identical cards."""

import asyncio
import os
import sys
from contextlib import contextmanager
from pathlib import Path
from threading import Thread
from unittest.mock import patch

from aiohttp.test_utils import TestServer
from playwright.sync_api import expect, sync_playwright


@contextmanager
def test_server():
    # Keep duplicate openings out of the actual game and exercise the real
    # WebSocket server, including race arbitration and reconnection.
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from server import Hand, app

    def deal():
        deck = [i for i in range(40) if i not in (30, 31, 10)]
        return Hand(deck[:10], [[30], [31], [10]], deck[10:])

    loop = asyncio.new_event_loop()
    server = TestServer(app)
    thread = Thread(target=loop.run_forever, daemon=True)

    def run(coro):
        asyncio.run_coroutine_threadsafe(coro, loop).result(timeout=5)

    with patch.object(Hand, "deal", side_effect=deal):
        thread.start()
        try:
            run(server.start_server())
            yield str(server.make_url("/"))
        finally:
            run(server.close())
            loop.call_soon_threadsafe(loop.stop)
            thread.join()
            loop.close()


errors = []


def touch(page, action, el=None):
    points = []
    if el:
        r = el.bounding_box()
        points = [{"x": r["x"] + r["width"] / 2, "y": r["y"] + r["height"] / 2}]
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


with test_server() as url, sync_playwright() as pw:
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
    # Swiping up on Home must not move the menu. Only the rules scroll in Help.
    menu = a.locator('.menu')
    menu_box = menu.bounding_box()
    touch(a, "Start", menu)
    touch(a, "Move", a.locator("h1"))
    touch(a, "End")
    tap(a, "help")
    practice = a.locator('[data-op="practice"]')
    expect(practice).to_be_in_viewport(ratio=1)
    close = a.locator('[data-op="close"]')
    close_box = close.bounding_box()
    touch(a, "Start", a.locator(".guide"))
    touch(a, "Move", practice)
    touch(a, "End")
    a.wait_for_function("document.querySelector('.guide').scrollTop > 0")
    assert close.bounding_box() == close_box
    tap(a, "close")
    assert a.evaluate("scrollY") == 0 and menu.bounding_box() == menu_box
    tap(a, "help")
    expect(practice).to_be_in_viewport(ratio=1)
    tap(a, "practice")
    expect(a.locator(".lesson")).to_be_visible()
    tap(a, "home")
    for op, panel in (("create", ".room-head"), ("browse", "#join")):
        tap(a, op)
        expect(a.locator(panel)).to_be_visible()
        a.touchscreen.tap(5, 220)
        expect(a.locator(".welcome")).to_be_visible()
    tap(b, "profile")
    tap(b, "dog:4")
    b.locator("#edit input").fill("Second")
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
    expect(b.locator(".levels .active")).to_have_text("Hard")
    a.locator('[data-op^="remove:"]').tap()
    expect(b.locator(".player")).to_have_count(2)
    tap(a, "start")
    a.locator(".table").wait_for()
    expect(a.locator('[data-op="pause"]')).to_have_count(0)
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
        expect(p.locator("#total")).to_have_text("1 played · -17 pts")

    # Previews follow the other phone; returning to private space and
    # canceling clear the ghost without placing a card.
    held(a, "Green 2", 12)
    expect(b.locator(".remote-card .c3 b")).to_have_text("2")
    touch(a, "Move", cell(a, 13))
    b.wait_for_function(
        "parseFloat(document.querySelector('.remote-card').style.left)>30"
    )
    touch(a, "Move", a.locator(".divider"))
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
    expect(b.locator("#total")).to_have_text("1 played · -17 pts")
    check(b, 12, "Green 1")
    held(b, "Green 2", 12)
    target(b, 12)
    touch(b, "End")
    check(a, 12, "Green 2")
    a.reload()
    expect(a.locator("#total")).to_have_text("3 played · -11 pts")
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
        assert backs.last.bounding_box()["x"] < deck["x"] - deck["width"] / 2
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
    from server import Hand

    tap(a, "create")
    code = a.locator(".code").inner_text().strip()
    expect(a.locator('[data-op="privacy"]')).to_have_text("Private")
    tap(a, "privacy")  # Explicitly reopen the remembered private room for discovery.
    tap(b, "browse")
    tap(b, "join:" + code)
    expect(a.locator(".player")).to_have_count(2)
    deals = [Hand([0], [[5], [7], [9]], [], played=n) for n in (4, 0, 4, 0)]
    with patch.object(Hand, "deal", side_effect=deals):
        for winner in (a, b):
            tap(a, "start")  # First rematch starts without a Ready signal.
            winner.locator(".table").wait_for()
            winner.locator(".countdown").wait_for(state="detached")
            expect(winner.locator(".rival.last-card")).to_have_count(1)
            winner.locator(".reserve.last-card").tap()
            cell(winner, 0).tap()
            expect(winner.locator(".finish h2")).to_have_text("You win!")
            assert winner.locator("main").evaluate("el => el.inert")
            assert winner.locator("header").evaluate("el => el.inert")
            winner.touchscreen.tap(32, 35)
            expect(winner.locator("dialog")).not_to_be_visible()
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
    expect(b.locator(".score-label")).to_have_text("Total scores")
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
    expect(b.locator("#toast")).to_contain_text("join another")
    expect(b.locator(".welcome")).to_be_visible()
    assert not errors, errors
    print(
        "Two-player mobile race, profile, privacy, room ownership, reconnection and draw cycle passed"
    )
    browser.close()
