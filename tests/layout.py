"""Render full-table fixtures without waiting for 16 natural openings."""

import os

from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium")
    )
    page = browser.new_page(has_touch=True, is_mobile=True)
    page.goto(os.getenv("TEST_URL", "http://127.0.0.1:8080"))
    page.evaluate("""async()=>{
      const {Board}=await import('/static/board.js');
      document.body.className='play';
      // Swap out the home profile for the compact back control used in a round.
      const profile=document.querySelector('header .profile');
      profile.className='mini';
      profile.textContent='←';
      const board=new Board(document.querySelector('main'),()=>{},'a');
      const players=[0,1,4,5].map((avatar,i)=>({avatar,id:'abcd'[i],left:10,played:0,roundPoints:-20,online:true,name:'LongNickname',cards:[11,24,35,3,12],wood:24}));
      const lanes=[31,11,6,31,13,20,25,21,33,36,29,8,31,2,3,31];
      const hand={stacks:[[36,25,14,3],[15],[35]],reserve:31,left:10,wood:24,discard:4,used:1};
      board.update({players,lanes,delay:0},hand);
      for (const b of document.querySelectorAll('.face b')) {
        const clipped = getComputedStyle(b).clipPath !== 'none';
        if(clipped !== (b.textContent === '6'))throw Error('rank clip: '+b.textContent);
      }
      if(document.querySelector('.discard.deep'))throw Error('single discard has stack depth');
      hand.used=3;
      board.update({players,lanes,delay:0},hand);
      if(!document.querySelector('.discard.deep'))throw Error('missing discard stack depth');
      window.preview = enabled => {
        for(let i=1;i<4;i++) {
          const src=[null,3,0,4][i];
          players[i].drag=enabled?{src,card:players[i].cards[src],dst:i+3,ms:340}:null;
        }
        board.update({players,lanes,delay:0},hand);
      };
      window.reach = (x=506, y=770) => {
        // By default, an off-center sample over the only legal red 3.
        players[1].drag={src:3,card:3,x,y};
        board.update({players,lanes,delay:0},hand);
      };
      window.land = () => {
        players.forEach(p=>p.drag=null);
        const next=lanes.slice();
        next[14]=4;
        board.update({players,lanes:next,delay:0},hand,{kind:'move',who:'b',src:3,dst:17,card:3,losers:[]});
      };
      window.streak = () => {
        preview(false);
        const next=lanes.slice(); next[14]=4;
        players[1].left=2;
        board.update({players,lanes:next,delay:0},hand,{kind:'move',who:'b',src:3,dst:17,card:3,losers:[],run:3});
        board.update({players,lanes:next,delay:0},hand,{kind:'move',who:'a',src:4,dst:17,card:3,losers:[],run:12});
        const seat=document.querySelector(".rival.low");
        if(!seat.querySelector(".momentum").getAnimations().length || seat.querySelector("strong").textContent!=="2")throw Error("rival momentum");
        const note=document.querySelector('.combo').getBoundingClientRect();
        const stacks=document.querySelector('.stacks').getBoundingClientRect();
        if(note.top < stacks.bottom || note.bottom > innerHeight || note.right > stacks.right+3 || note.left < stacks.left-3)throw Error('cheer outside Stacks caption');
        board.reset();
        players[1].left=10;
        board.update({players,lanes,delay:0},hand);
      };
      window.checkBadges = () => {
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
        const frame = left => board.update({players:players.map(p=>({...p,left})),lanes,delay:0},hand)
        const counts = [...document.querySelectorAll('.rival')].map(el=>()=>el.querySelector('strong'))
        frame(3)
        for(const count of counts) {
          if(getComputedStyle(count()).backgroundColor !== 'rgb(255, 225, 106)') throw Error('three left')
        }
        frame(2)
        for(const count of counts) {
          if(!!count().getAnimations().length === reduced) throw Error('bounce at two')
        }
        frame(1)
        for(const count of counts) {
          const badge = count()
          const r = badge.getBoundingClientRect()
          if(getComputedStyle(badge, '::after').content === 'none' || getComputedStyle(badge).backgroundColor !== 'rgb(255, 220, 66)') throw Error('missing finish flag')
          if((getComputedStyle(badge, '::before').animationName === 'none') !== reduced) throw Error('finish pulse')
          if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) throw Error('clipped count')
          for(const el of document.querySelectorAll('header button,.lane .face,.rival-cards')) {
            const b=el.getBoundingClientRect()
            if (r.left<b.right && r.right>b.left && r.top<b.bottom && r.bottom>b.top) throw Error('badge overlap '+innerWidth+' '+el.className)
          }
        }
        board.update({players,lanes,delay:0},hand)
      }
      window.checkHeat = () => {
        const seat = document.querySelector('.rival.left')
        const rim = seat.querySelector('.momentum')
        const frame = (event) => board.update({players,lanes,delay:0},hand,event)
        const play = () => frame({kind:'move',who:'b',src:3,dst:3,card:30,losers:[],run:1})
        const sample = (fade, t) => {
          fade.pause()
          fade.currentTime = t
          return Number(getComputedStyle(rim).opacity)
        }
        frame({kind:'move',who:'b',src:3,dst:1,card:3,losers:[],run:0})
        if(rim.getAnimations().length) throw Error('private move generated heat')
        play()
        const one = sample(rim.getAnimations()[0], 0)
        play(); play() // All run=1: momentum does not require a streak.
        const fade = rim.getAnimations()[0]
        const three = sample(fade, 0)
        if(!(one > 0 && one < .3 && three > .8)) throw Error('unreadable momentum range')
        players[1].wood -= 3
        frame({kind:'draw',who:'b'})
        if(rim.getAnimations()[0] !== fade) throw Error('drawing refreshed momentum')
        let current = three
        for(let t = 500; t <= 10000; t += 500) {
          const f = sample(fade,t)
          if(f >= current) throw Error('momentum did not decay')
          current = f
        }
        if(current !== 0) throw Error('glow left at ten seconds')
        players[1].left=1
        frame()
        board.reset()
        if(board.heat.size) throw Error('glow survived reset')
        board.destroy()
        const quiet=new Board(document.querySelector('main'),()=>{},'a',{effects:false})
        quiet.update({players,lanes,delay:0},hand,{kind:'move',who:'b',src:3,dst:3,card:30,losers:[],run:4})
        if(quiet.heat.size || document.querySelector('.gauges')) throw Error('race effects disabled')
        if(!document.querySelector('.rival.last-card')) throw Error('lost basic last-card cue')
      }
      window.finishPile = () => {
        const next=lanes.slice();
        next[2]=10;
        board.update({players,lanes:next,delay:0},hand,{kind:'move',who:'a',card:9,dst:5,losers:[]});
        return document.querySelectorAll('.spark.ten .bone').length;
      };
      await document.fonts.ready
    }""")
    for w, h in [
        (320, 568),
        (375, 667),
        (390, 844),
        (412, 915),
        (740, 370),
        (1024, 720),
        (1440, 900),
    ]:
        page.set_viewport_size({"width": w, "height": h})
        page.wait_for_timeout(70)
        page.evaluate("""()=>{
          const bounds = s => document.querySelector(s).getBoundingClientRect();
          const label = bounds('#stack-label');
          const grid = bounds('.lanes'), cell = bounds('.lane'), card = bounds('.lane .face');
          if (Math.abs(4*cell.width-grid.width)>.1 || Math.abs(4*cell.height-grid.height)>.1)
            throw Error('shared target no longer covers full cell');
          const pad = (min,max) => Math.max(min,Math.min(innerHeight*.01,max));
          const roomy = Math.min(.21*grid.width, .157*grid.height, 98);
          const snug = Math.min(.25*grid.width-pad(7,11), .18*grid.height-pad(6,9), 118);
          if (Math.abs(card.width-(roomy+snug)/2)>.1) throw Error('wrong shared card size');
          if (Math.abs(label.left - bounds('[data-src="0"]').left) > 1 ||
              Math.abs(label.right - bounds('[data-src="2"]').right) > 1 ||
              label.right >= bounds('.discard').left || label.bottom > innerHeight) throw Error('Stacks bracket');
          if (document.querySelector('#total,.divider')) throw Error('unexpected score row');
          if (innerHeight > 540 && bounds('.lane:last-child .face').bottom > bounds('.peek').top) throw Error('covered stack');
          const cards=[...document.querySelectorAll('.lanes .face,.hand .face,.wood .back')];
          if(cards.length!==22)throw Error('not all visible');
          const rects=cards.map(c=>c.getBoundingClientRect());
          for (const [i,r] of rects.entries()){
            if(r.left<0 || r.top<0 || r.right>innerWidth || r.bottom>innerHeight || r.width<40)throw Error('offscreen '+i);
            const el=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
            if(el.closest('button')!==cards[i].closest('button')) throw Error('unreachable '+i);
            for(const p of rects.slice(0,i)){
              if(Math.min(p.right,r.right)-Math.max(p.left,r.left)>1 && Math.min(p.bottom,r.bottom)-Math.max(p.top,r.top)>1)throw Error('overlap '+i);
            }
          }
        }""")

        page.evaluate("""()=>{
          const bounds = el=>el.getBoundingClientRect();
          const grid=bounds(document.querySelector('.lanes'));
          const controls=[...document.querySelectorAll('header button')].map(bounds);
          const rivals=[...document.querySelectorAll('.rival')];
          if(rivals.length!==3)throw Error('missing seat');
          for(const seat of rivals){
            const cards=[...seat.querySelectorAll('.face,.back')].map(bounds);
            if(cards.length!==6)throw Error('missing opponent card');
            const [first,last]=[cards[0],cards[5]];
            if(seat.classList.contains('left') && !(first.top<last.top && first.right<=grid.left))throw Error('left rotation');
            if(seat.classList.contains('right') && !(first.top>last.top && first.left>=grid.right))throw Error('right rotation');
            if(seat.classList.contains('top') && !(first.left>last.left && first.bottom<=grid.top))throw Error('top rotation');
            for(const r of [...cards,bounds(seat.querySelector('.rival-tag'))]){
              if(r.left<0 || r.top<0 || r.right>innerWidth || r.bottom>innerHeight)throw Error('clipped seat');
              for(const b of controls){
                if(r.left<b.right && b.left<r.right && r.top<b.bottom && b.top<r.bottom)throw Error('control over '+seat.className+' at '+innerWidth);
              }
            }
          }
          for (const badge of document.querySelectorAll('.hand .count-badge')){
            const r=bounds(badge),slot=bounds(badge.parentElement);
            if(Math.abs(slot.right-r.right)>6 || Math.abs(slot.bottom-r.bottom)>9 || r.right>innerWidth)throw Error('misplaced count');
          }
        }""")

        # Reproduce a crowded board with green ones at all four corners.
        def center(locator):
            box = locator.bounding_box()
            return box["x"] + box["width"] / 2, box["y"] + box["height"] / 2

        # The red 5 from Fetch fits two stacks. Only light the hovered one.
        page.mouse.move(*center(page.locator('.discard')))
        page.mouse.down()
        assert not page.locator('.slot.valid').count()
        for index in [2, 1, 0]:
            page.mouse.move(*center(page.locator(f'[data-src="{index}"]')))
            active = page.locator('.slot.valid').evaluate_all('(els) => els.map(e => +e.dataset.dst)')
            assert active == ([index] if index else [])
        page.mouse.up()
        page.mouse.move(*center(page.locator(".reserve")))
        page.mouse.down()
        assert not page.locator(".lane.valid").count()
        for index in [0, 3, 12, 15, 1]:
            page.mouse.move(*center(page.locator(".lane").nth(index)))
            active = page.locator(".lane.valid").evaluate_all(
                "(els) => els.map(e => +e.dataset.dst)"
            )
            assert active == ([] if index == 1 else [index + 3]), (w, h, index, active)
        # The edge of the next (wrong) cell still counts, but not its center.
        corner = page.locator(".lane").first.bounding_box()
        for x, y in [(1.25, 0.5), (0.5, 1.3)]:
            page.mouse.move(corner["x"] + x * corner["width"], corner["y"] + y * corner["height"])
            assert page.locator(".lane.valid").get_attribute("data-dst") == "3"
        page.mouse.move(*center(page.locator(".lane").nth(1)))
        page.mouse.up()
        assert not page.locator(".lane.valid").count()
        page.evaluate("""()=>{
          preview(true);
          const cards=[...document.querySelectorAll('.remote-card')];
          if(cards.length!==3)throw Error('expected 3 remote cards');
          function same(a,b,msg){
            if(['left','top','width','height'].some(k=>Math.abs(a[k]-b[k])>.6)){
              throw Error(`${msg}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
            }
          }
          function sample(face,t){
            const animation=face.flight ??= face.getAnimations()[0];
            animation.pause();
            animation.currentTime=t;
            return face.getBoundingClientRect();
          }
          for(const [i,card] of cards.entries()){
            if(getComputedStyle(card).pointerEvents!=='none')throw Error('blocking remote card');
            const seat=['left','top','right'][i], src=[3,0,4][i];
            const slot=document.querySelector(`.rival.${seat} [data-rival-src="${src}"] .face`);
            const face=card.querySelector('.face');
            if(face.outerHTML!==slot.outerHTML)throw Error('wrong card');
            same(sample(face,0),slot.getBoundingClientRect(),'wrong start '+seat);
            const pile=document.querySelector(`[data-dst="${i+4}"] .face`);
            same(sample(face,340),pile.getBoundingClientRect(),'wrong target '+seat);
          }
          // The accepted cell can change while a preview is still rotating.
          const inFlight=sample(cards[0].firstElementChild,92);
          land();
          const landed=document.querySelector('[data-dst="17"] .face');
          const target=landed.parentElement.getBoundingClientRect();
          same(sample(landed,0),inFlight,'jump on accept');
          same(sample(landed,115),target,'wrong corrected pile');
          preview(false);
          land(); // Tap-to-play, no prior drag.
          const tap=document.querySelector('[data-dst="17"] .face');
          const source=document.querySelector('.rival.left [data-rival-src="3"]');
          const under=tap.parentElement.querySelector('.under');
          if(!under || under.textContent!=='3')throw Error('old pile vanished before contact');
          same(sample(tap,0),source.getBoundingClientRect(),'wrong tap start');
          same(sample(tap,210),target,'wrong tap target');
          preview(false);
          if(document.querySelector('.remote-card'))throw Error('stale preview');

          // A 4 crossing the table isn't a play on the only matching 3.
          reach(125,125);
          if(document.querySelector('.remote-card'))throw Error('guessed a distant pile');
          reach();
          if(!document.querySelector('.remote-card'))throw Error('missing aimed card');
          reach(125,125);
          if(document.querySelector('.remote-card'))throw Error('preview survived leaving the pile');

          // Confirmation must not restart the travel, or flash a settled face.
          for(const t of [65,150]) {
            reach();
            const ghost=document.querySelector('.remote-card');
            if(getComputedStyle(ghost).opacity!=='1')throw Error('translucent preview');
            const face=ghost.firstElementChild;
            const pose=sample(face,t);
            land();
            const top=document.querySelector('[data-dst="17"] .face');
            same(top.getBoundingClientRect(),pose,'jump on handoff');
            if(getComputedStyle(top).opacity!=='1')throw Error('landing flash');
            if(t<150){
              if(top.getAnimations()[0]!==face.flight)throw Error('flight restarted');
              same(sample(top,150),target,'wrong drag target');
            } else {
              same(pose,target,'off-center preview');
              if(top.getAnimations().length)throw Error('second landing');
              if(!top.parentElement.getAnimations().length)throw Error('missing halo');
            }
          }
        }""")
        page.evaluate("streak()")
        page.evaluate("checkBadges()")
    assert page.evaluate("finishPile()") == 4
    page.wait_for_function("!document.querySelector('.spark.ten')")
    page.emulate_media(reduced_motion="reduce")
    assert page.evaluate("finishPile()") == 0
    page.evaluate("preview(true)")
    assert page.locator(".remote-card").count() == 0
    page.evaluate("checkBadges()")
    page.evaluate("checkHeat()")
    browser.close()
    print(
        "All 16 shared cards and six hand positions fit and are tappable at seven viewport sizes"
    )
