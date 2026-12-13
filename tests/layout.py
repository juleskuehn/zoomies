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
      const board=new Board(document.querySelector('main'),()=>{},'a');
      const players=[0,1,4,5].map((avatar,i)=>({avatar,id:'abcd'[i],left:10,played:0,online:true,name:'LongNickname'}));
      const lanes=[31,11,6,31,13,20,25,21,33,36,29,8,31,2,19,31];
      board.update({players,lanes,delay:0},
        {stacks:[[36,25,14,3],[11],[32]],reserve:31,left:10,wood:24,discard:4});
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
          const cards=[...document.querySelectorAll('.face,.wood .back')];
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

        # Reproduce a crowded board with green ones at all four corners.
        def center(locator):
            box = locator.bounding_box()
            return box["x"] + box["width"] / 2, box["y"] + box["height"] / 2

        page.mouse.move(*center(page.locator(".reserve")))
        page.mouse.down()
        assert not page.locator(".lane.valid").count()
        for index in [0, 3, 12, 15, 1]:
            page.mouse.move(*center(page.locator(".lane").nth(index)))
            active = page.locator(".lane.valid").evaluate_all(
                "(els) => els.map(e => +e.dataset.dst)"
            )
            assert active == ([] if index == 1 else [index + 3]), (w, h, index, active)
        page.mouse.up()
        assert not page.locator(".lane.valid").count()
    browser.close()
    print(
        "All 16 shared cards and six hand positions fit and are tappable at seven viewport sizes"
    )
