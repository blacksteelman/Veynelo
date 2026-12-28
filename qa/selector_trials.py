"""Compare invalidation costs on an isolated chat. Never change a release tree.

The fixed alternatives freeze specific relationships present in this ONE
scene. They are diagnostic controls, not styles suitable for production.
"""
import argparse,json,re,shutil,tempfile
from pathlib import Path
from against_build import validate
from panel_trials import sri
from chat_trace import run

def replace_conditions(selector,mode):
    def cond(match):
        original=match[0]
        relative=original[5:-1]
        if mode=='direct':
            # Trial only. A shipping rule must respect actual portal ownership.
            return ':has(' + ','.join(a if a.strip().startswith('>') else '>'+a for a in re.split(r',(?![^()]*\))',relative))+')'
        return (':not(.vn-test-no-match)' if '.channel-sheet' in relative else '.vn-test-no-match')
    return re.sub(r':has\((?:[^()]|\([^()]*\))*\)',cond,selector)

def rewrite(text,variant):
    if variant=='control':return text
    if variant=='strict':
        # Narrow all root :has selectors to listening at fixed depths only.
        return rewrite(text,'direct').replace('>#app .','>#app>.')
    if variant=='panels':
        return re.sub(r'body:has\(\.(?:field-pop:not\(\[hidden\]\)|connect-open)\)','body.vn-test-no-match',text)
    if variant=='field':
        return text.replace('body:has(.field-pop:not([hidden]))','body.vn-test-no-match')
    if variant=='dock':
        return text.replace('body:has(.channel-sheet[data-dock=workspace])','body:not(.vn-test-no-match)')
    if variant=='inline':
        return text.replace('body:has(.field-pop:not([hidden]))','body:has(>.vn-test-no-match)').replace(
                  'body:has(.channel-sheet[data-dock=workspace])','body:has(>.channel-sheet[data-dock=workspace])')
    if variant=='app':
        return text.replace('body:has(#app .','body:has(>#app>.')
    def patch(s):
        if ':has(' not in s:return s
        body='body:has(' in s
        page='html[data-release="7"]:not(:has(' in s
        if variant in ['fixed','direct'] and not (body or page):return s
        if variant=='body' and not body:return s
        if variant=='page' and not page:return s
        if variant=='shell' and not ('body:has(.channel-sheet' in s or 'body:has(#app' in s):return s
        if variant=='direct' and page:return s.replace(':has(.channel-sheet',':has(> body > .channel-sheet')
        return replace_conditions(s,variant)
    pieces=re.split('([{}])',text)
    for n in range(0,len(pieces)-1,2):
        if pieces[n+1]=='{':pieces[n]=patch(pieces[n])
    return ''.join(pieces)

def test_build(build,name,messages):
    with tempfile.TemporaryDirectory() as tmp:
        target=Path(tmp)/'public'
        shutil.copytree(build/'public',target)
        css=target/'next/render.css'
        index=target/'index.html'
        before=css.read_bytes()
        source=before.decode()
        after=rewrite(source,name)
        assert after!=source or name=='control'
        assert after.count('{')==source.count('{')
        html=index.read_text()
        assert html.count(sri(before))==1
        css.write_bytes(after.encode())
        index.write_text(html.replace(sri(before),sri(after.encode())))
        data=run(target,messages,False,True)
        return dict(case=name,cost=data,relations=after.count(':has('),restyled=data['distribution']['RecalcStyleDuration']['p50'])

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('build',type=Path)
    ap.add_argument('out',type=Path)
    ap.add_argument('--rounds',type=int,choices=range(1,5),default=1)
    ap.add_argument('--messages',type=int,choices=range(3,21),default=6)
    ap.add_argument('--only',nargs='+',default=['control','body','page','fixed','direct','shell'],
                    choices=['control','body','page','fixed','direct','shell','strict','panels','field','dock','app','inline'])
    o=ap.parse_args()
    if not __debug__ or o.out.exists():ap.error('Use checks and a new file')
    build=o.build.resolve()
    stamp=validate(build)
    if 'body:has(' not in (build/'public/next/render.css').read_text():
        ap.error('Use a build from the chat-send-ahead tag, before the global selector fix')
    report=dict(inventory=stamp['inventorySHA256'],runs=[])
    for n in range(o.rounds):
        for case in o.only if n%2==0 else reversed(o.only):
            print('BEGIN',case,flush=True)
            row=test_build(build,case,o.messages)
            print('END',case,'style',row['restyled'],'dom',row['cost']['distribution']['dom']['p50'],flush=True)
            report['runs'].append(row)
            o.out.write_text(json.dumps(report,indent=2)+'\n')
    assert validate(build)==stamp
if __name__=='__main__':main()
