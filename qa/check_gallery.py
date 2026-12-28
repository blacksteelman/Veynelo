"""Review an isolated local copy of the gallery and standalone HTML offline, including every PNG."""
import argparse
from pathlib import Path
import json
import hashlib
from local import browser

FIT=r"""()=>{
 const main=document.querySelector('main').getBoundingClientRect();
 const stage=document.querySelector('#stage').getBoundingClientRect();
 const controls=[...document.querySelectorAll('button:not([hidden]),input,select,a')].filter(e=>e.clientWidth>0&&!e.closest('#tree')&&!e.closest('figure'));
 return {width:innerWidth,height:innerHeight,
   excessX:document.documentElement.scrollWidth-innerWidth,
   excessY:document.documentElement.scrollHeight-innerHeight,
   stage:[Math.round(stage.width),Math.round(stage.height)],
   unreachable:controls.filter(el=>{
      const {x,y,width,height}=el.getBoundingClientRect();
      const target=document.elementFromPoint(x+width/2,y+height/2);
      return x<-.6||x+width>innerWidth+.6||!el.contains(target);
   }).map(el=>el.id||el.textContent.trim())};
}"""
def test(root,engine,name,shots):
    p=engine.new_page(viewport={'width':1460,'height':950},locale='ru-RU')
    faults=[]
    links=[]
    p.set_default_timeout(7000)
    p.on('pageerror',lambda e:faults.append(str(e)[:150]))
    p.on('console',lambda msg:faults.append(msg.text[:150]) if msg.type=='error' else None)
    # Requests are served in memory, without a TCP listener on the test host.
    origin='http://127.0.0.1:18442/'
    manifest=json.loads((root/'manifest.json').read_text())
    allowed={**manifest['images'],name:None}
    def serve(route):
        url=route.request.url
        path=url.removeprefix(origin)
        if not url.startswith(origin) or path not in allowed:
            links.append('other')
            return route.abort()
        links.append('asset')
        route.fulfill(status=200,path=root/path,content_type='text/html; charset=utf-8' if path==name else 'image/png')
    p.route('**/*',serve)
    p.goto(origin+name)
    p.wait_for_selector('#tree [aria-current="true"]')
    p.evaluate("()=>document.fonts.ready")
    items=p.evaluate("()=>JSON.parse(document.getElementById('items').textContent).scenes")
    assert items[0]['id']=='circle'
    p.evaluate("()=>document.querySelector('#now img').decode()")
    if shots:
        shots.mkdir(parents=True,exist_ok=True)
        p.screenshot(path=shots/(name+'.png'))
    p.keyboard.press('1')
    p.evaluate("()=>document.querySelector('#old img').decode()")
    assert p.get_attribute('#stage','data-mode')=='old'
    p.keyboard.press('3')
    p.locator('#compare').focus()
    p.keyboard.press('ArrowLeft')
    assert p.input_value('#compare')=='49'
    if shots:p.screenshot(path=shots/(name+'-reveal.png'))
    p.click('#zoom')
    assert p.is_visible('#full')
    p.keyboard.press('Escape')
    p.keyboard.press('4')
    assert p.get_attribute('#stage','data-mode')=='pair'
    if shots:p.screenshot(path=shots/(name+'-pair.png'))
    p.click('#now button')
    p.keyboard.press('Escape')
    p.keyboard.press('ArrowRight')
    assert p.input_value('#choice')==items[1]['id']
    p.fill('#find','профил')
    assert int(p.inner_text('#total'))>0
    p.press('#find','Escape')
    assert int(p.inner_text('#total'))==len(items)
    p.click('#help');p.keyboard.press('Escape')
    p.click('[data-mode=now]')
    total=p.evaluate("""async()=>{
      const data=JSON.parse(document.getElementById('items').textContent);
      const img=new Image();
      let count=0;
      for(const [key,m] of Object.entries(data.images)){
        img.src=m.src||key;
        await img.decode();
        if(img.naturalWidth!==m.w||img.naturalHeight!==m.h)throw Error(key);
        count++;
      }
      return count;
    }""")
    checks=[]
    for item in items:
        p.evaluate("id=>{const e=document.querySelector('#choice');e.value=id;e.dispatchEvent(new Event('change'))}",item['id'])
        assert p.is_disabled('[data-mode=old]')==(not item['was'])
        if item.get('alt'):
            p.click('#alternate')
            assert 'Круг' in p.inner_text('#heading')
            p.click('#alternate')
    for scenario in ['circle','stereo','glass-light','permission','message']:
        if not any(x['id']==scenario for x in items):continue
        p.evaluate("id=>{const e=document.querySelector('#choice');e.value=id;e.dispatchEvent(new Event('change'))}",scenario)
        for width,height in [(1920,1080),(1366,768),(1100,720),(950,700),(800,560),(750,390),(667,375),(420,820),(390,740),(320,568)]:
            p.set_viewport_size({'width':width,'height':height})
            fit=p.evaluate(FIT)
            if scenario=='circle':checks.append(fit)
            good=(fit['excessX']<2 and fit['excessY']<=max(2,575-height)
                  and min(fit['stage'])>115 and not fit['unreachable'])
            if shots and (not good or (scenario=='circle' and width in (390,667))):
                p.screenshot(path=shots/f'{name}-{scenario}-{width}.png')
            if not good:print('fit',scenario,fit,flush=True)
            if not good:faults.append(f'{scenario}@{width}x{height}')
    p.close()
    assert all(v in ('asset','data') for v in links),set(links)
    if name=='preview.html':assert links.count('asset')==1,links[:15]
    print(name,total,len(items),faults,flush=True)
    return dict(scenes=len(items),png=total,faults=faults,externalRequests=0,layout=checks)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('root',type=Path)
    parser.add_argument('result',type=Path)
    parser.add_argument('--shots',type=Path)
    o=parser.parse_args()
    files=json.loads((o.root/'manifest.json').read_text())
    for name,data in files['images'].items():
        assert hashlib.sha256((o.root/name).read_bytes()).hexdigest()==data['sha256']
    with browser(False) as app:
        results={name:test(o.root,app,name,o.shots) for name in ['index.html','preview.html']}
    o.result.write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
    assert not any(v['faults'] for v in results.values())
