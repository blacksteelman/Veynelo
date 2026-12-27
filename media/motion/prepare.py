"""Offline vector sampling only. Run after npm ci --ignore-scripts in media/motion.
Never parse data from messages, downloads or user files in the Lottie runtime.
"""
import json,re,shutil,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
HERE=Path(__file__).resolve().parent
DATA=json.loads(subprocess.check_output(['node','author.mjs'],cwd=HERE))
LITE=HERE/'node_modules/lottie-web/build/player/lottie_light.min.js'
OUT=HERE.parents[1]/'public/next/transport-frames.js'
with sync_playwright() as api:
    app=api.chromium.launch(executable_path=shutil.which('chromium'))
    page=app.new_page()
    page.route('**/*',lambda r:r.abort())
    page.set_content('<main></main>')
    page.add_script_tag(path=LITE)
    frames=page.evaluate("""data=>{
      const host=document.querySelector('main');
      const art=lottie.loadAnimation({container:host,animationData:data,renderer:'svg',loop:false,autoplay:false});
      const result=[];
      for(let i=0;i<data.op;i++){
        art.goToAndStop(i,true);
        const paths=[...host.querySelectorAll('svg g path')].map(e=>e.getAttribute('d'));
        result.push(paths);
      }
      art.destroy();
      return result;
    }""",DATA['glyph'])
    app.close()
def line(path):
    # Straight tangents are emitted by the SVG renderer as degenerate cubics.
    # Keep its evaluated endpoints and quantise to 0.01 of a 24-unit viewBox.
    vertices=[]
    for cmd,coords in re.findall(r'([MC])([^MCZz]+)',path):
        numbers=[round(float(n),2) for n in re.findall(r'-?[\d.]+(?:e-?\d+)?',coords)]
        point=numbers[-2:]
        if not vertices or point!=vertices[0]:vertices.append(point)
    assert len(vertices)==4,(path,vertices)
    return 'M'+'L'.join(' '.join(f'{v:g}' for v in pt) for pt in vertices)+'Z'
assert all(len(row)==2 for row in frames),frames[0]
contours=[''.join(map(line,paths)) for paths in frames]
assert len(set(contours))>14 and len(contours)==len(DATA['snap'])
compact=lambda x:json.dumps(x,separators=(',',':'))
OUT.write_text('// Generated offline with Anime.js and Lottie Web. See media/motion.\n'+
  'export const contours='+compact(contours)+';\nexport const snap='+compact(DATA['snap'])+';\n')
print(contours[0],contours[-1],OUT.stat().st_size)
