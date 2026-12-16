"""Optional composer smoke test. Requires mido and Playwright, no server."""
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


root = Path(__file__).resolve().parents[1]
with TemporaryDirectory() as tmp, sync_playwright() as pw:
    page_file = Path(tmp) / 'loop.html'
    subprocess.run([sys.executable, 'music/import_race.py', 'music/loose-leash-148.mid',
                    '--preview', page_file], cwd=root, check=True)
    for browser in [pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium')), pw.webkit.launch()]:
        p = browser.new_page(viewport=dict(width=740, height=360), has_touch=True, is_mobile=True)
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.context.set_offline(True)
        p.add_init_script('''
          window.mix = []
          const target = AudioParam.prototype.setTargetAtTime
          AudioParam.prototype.setTargetAtTime = function(value, ...args) {
            if (value === 4) mix.push(this)
            return target.call(this, value, ...args)
          }
        ''')
        p.goto(page_file.as_uri())
        p.locator('#play').tap()
        for left, bpm in [(10, 148), (6, 160), (3, 178), (1, 190)]:
            p.locator(f'[value="{left}"]').tap()
            expect(p.locator('#tempo')).to_have_text(f'{bpm} BPM')
            expect(p.locator('i.current')).to_have_count(1)
        p.locator('#boost').tap()
        p.wait_for_function('mix.length === 4 && mix.every(g => g.value > 3.9)')
        p.get_by_text('Bass', exact=True).tap()
        p.wait_for_function('mix[0].value < 0.01 && mix[1].value > 3.9')
        p.locator('#play').tap()
        expect(p.locator('#tempo')).to_have_text('Stopped')
        assert not errors, errors
        browser.close()
        print(browser.browser_type.name, 'offline export, live stages, boost and mute passed')
