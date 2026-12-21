"""Exercise the real Web Audio tracker and its menu and race lifecycle."""
import os
from playwright.sync_api import sync_playwright
from browser_server import game_server


def check(browser, url):
    page = browser.new_page(is_mobile=True, has_touch=True, viewport={'width':390, 'height':844})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(4500)
    # Count only the tracker samples, not taps or the paper noise for card plays.
    page.add_init_script('''
      window.cues = [];
      window.buzzes = [];
      Object.defineProperty(navigator, 'vibrate', {value: pattern => buzzes.push(pattern)});
      const oscillator = AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator = function () {
        const osc = oscillator.call(this);
        const pitch = osc.frequency;
        for (const method of ['setValueAtTime', 'exponentialRampToValueAtTime']) {
          const original = pitch[method].bind(pitch);
          pitch[method] = (hz, time) => {
            if (hz !== 490) cues.push([method, hz, time]); // Ignore button clicks.
            return original(hz, time);
          };
        }
        return osc;
      };
      window.notes = 0; window.buffers = new Set();
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (dest, ...args) {
        if (dest === this.context.destination && this instanceof GainNode) {
          window.masterBuses ??= [];
          masterBuses.push(this);
        }
        return connect.call(this, dest, ...args);
      };
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer?.sampleRate === 24000) {
          notes++; buffers.add(this.buffer);
        }
        return start.apply(this, args);
      };
    ''')
    page.goto(url)
    page.locator('h1').tap()  # WebKit activation
    page.wait_for_function('buffers.size === 6')

    def playing():
        before = page.evaluate('notes')
        page.wait_for_function(f'notes > {before}')
        assert page.evaluate('buffers.size') == 6

    def silent():
        before = page.evaluate('notes')
        page.wait_for_timeout(450)
        assert page.evaluate('notes') == before

    def tap(op):
        page.locator(f'[data-op="{op}"]').tap()

    page.evaluate("""() => {
      Object.defineProperty(document, 'hidden', {value:true, configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    }""")
    silent()
    page.evaluate("delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))")
    playing()
    tap('sound')
    silent()
    buzz = "async () => (await import('/static/ui.js')).buzz(9)"
    page.evaluate(buzz)
    assert page.evaluate('buzzes') == [9]
    tap('sound')
    playing()
    page.wait_for_timeout(250)
    page.evaluate('window.bus = masterBuses.findLast(b => Math.abs(b.gain.value - .042) < .001)')
    before = page.evaluate('notes')
    tap('browse')
    assert page.evaluate('notes') > before  # The last phrase was scheduled.
    page.wait_for_timeout(250)
    assert .004 < page.evaluate('bus.gain.value') < .038
    silent()
    page.wait_for_function('bus.gain.value < .0001')
    tap('home')
    playing()
    tap('quick')
    tap('deal')
    page.locator('.table').wait_for()
    silent()
    page.locator('.countdown').wait_for(state='detached')
    playing()
    cues = page.evaluate('cues')
    assert [hz for _, hz, _ in cues] == [659, 659, 659, 392, 1568, 392], cues
    assert cues[-2][0] == cues[-1][0] == 'exponentialRampToValueAtTime'
    assert .11 < cues[-2][2] - cues[-3][2] < .13
    assert .37 < cues[-1][2] - cues[-2][2] < .39
    tap('pause')
    silent()
    tap('resume')
    playing()
    assert page.evaluate('cues') == cues  # no new starting signal mid-race
    tap('sound')
    silent()
    tap('sound')
    playing()
    tap('leave')
    tap('leaveNow')
    playing()
    tap('profile')
    page.locator('[name=music]').uncheck()
    page.locator('[name=vibration]').uncheck()
    page.locator('#edit button.primary').tap()
    silent()
    page.reload()
    page.locator('h1').tap()
    page.evaluate(buzz)
    assert page.evaluate('buzzes') == []
    tap('sound')
    tap('sound')
    silent()
    tap('quick')
    tap('deal')
    page.locator('.table').wait_for()
    page.locator('.countdown').wait_for(state='detached')
    silent()
    assert page.evaluate('cues.length') > 0  # Countdown still plays.
    # Advance the scheduler on a controlled clock. A tempo change alters the
    # distance between rows without rewinding the tune or retuning the samples.
    page.evaluate('''async () => {
      const {Tracker} = await import('/static/music.js');
      const ctx = new OfflineAudioContext(1, 44100, 44100);
      const tracker = new Tracker(ctx);
      const played = [], rates = [];
      const create = ctx.createBufferSource.bind(ctx);
      ctx.createBufferSource = () => {
        const source = create();
        rates.push(source);
        return source;
      };
      const play = tracker.play.bind(tracker);
      tracker.play = (note, ...rest) => {
        played.push([tracker.pass, tracker.row, note.voice]);
        if (tracker.next < 1) play(note, ...rest);
      };
      tracker.start();
      clearInterval(tracker.timer);
      const initial = tracker.next;
      tracker.setTempo(250);
      tracker.schedule(initial);
      if (Math.abs(tracker.next - initial - .24) > 1e-6 || tracker.row !== 3) throw Error('tempo');
      tracker.schedule(tracker.next);
      const bass = rates.filter(s => s.buffer === tracker.samples.bass.buffer);
      if (bass.length !== 2 || bass[0].playbackRate.value !== bass[1].playbackRate.value) throw Error('pitch');
      tracker.setTempo(210);
      for (let i=5; i<256; ++i) tracker.schedule(tracker.next);
      if (tracker.row || tracker.pass) throw Error('loop');
      const counts = [0,1,2,3].map(i=>played.filter(([pass])=>pass===i).length);
      if (counts.join() !== '186,164,143,116') throw Error('arrangement '+counts);
      const audio = (await ctx.startRendering()).getChannelData(0);
      tracker.stop(false);
      tracker.start(10);
      clearInterval(tracker.timer);
      if (tracker.bpm !== 148 || tracker.row !== 1) throw Error('opening');
      tracker.start(6);
      for(let i=1;i<12;i++) tracker.schedule(tracker.next, .01);
      if (tracker.bpm !== 160 || tracker.row !== 12) throw Error('chase');
      played.length = 0;
      for(let i=12;i<14;i++) {
        tracker.start(3);
        tracker.schedule(tracker.next, .01);
      }
      if(played.filter(n => n[2] === 'lead').length !== 4) throw Error('sprint sting');
      tracker.start(1);
      for(let i=14;i<64;i++) tracker.schedule(tracker.next, .01);
      if (tracker.bpm !== 190 || tracker.row !== 0 || tracker.pass !== 1) throw Error('sprint');
      const peak = audio.reduce((p,s)=>Math.max(p,Math.abs(s)),0);
      if (!(peak > .002 && peak < .15)) throw Error('output level '+peak);
    }''')
    # A final sting should settle into the break loop without restarting on Ready.
    page.evaluate('''async () => {
      const {Tracker} = await import('/static/music.js');
      const {resultTrack, results} = await import('/static/results-song.js');
      const players = [1, 3, -4, -4].map((score,id) => ({id, score, roundPoints:score}));
      const room = {round:1, rounds:1, winner:0, result:{high:3}, players};
      const check = expected => {
        const actual = players.map(p => resultTrack(room, p.id)).join();
        if (actual !== expected) throw Error(actual);
      };
      check('victory,victory,last,last');
      room.rival = 0;
      check('victory,between,last,last');
      room.rounds = 3;
      check('between,between,between,between');
      room.round = 3;
      room.result.podium = [players[1], players[0], players[2], players[3]];
      check('between,victory,last,last');
      for (const scene of Object.keys(results)) {
        const ctx = new OfflineAudioContext(1, 44100, 44100);
        const t = new Tracker(ctx);
        t.start(scene);
        clearInterval(t.timer);
        const bus = t.output;
        const pattern = results[scene];
        if (t.result !== pattern) throw Error('wrong song');
        t.schedule(0, .025 + 30 * (pattern.rows.length + .5) / pattern.bpm);
        t.start(scene);
        if (t.output !== bus || t.result !== results.between || t.row !== 1) throw Error('restart');
        const audio = (await ctx.startRendering()).getChannelData(0);
        const peak = audio.reduce((p,s)=>Math.max(p,Math.abs(s)),0);
        if (!(peak > .002 && peak < .15)) throw Error(scene+' level '+peak);
        t.stop(false);
      }
    }''')
    assert not errors, errors
    print(browser.browser_type.name, 'menu, race and results music, mute, pause, opt-out, tempo and variations passed')
    browser.close()


with game_server() as url, sync_playwright() as pw:
    check(pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium')), url)
    check(pw.webkit.launch(), url)
