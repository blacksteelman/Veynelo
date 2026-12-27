"""Aggregate, non-identifying checks for the visual comparison run."""
from hashlib import sha256
from pathlib import Path

PUBLIC_SHA = '7964a5d54d5a2a06ca9fc5cfafb13f5e45ab56c92fe0c457ee7e9192957e4a5c'
SERVER_SHA = '7d11225107a8b74d47e85cdaea2a5482abd52b495b1857e9a352b5e3564e6f90'


def tree_digest(root: Path):
    """Deterministic hash of the actual bytes served. No mtime or checkout paths."""
    digest = sha256()
    files = sorted(p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file())
    for relative in files:
        path = root / relative
        if not path.resolve().is_relative_to(root):
            raise ValueError("Asset outside public")
        digest.update(f"{sha256(path.read_bytes()).hexdigest()}  {relative}\n".encode())
    return {'files': len(files), 'sha256': digest.hexdigest()}


# Inspect the native peer connections tracked by video_clients.instrument.
# Never serialize ICE credentials, SDP, transport addresses or resource IDs.
RTP = """async url => {
  const calls=[];
  for (const pc of window.__qaPeers) {
    if (pc.connectionState!=='connected') continue;
    const cfg=pc.getConfiguration();
    const urls=cfg.iceServers.flatMap(s=>s.urls);
    const report=await pc.getStats(), stats=[...report.values()];
    const pair=report.get(stats.find(t=>t.type==='transport')?.selectedCandidatePairId);
    const local=report.get(pair?.localCandidateId), remote=report.get(pair?.remoteCandidateId);
    const video=stats.find(t=>t.type==='inbound-rtp' && t.kind==='video' && t.framesDecoded>0);
    const codec=report.get(video?.codecId)?.mimeType || '';
    const total=(dir,kind,field)=>stats.filter(t=>t.type===dir+'-rtp' && t.kind===kind)
        .reduce((a,t)=>a+(t[field]||0),0);
    calls.push({
      localRelayOnly:cfg.iceTransportPolicy==='relay' && urls.length>0 && urls.every(v=>v===url),
      tcp:local?.relayProtocol==='tcp',
      relayPair:local?.candidateType==='relay' && remote?.candidateType==='relay',
      sent:total('outbound','audio','packetsSent'),
      received:total('inbound','audio','packetsReceived'),
      encoded:total('outbound','video','framesEncoded'),
      decoded:total('inbound','video','framesDecoded'),
      videoCodec:/^video[/](VP8|VP9|H264|H265|AV1)$/i.test(codec) ? codec : ''
    });
  }
  return calls;
}"""


def media_snapshot(pages, fixture):
    url = f'turn:127.0.0.1:{fixture.port_turn}?transport=tcp'
    return [page.evaluate(RTP, url) for page in pages]


def checked_media(pages, fixture, *, sharing=False):
    """Require actual two-way *changes* for every pair and both inbound video feeds."""
    first = media_snapshot(pages, fixture)
    pages[0].wait_for_timeout(1700)
    last = media_snapshot(pages, fixture)
    result = {'start':first,'end':last}
    verify_media(result,sharing=sharing)
    return result


def verify_media(result, *, sharing=False):
    first, last = result['start'], result['end']
    assert len(first)==len(last)==3, 'Expected three media clients'
    for before, after in zip(first, last):
        assert len(before) == len(after) == len(first)-1, 'Peer mesh not ready'
        for start, end in zip(before, after):
            assert all(start[k] and end[k] for k in ('localRelayOnly','tcp','relayPair')), 'Unexpected ICE path'
            assert all(end[k] > start[k] for k in ('sent','received')), 'Stopped audio RTP'
    if sharing:
        # Presenter is the second page. Incoming frames on the other two pages
        # must be counted by their own RTCRtpReceiver, independently of the DOM.
        for i, (before, after) in enumerate(zip(first, last)):
            field = 'encoded' if i == 1 else 'decoded'
            changed = sum(end[field] > start[field] for start, end in zip(before, after))
            assert changed == (len(first)-1 if i == 1 else 1), 'Stopped video RTP'


# Theme measurements refer only to CSS design tokens, not image backgrounds,
# translucent complex scenes or an assertion of WCAG conformance.
PALETTE = """() => {
  const root=document.documentElement, css=getComputedStyle(root);
  const tokens=Object.fromEntries(['bg','ink','panel','soft','muted','accent','on-accent']
    .map(k=>[k,css.getPropertyValue('--design-'+k).trim().toLowerCase()]));
  const store=JSON.parse(localStorage.getItem('voxora-design-v1')||'{}');
  return {
    surface:root.dataset.design, mode:root.dataset.colorScheme, density:root.dataset.density,
    persisted:store.surface===root.dataset.design && store.mode===root.dataset.colorScheme &&
              store.density===root.dataset.density,
    tokens
  };
}"""


def palette(page):
    saved = page.evaluate(PALETTE)
    tokens = saved['tokens']

    def rgb(key, under=None):
        value = tokens[key].lstrip('#')
        if len(value) in (3, 4):
            value = ''.join(c*2 for c in value)
        if len(value) not in (6, 8):
            raise ValueError(f'Expected a hex color for {key}')
        channels = [int(value[i:i+2], 16)/255 for i in range(0, 6, 2)]
        if len(value) == 8:
            opacity = int(value[6:], 16)/255
            if under is None:
                raise ValueError('Unknown backdrop')
            return [opacity*c+(1-opacity)*b for c,b in zip(channels,under)]
        return channels

    def lum(channels):
        linear = [c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4 for c in channels]
        return sum(c*k for c,k in zip(linear, (.2126,.7152,.0722)))

    def ratio(fg,bg):
        base = rgb(bg,rgb('bg'))
        a,b = sorted([lum(rgb(fg,base)), lum(base)])
        return round((b+.05)/(a+.05), 2)

    saved['contrast'] = {k:ratio(k,'panel') for k in ('ink','muted','soft')}
    saved['contrast']['onAccent'] = ratio('on-accent','accent')
    return saved


# Only count controls with a hit target in the visible viewport. Exclude the
# background behind a dialog. No element text, title, IDs or user attributes
# leak into the report. This is a triage aid, not a pass/fail accessibility test.
LAYOUT = """() => {
  const dialogs=[...document.querySelectorAll('[role=dialog],dialog')].filter(el=>
    el.getClientRects().length && !el.closest('[inert],[hidden],[aria-hidden=true]'));
  const scope=dialogs.at(-1) || document;
  const targets=[...scope.querySelectorAll('button:enabled,[role=button],a[href]')];
  const visible=[];
  let small=0, clipped=0;
  for (const el of targets) {
    if(el.closest('[inert],[hidden],[aria-hidden=true]') ||
       !el.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue;
    const r=el.getBoundingClientRect();
    if(r.width<1 || r.height<1)continue;
    const hit=document.elementFromPoint(r.left+r.width/2, r.top+r.height/2);
    if (!hit || !el.contains(hit))continue;
    visible.push({r,el});
    if(Math.min(r.width,r.height)<23.99)small++;
    if(r.left< -1||r.top< -1||r.right>innerWidth+1||r.bottom>innerHeight+1)clipped++;
  }
  let overlapPairs=0;
  for(const [i,{r,el}] of visible.entries()) {
    for(const {r:s,el:other} of visible.slice(0,i)) {
      if(el.contains(other)||other.contains(el))continue;
      if(Math.min(r.right,s.right)-Math.max(r.left,s.left)>1 &&
         Math.min(r.bottom,s.bottom)-Math.max(r.top,s.top)>1)overlapPairs++;
    }
  }
  const fit={};
  const onScreen=el=>{
    if(!el.checkVisibility({opacityProperty:true,visibilityProperty:true}))return false;
    const r=el.getBoundingClientRect();
    const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    return !!hit && (el.contains(hit)||el.closest('button')?.contains(hit)===true);
  };
  const measureText=el=>{
    const range=document.createRange();
    range.selectNodeContents(el);
    return {
      clientWidth:el.clientWidth,
      scrollWidth:el.scrollWidth,
      rangeWidth:Math.round(range.getBoundingClientRect().width*10)/10,
      visible:onScreen(el)
    };
  };
  const heading=scope.querySelector('.room-heading-line h2');
  if(heading?.clientWidth && onScreen(heading))fit.heading=measureText(heading);
  const scrollParent=el=>{
    for(let parent=el.parentElement;parent;parent=parent.parentElement){
      if(!['scroll','auto'].includes(getComputedStyle(parent).overflowY))continue;
      const distance=parent.scrollHeight-parent.clientHeight;
      if(distance>1)return {max:distance,top:Math.round(parent.scrollTop)};
    }
    return null;
  };
  const list=scope.querySelector('#voxChatList');
  if(list?.clientHeight) {
    const rows=list.querySelectorAll('[data-chat-message]');
    const newest=rows[rows.length-1]?.querySelector('.chat-rich');
    if(newest) {
      const r=newest.getBoundingClientRect(), c=list.getBoundingClientRect();
      fit.roomChat={messages:rows.length,lastVisible:r.top>=c.top-1 && r.bottom<=c.bottom+1,
                    top:Math.round(list.scrollTop),
                    bottomGap:Math.max(0,Math.round(list.scrollHeight-list.scrollTop-list.clientHeight))};
    }
  }
  const sliders=[...scope.querySelectorAll('.people-grid input[data-volume]')].filter(el=>el.clientWidth);
  if(sliders.length && !document.fullscreenElement && !document.querySelector('#screenStage.screen-expanded')) {
    const controls=sliders.map(onScreen);
    fit.volume={count:controls.length,reachableAtCenter:controls.filter(Boolean).length,
      controls,scroll:scrollParent(sliders[0])};
  }
  for (const [key,selector] of Object.entries({
    roomTitles:'.directory-entry-info>b',
    friendStatus:'[data-friend] small',
    ownStatus:'[data-profile-edit] small',
  })) {
    const labels=[...scope.querySelectorAll(selector)].filter(x=>x.clientWidth);
    if(!labels.length)continue;
    const visible=labels.filter(onScreen);
    fit[key]={labels:labels.length,visible:visible.length,
      truncated:visible.filter(x=>x.scrollWidth>x.clientWidth+1).length,
      maxOverflow:Math.max(0,...visible.map(x=>x.scrollWidth-x.clientWidth))};
    if(key==='roomTitles'){
      // The fixed lobby fixtures are ordered by scenario, independently of server sorting.
      // No room name, user name, or server-generated ID is copied to the results.
      const keys=['live','games','films','review'];
      fit[key].rows=labels.map(el=>({
        position:keys.indexOf(el.closest('[data-directory-room]')?.dataset.directoryRoom),
        speaking:!!el.closest('.directory-entry')?.querySelector('.is-talking'),
        ...measureText(el)
      })).sort((a,b)=>a.position-b.position);
      fit[key].scroll=scrollParent(labels[0]);
    }
  }
  const input=scope.querySelector('[data-lobby-directory-search]');
  if(input?.clientWidth && !input.value) {
    const g=document.createElement('canvas').getContext('2d');
    const c=getComputedStyle(input), p=getComputedStyle(input,'::placeholder');
    // Computed .font may be the empty shorthand. Explicit longhands keep loaded
    // fonts and avoid silently measuring the 10px canvas default.
    g.font=[p.fontStyle,p.fontWeight,p.fontSize,p.fontFamily].join(' ');
    if(!g.font.includes(p.fontSize))throw new Error('Unable to measure the search font');
    if(p.letterSpacing!=='normal')g.letterSpacing=p.letterSpacing;
    if(p.wordSpacing!=='normal')g.wordSpacing=p.wordSpacing;
    const available=input.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight);
    fit.placeholder={fontPx:parseFloat(p.fontSize),width:Math.round(g.measureText(input.placeholder).width),
                     available:Math.round(available),visible:onScreen(input)};
  }
  const root=document.documentElement;
  return {width:innerWidth,height:innerHeight,scale:devicePixelRatio,
    surface:root.dataset.design,mode:root.dataset.colorScheme,
    overflowX:Math.max(0,root.scrollWidth-root.clientWidth),
    targets:visible.length,under24px:small,partOutside:clipped,overlapPairs,fit};
}"""
