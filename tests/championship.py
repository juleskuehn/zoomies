"""Play five short deals through real WebSocket clients across two browser engines."""

import os
from playwright.sync_api import expect, sync_playwright
from browser_server import game_server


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
        tap(a, "rounds:2")
        b.goto(f"{url}?room={code}")
        expect(a.locator(".player")).to_have_count(2)
        expect(b.locator('[data-op="rounds:2"].active')).to_be_disabled()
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
            if n == 2:
                b.emulate_media(reduced_motion='reduce')
            for page in (a, b):
                page.evaluate("""() => {
                  window.banners = []
                  window.watcher = new MutationObserver(records => {
                    for (const record of records) for (const el of record.addedNodes) {
                      if (el.classList?.contains('finish-banner')) {
                        banners.push([el.textContent.trim(), el.classList.contains('mine'),
                          !!document.querySelector('main[inert] .table')])
                      }
                    }
                  })
                  watcher.observe(document.querySelector('main'), {childList:true})
                }""")
            a.locator(".reserve").tap()
            a.locator('[data-dst="5"]').tap()
            for p in (a, b):
                expect(p.locator(".finish")).to_contain_text(
                    f"Round {n} of 5 · Photo finish!"
                )
                expect(p.locator(".quip")).to_have_count(0)
                expect(p.locator(".finish h2")).to_have_text("You win!")
                expect(p.locator(".award")).to_have_text(["First out", "Top score"])
            for page in (a, b):
                seen = page.evaluate('() => { watcher.disconnect(); return banners }')
                if page == a:
                    assert seen == [['First out!', True, True]], seen
                elif n == 2:
                    assert not seen, seen
                    page.emulate_media(reduced_motion='no-preference')
                else:
                    assert seen == [['Biscuit finished first!', False, True]], seen
                expect(page.locator('.finish-banner')).to_have_count(0)
            expect(b.locator(".player .my-name")).to_have_text("Marshmallow")
            expect(a.locator('[data-op="lobby"]')).to_have_count(int(n == 5))
            if n == 5:
                expect(a.locator('.tally')).to_have_text('Adding up scores…')
                expect(a.locator('[data-op="lobby"]')).to_be_hidden()
                expect(a.locator('[data-op="start"]')).to_be_hidden()
            a.wait_for_function('!document.querySelector("main").inert')
            if n == 1:
                a.locator("button.reaction").first.tap()
                b.locator(".paw-five").wait_for(state="attached")
            if n == 5:
                expect(b.locator(".podium .my-name")).to_have_text("Marshmallow")
                for p in (a, b):
                    expect(p.locator(".podium .dog").first).to_be_visible()
                    expect(p.locator(".podium .my-name")).to_have_css('font-weight', '400')
                    expect(p.locator(".rank-1 .podium-name")).to_have_text(
                        "Marshmallow"
                    )
                    expect(p.locator(".rank-1 strong")).to_have_text("15 pts")
                    expect(p.locator(".rank-2 .medals .crown")).to_be_visible()
                expect(a.locator('[data-op="lobby"]')).to_be_visible()
                button = a.locator('[data-op="start"]')
                position = button.bounding_box()
                # Focus alone does not pause. After a full podium turn, a tap
                # on the guest's award keeps it up while the host cycles back.
                a.get_by_role('button', name='Standings').focus()
                a.wait_for_timeout(4500)
                expect(a.locator('.podium')).to_be_visible()
                for p in (a, b):
                    expect(p.locator('.highlights')).to_be_visible(timeout=6000)
                    expect(p.locator('.prize small')).to_have_text(['Most cards played', 'Best round', 'Most first outs'])
                    expect(p.locator('.prize > span')).to_have_text(['25', '+3 pts', '5'])
                    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
                expect(a.locator('.prize').first).to_contain_text('Marshmallow')
                expect(b.locator('.prize').first).to_contain_text('You')
                b.locator('.prize').first.tap()
                assert button.bounding_box() == position
                expect(a.locator('.rank-1 strong')).to_have_text('15 pts', timeout=7500)
                expect(b.locator('.highlights')).to_be_visible()
                a.get_by_role('button', name='Highlights').tap()
                expect(a.locator('.highlights')).to_be_visible()
                a.get_by_role('button', name='Standings').tap()
            for page in (a, b):
                expect(page.locator(".reaction img")).to_have_count(4)
                page.wait_for_function(
                    "[...document.querySelectorAll('.reaction img')].every(img => img.naturalWidth === 360)"
                )
            if n == 1:
                expect(a.locator('.score-label')).to_have_text('Total scores · 2 points behind')
                expect(b.locator('.score-label')).to_have_text('Total scores · You lead by 2')
                tap(a, 'help')
                expect(a.locator('dialog h2')).to_have_text('Scoring')
                expect(a.locator('dialog')).to_contain_text('The highest total wins the Dog Bowl.')
                tap(a, 'close')
            tap(b, "ready")
            expect(a.locator(".ready-check")).to_be_visible()
            expect(b.locator(".ready-done")).to_be_disabled()
            if n == 5:
                expect(b.locator('.highlights .ready-check')).to_be_visible()
                expect(a.locator('.podium .ready-check')).to_be_visible()
            for page in (a, b):
                expect(page.locator('.park-reward')).to_contain_text('XP')
                park = page.evaluate("JSON.parse(localStorage['zoomies.park.v1'])")
                assert park['rounds'] == n and park['xp'] > 0
                assert park['firsts'] == (n if page == a else 0)
            print("Round", n, "passed", flush=True)
        tap(b, 'night')
        expect(b.locator('.night tbody tr')).to_have_count(4)
        expect(b.locator('.night tbody tr').first.locator('td')).to_have_text(['1', '0', '+3'])
        expect(b.locator('.night tbody tr').nth(1).locator('td')).to_have_text(['0', '5', '+1'])
        assert b.evaluate('document.querySelector("dialog").scrollWidth <= innerWidth')
        tap(a, 'lobby')
        tap(a, 'night')
        expect(a.locator('.night tbody tr')).to_have_count(4)
        tap(a, 'close')
        tap(a, "start")
        expect(a.locator(".hand")).to_be_visible()
        expect(b.locator(".hand")).to_be_visible()
        assert not errors, errors
        host.close()
        guest.close()


if __name__ == "__main__":
    with game_server("championship") as url:
        play(url)
