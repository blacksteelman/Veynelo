"""Verify both edges, focus, cancellation and audio continuity on local Rust."""
from pathlib import Path
import json,argparse
from fixture import Fixture
from local import browser,open_lobby,create,join,until,wait_audio,client
from stage_clients import save,artist,artwork

GEOMETRY="""()=>Array.from(document.querySelectorAll('.vn-splitter')).filter(e=>e.offsetHeight>0).map(e=>{
  const panel=document.getElementById(e.getAttribute('aria-controls'));
  const w=panel.getBoundingClientRect(),b=e.getBoundingClientRect();
  return [e.id.replace('ResizeHandle',''),Number(e.getAttribute('aria-valuenow')),Math.round(w.width),Math.round(e.dataset.side==='left'?w.right-b.right:b.left-w.left)];
})"""
def widths(p):
    data=p.evaluate(GEOMETRY)
    assert all(abs(w-v)<2 and abs(d)<=2 for key,w,v,d in data),data
    return {k:v for k,w,v,d in data}
def grip(p,key):return p.locator('#'+key+'ResizeHandle')
def drag(p,key,dx,abort=False):
    locator=grip(p,key);box=locator.bounding_box()
    assert box and box['height']>100,box
    x=box['x']+box['width']/2;y=box['y']+box['height']*.52
    p.mouse.move(x,y)
    p.mouse.down()
    try:
        p.mouse.move(x+dx,y,steps=8);p.wait_for_timeout(95)
        if abort:p.keyboard.press('Escape')
    finally:p.mouse.up()
    p.wait_for_timeout(110)
    return widths(p)

def run(f,b,where):
    art=artwork(b)
    p=artist(b,art,prefs={'voxora-room-view':'field','voxora-nav-width':'214','voxora-workspace-v1':'{"chatWidth":365,"collapsed":false}'})
    q=artist(b,art,1,960,680,prefs={'voxora-room-view':'compact'})
    open_lobby(p,f.origin)
    p.wait_for_selector('#mixResizeHandle')
    base=widths(p)
    assert base['nav']==214,base
    assert drag(p,'nav',61,abort=True)==base
    left=drag(p,'nav',61)
    assert left['nav']==275,left
    grip(p,'mix').press('Shift+ArrowLeft')
    assert widths(p)['mix']==base['mix']+36
    grip(p,'nav').press('Enter')
    assert widths(p)['nav']==64
    p.locator('[data-vn-unfold-nav]').first.click()
    grip(p,'nav').press('Control+ArrowRight')
    auto=widths(p)
    assert auto['nav']==257,auto
    p.click('#lobbyPresenceToggle')
    presence=drag(p,'presence',-70)
    assert presence['presence']==358,presence
    p.click('#lobbyPresenceToggle')
    create(p)
    join(q,p.url)
    wait_audio(p,24000)
    whenCalling=widths(p)
    assert whenCalling==auto,(whenCalling,auto)
    count='async()=> (await __voxoraDebug.voiceStats()).find(v=>v.state==="connected"&&v.received>0)'
    start=p.evaluate(count)
    p.evaluate("""()=>{window.__origMic=document.querySelector('.field-self');}""")
    p.click('#chatToggle');p.wait_for_selector('#chatResizeHandle')
    assert widths(p)['chat']==365
    chat=drag(p,'chat',-130)
    assert chat['chat']==495,chat
    p.mouse.move(10,10)
    p.wait_for_timeout(400)
    assert p.evaluate('()=>window.__origMic===document.querySelector(".field-self")')
    p.click('#workspaceNavigation')
    assert 'nav' not in widths(p)
    p.keyboard.press('Control+Backslash')
    assert widths(p)['nav']==257
    p.set_viewport_size({'width':1080,'height':700})
    p.wait_for_timeout(420)
    small=widths(p)
    assert small['chat']==391,small
    p.set_viewport_size({'width':1920,'height':1080})
    p.wait_for_timeout(370)
    assert widths(p)['chat']==495
    grip(p,'chat').focus()
    save(p,where,'workspace-chat-width')
    end=p.evaluate(count)
    delta={k:end[k]-start[k] for k in ('received','sent')}
    assert min(delta.values())>0,delta
    p.reload()
    p.wait_for_selector('#leave',timeout=25000)
    wait_audio(p,32000)
    if not grip(p,'chat').is_visible():p.click('#chatToggle')
    p.wait_for_selector('#chatResizeHandle')
    assert widths(p)['chat']==495
    grip(p,'chat').dblclick()
    assert widths(p)['chat']==340
    p.click('#chatToggle')
    p.click('#roomPresenceToggle')
    p.wait_for_selector('#presenceResizeHandle')
    assert widths(p)['presence']==358
    grip(p,'presence').press('Delete')
    default=widths(p)
    assert default['presence']==340,default
    p.set_viewport_size({'width':390,'height':760})
    p.wait_for_timeout(370)
    assert widths(p)=={}
    errors=p.faults+q.faults
    assert not errors,errors
    return {'initial':base,'cancelledDragRestored':True,'left':left,'presence':presence,'keyboard':auto,'whileCalling':whenCalling,
         'chatWide':chat,'chatConstrained':small,'normalAfterReload':default,'portraitPreservedWhileDragging':True,'rtpDeltasDuringLayoutChanges':{'packetsReceived':delta['received'],'bytesSent':delta['sent']},'errors':errors}

if __name__=='__main__':
    a=argparse.ArgumentParser()
    a.add_argument('output',type=Path);a.add_argument('--shots',type=Path)
    opt=a.parse_args()
    with Fixture() as f,browser() as b:
        r=run(f,b,opt.shots)
        opt.output.write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n')
        print(r)
