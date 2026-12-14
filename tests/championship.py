"""Play five short deals through real WebSocket clients across two browser engines."""

import asyncio
import os
import sys
from pathlib import Path
from threading import Thread
from unittest.mock import patch

from aiohttp.test_utils import TestServer
from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import Room, app

# Jump to just before the last card. The guest has earned more points, but
# the host always wins first-out. No test shortcuts exist on the live server.
deal = Room.begin


def last_card(self):
    deal(self)
    self.start = 0
    for player, points in zip(self.players, [0, 5, 2, 3]):
        player.hand.reserve = [0]
        player.hand.played = points
    self.sync()


def tap(page, op):
    page.locator(f'[data-op="{op}"]').tap()


def play(url):
    with sync_playwright() as pw:
        host = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"))
        guest = pw.webkit.launch()
        errors = []
        a, b = [
            browser.new_page(
                viewport={"width": w, "height": h}, has_touch=True, is_mobile=True
            )
            for browser, w, h in [(host, 390, 844), (guest, 320, 568)]
        ]
        for p, avatar, name in [(a, 1, "Biscuit"), (b, 3, "Marshmallow")]:
            p.set_default_timeout(7000)
            p.on("pageerror", lambda err: errors.append(str(err)))
            p.add_init_script(
                f'localStorage.profile=JSON.stringify({{name:"{name}",avatar:{avatar}}})'
            )
        a.goto(url)
        a.wait_for_function("sessionStorage.token")
        tap(a, "create")
        code = a.locator(".code").inner_text().strip()
        b.goto(f"{url}?room={code}")
        expect(a.locator(".player")).to_have_count(2)
        for _ in range(2):
            tap(a, "bot")
        expect(b.locator(".player")).to_have_count(4)
        for n in range(1, 6):
            tap(a, "start")
            expect(a.locator(".hand")).to_be_visible()
            # begin() first sends the usual countdown. Refresh to receive the
            # test's already elapsed start, simulating a player rejoining.
            a.reload()
            expect(a.locator(".reserve b")).to_have_text("1")
            a.locator(".reserve").tap()
            a.locator('[data-dst="5"]').tap()
            for p in (a, b):
                expect(p.locator(".finish")).to_contain_text(
                    f"Round {n} of 5 · Photo finish!"
                )
                expect(p.locator(".finish h2")).to_have_text("You win!")
                expect(p.locator(".award")).to_have_text(["First out", "Top score"])
            a.wait_for_function('!document.querySelector("main").inert')
            if n == 1:
                a.locator("button.reaction").first.tap()
                b.locator(".paw-five").wait_for(state="attached")
            if n == 5:
                for p in (a, b):
                    expect(p.locator(".rank-1 .podium-name")).to_have_text(
                        "Marshmallow"
                    )
                    expect(p.locator(".rank-1 strong")).to_have_text("15 pts")
                    expect(p.locator(".rank-2 .medals .crown")).to_be_visible()
            for page in (a, b):
                expect(page.locator(".reaction img")).to_have_count(4)
                page.wait_for_function(
                    "[...document.querySelectorAll('.reaction img')].every(img => img.naturalWidth === 360)"
                )
            tap(b, "ready")
            expect(a.locator(".ready-check")).to_be_visible()
            expect(b.locator(".ready-done")).to_be_disabled()
            print("Round", n, "passed", flush=True)
        tap(a, "start")
        expect(a.locator(".hand")).to_be_visible()
        expect(b.locator(".hand")).to_be_visible()
        assert not errors, errors
        host.close()
        guest.close()


if __name__ == "__main__":
    loop = asyncio.new_event_loop()
    thread = Thread(target=loop.run_forever, daemon=True)
    server = TestServer(app)
    thread.start()
    with patch.object(Room, "begin", last_card):
        try:
            asyncio.run_coroutine_threadsafe(server.start_server(), loop).result(5)
            play(str(server.make_url("/")))
        finally:
            asyncio.run_coroutine_threadsafe(server.close(), loop).result(5)
            loop.call_soon_threadsafe(loop.stop)
            thread.join()
            loop.close()
