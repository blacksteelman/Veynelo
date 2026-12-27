"""Both production composers. Two connected Chromium clients, original Rust and local TURN."""
import argparse,json
from pathlib import Path
from fixture import Fixture
from local import browser,open_lobby,create,join,wait_audio,until
from stage_clients import artist,artwork,save
from chat_clients import topic,enter,sent,textrow

FORM='#chatForm'
PEN='#chatComposer'
THREAD='.channel-composer'
FIELD='.channel-composer textarea'
ROWS='#voxChatList'
READ='.channel-sheet [data-search]'
FIND='.channel-search input'
CLOSE='.channel-sheet [data-close]'
CHAT_MENU='[data-vn-message-actions]'
METER="""sel=>{
 const pen=document.querySelector(sel);
 const rect=pen.getBoundingClientRect(),bad=[];
 const rows=Array.from(pen.querySelectorAll('.vn-pen-actions,.vn-format-bar')).filter(b=>b.offsetHeight);
 let visible=0;
 for(const row of rows){
   let right=rect.left;
   for(const el of row.querySelectorAll('button')){
     if(!el.offsetHeight)continue;
     const b=el.getBoundingClientRect(),id=el.ariaLabel;
     visible++;
     if(b.left<right-.5||b.right>rect.right+.5||b.top<rect.top-.5||b.bottom>rect.bottom+.5)bad.push('overflow '+id);
     if(b.width<23.5||b.height<23.5)bad.push('target '+id);
     right=b.right;
   }
 }
 if(rect.bottom>innerHeight+.5||rect.left<-.5||rect.right>innerWidth+.5)bad.push('clipped editor');
 return {editor:sel,w:innerWidth,h:innerHeight,width:Math.round(rect.width),actions:visible,bad};
}"""

def read(p,text):
    return p.locator(ROWS+' article').filter(has=p.locator('.chat-rich').filter(has_text=text)).first
def msg(p,text):
    p.fill(PEN,text);p.press(PEN,'Enter')
    until(p,"()=>!document.querySelector('#chatComposer').value")
def more(row,key,p):
    row.hover()
    row.locator(CHAT_MENU).click()
    action=p.locator('.vn-context [data-menu='+key+']')
    action.wait_for();action.click()
def probe(p,sel,w,h):
    p.set_viewport_size(dict(width=w,height=h));p.wait_for_timeout(330)
    output=p.evaluate(METER,sel)
    assert output['actions']>=13,output
    return output
def format_round_trip(p,sel,form):
    input=p.locator(sel)
    raw='Встречаемся в 21:30'
    input.fill(raw)
    input.press('Control+a');input.press('Control+b')
    assert input.input_value()=='**'+raw+'**'
    input.press('Control+z');assert input.input_value()==raw
    input.press('Control+y');assert input.input_value()=='**'+raw+'**'
    input.press('Alt+F10')
    assert p.locator(form+' [data-pen=bold]:focus').count()
    p.keyboard.press('ArrowRight')
    assert p.locator(form+' [data-pen=italic]:focus').count()
    p.keyboard.press('Escape')
    assert p.locator(sel+':focus').count()
    p.click(form+' [data-pen=format]')
    p.click(form+' [data-preview]')
    return raw
def run(f,b,where):
    art=artwork(b)
    prefs={'voxora-room-view':'field'}
    p=artist(b,art,0,1550,902,prefs=prefs)
    q=artist(b,art,1,1130,780,prefs=prefs)
    result={'source':'Two clients with distinct browser storage. No scripted chat rows in the app. Display text is test data.','layouts':[]}
    for page in (p,q):page.set_default_timeout(16000)
    open_lobby(p,f.origin)
    create(p,'Клуб настольных игр')
    join(q,p.url)
    for page in (p,q):
        wait_audio(page,27000)
        page.click('#chatToggle')
    msg(q,'Привет, Алина! Во сколько завтра играем?')
    msg(q,'Я могу после девяти.')
    row=read(p,'Я могу')
    row.wait_for()
    assert row.evaluate('e=>e.classList.contains("is-cont")')
    text=format_round_trip(p,PEN,FORM)
    p.locator('.vn-room-preview b').get_by_text(text,exact=True).first.wait_for()
    save(p,where,'composer-preview')
    p.press(PEN,'Enter')
    read(q,text).locator('.chat-rich b').wait_for()
    result.update(undo=True,redo=True,keyboard=True,formattedRoomDelivery=True)
    msg(q,'Тогда начнём с первой главы. Разгадка — ||библиотека @Алина||.')
    spoiler=read(p,'с первой главы')
    spoiler.wait_for()
    closed=spoiler.locator('.chat-spoiler')
    assert closed.inner_text()=='библиотека @Алина'
    assert not spoiler.locator('.chat-mention').count()
    assert closed.evaluate("e=>getComputedStyle(e).webkitTextFillColor")== 'rgba(0, 0, 0, 0)'
    result['maskedMention']=True
    more(spoiler,'quote',p)
    assert p.input_value(PEN).startswith('> Тогда') and 'библиотека' not in p.input_value(PEN)
    p.keyboard.insert_text('Уже посмотрела правила. Принесу карты.')
    p.press(PEN,'Enter')
    q.locator('#voxChatList blockquote').wait_for()
    result['spoilerNotQuoted']=True
    p.fill(PEN,'')
    p.click('#chatForm [data-pen=mention]')
    p.wait_for_selector('#chatForm [role=option]')
    p.press(PEN,'Enter')
    assert p.input_value(PEN)=='@Марк '
    p.keyboard.insert_text('у тебя остались фишки?')
    p.press(PEN,'Enter')
    q.wait_for_selector('#voxChatList .chat-mention')
    result['mentionKeys']=True
    msg(q,'Да, захвачу полный набор.')
    read(p,'полный набор').wait_for()
    more(read(p,'полный набор'),'smile',p)
    p.click('#voxChatList .chat-reaction-picker [data-emoji="🔥"]')
    q.locator('#voxChatList .chat-reaction[data-emoji="🔥"]').wait_for()
    save(p,where,'chat-room-reaction',70)
    result['roomReaction']=True
    closed.press('Space')
    assert closed.evaluate("e=>e.classList.contains('is-open')&&!e.hasAttribute('aria-label')")
    result['revealRoom']=True
    first=p.locator('#voxChatList .chat-mention').first
    colors=first.evaluate("e=>[getComputedStyle(e).color,getComputedStyle(e).backgroundColor]")
    assert colors[0]!=colors[1],colors
    result['mentionColors']=colors
    near='я'*997+' @'
    p.fill(PEN,near)
    p.wait_for_selector('#chatForm [role=option]')
    p.press(PEN,'Enter')
    assert p.input_value(PEN)==near and not p.is_visible('#chatForm [role=option]')
    result['boundedMention']=True
    p.fill(PEN,'а'*999);p.press(PEN,'Control+a');p.press(PEN,'Control+i')
    assert p.input_value(PEN)=='а'*999
    result['maxLengthPreserved']=True
    p.fill(PEN,'До завтра! 👋')
    if not p.is_visible('#vnRoomMarks'):p.click('#chatForm [data-pen=format]')
    for w,h in [(1440,900),(1280,720),(1024,660),(900,630),(390,725),(320,540)]:
        result['layouts'].append(probe(p,FORM,w,h))
    p.set_viewport_size({'width':1440,'height':900});p.wait_for_timeout(340)
    p.focus('#chatResizeHandle');p.keyboard.press('Home');p.wait_for_timeout(350)
    result['layouts'].append(p.evaluate(METER,FORM))
    p.keyboard.press('End');p.wait_for_timeout(350)
    result['layouts'].append(p.evaluate(METER,FORM))
    p.keyboard.press('Delete')
    topic(p)
    msg(q,'Взял ещё блокнот')
    until(p,"()=>[...document.querySelectorAll('#chatToggle [data-chat-badge]')].some(el=>!el.hidden&&el.textContent==='1')")
    p.click(CLOSE)
    p.wait_for_selector('#voxChatList .chat-unread-divider')
    assert not p.is_visible('#chatToggle [data-chat-badge]')
    assert p.input_value(PEN)=='До завтра! 👋'
    read(p,'ещё блокнот').wait_for()
    result['coveredMessageUnread']=True
    save(p,where,'chat-first-unread')
    topic(p);topic(q)
    text=format_round_trip(p,FIELD,THREAD)
    p.locator('.channel-preview b').first.wait_for()
    p.press(FIELD,'Enter')
    sent(p);textrow(q,text).wait_for()
    result['formattedChannelDelivery']=True
    enter(q,'Попрошу ведущего принести ширму.')
    sent(q)
    textrow(p,'Попрошу ведущего принести ширму.').wait_for()
    more(textrow(p,'Попрошу ведущего принести ширму.'),'quote',p)
    assert p.input_value(FIELD).startswith('> Попрошу')
    p.keyboard.insert_text('Я возьму запасную.')
    p.press(FIELD,'Enter')
    q.locator('.channel-list blockquote').wait_for()
    p.press(FIELD,'Control+f');p.wait_for_selector(FIND+':focus')
    assert not p.is_visible('#chatSearchBar')
    def fail_once(route):route.abort('connectionfailed')
    p.route('**/search?*',fail_once,times=1)
    p.fill(FIND,'ширму')
    p.wait_for_selector('[data-retry-search]')
    p.click('[data-retry-search]')
    p.wait_for_selector('.channel-results [data-hit]')
    assert p.locator('.channel-results [data-hit] mark').first.inner_text()=='ширму'
    save(p,where,'chat-search')
    p.press(FIND,'ArrowDown')
    assert p.locator('[data-hit]:focus').count()
    p.keyboard.press('Enter')
    p.wait_for_selector('.channel-message.is-found')
    assert not p.is_visible(FIND)
    p.press(FIELD,'Control+f')
    p.press(FIND,'Escape')
    assert p.is_visible(FIELD) and not p.is_visible(FIND)
    result['search']=['Ctrl+F in active panel','transport failure and explicit retry','ArrowDown + Enter locates row','Escape keeps channel']
    enter(q,'Ключ — ||https://example.org/ключ||.')
    sent(q)
    locked=p.locator('.channel-list .chat-spoiler').first
    locked.wait_for()
    assert not p.locator('.channel-list .chat-link,.channel-list .chat-preview').count()
    locked.click()
    assert locked.evaluate("e=>e.classList.contains('is-open')")
    result['revealChannelNoPreview']=True
    p.fill(FIELD,'- подготовить таймер\n- записать результат')
    p.click(THREAD+' [data-preview]')
    if not p.is_visible('#vnThreadMarks'):p.click(THREAD+' [data-pen=format]')
    for w,h in [(1920,1080),(1440,900),(1280,720),(1024,660),(390,710),(320,580)]:
        result['layouts'].append(probe(p,THREAD,w,h))
    p.set_viewport_size(dict(width=1440,height=900))
    p.wait_for_timeout(370)
    save(p,where,'composer-channel')
    for page in (p,q):page.click(CLOSE)
    assert p.input_value(PEN)=='До завтра! 👋'
    p.fill(PEN,'')
    p.press(PEN,'Control+f')
    p.fill('#chatSearchInput','фишки')
    p.wait_for_selector('#voxChatList .search-current')
    save(p,where,'chat-room-search')
    p.press('#chatSearchInput','Escape')
    result['errors']=p.faults+q.faults
    assert not result['errors'],result['errors']
    assert not [v for v in result['layouts'] if v['bad']],result['layouts']
    return result

if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('output',type=Path);args.add_argument('--shots',type=Path)
    opts=args.parse_args()
    with Fixture() as f,browser() as b:
        r=run(f,b,opts.shots)
        opts.output.write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n')
        print(len(r['layouts']),r['search'])
