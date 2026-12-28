import {SCHEMES,DESIGN_PRESETS} from '../public/design.js';
import {MARK_BARS,wordmarkSvg} from '../public/brand.js';
import {readFile,writeFile} from 'node:fs/promises';

// The small startup script must still work if a module in the main graph fails.
export async function writeShell() {
  const themes={};
  for(const [id,values] of Object.entries(SCHEMES)){
    themes[id]=['dark','light'].map(mode=>{
      const preset=Object.values(DESIGN_PRESETS).find(p=>p.surface===id);
      const accent=id==='terminal'?(mode==='light'?'#0d6b2c':'#39ff7a'):preset.accent;
      return [values[mode][0],values[mode][4],accent];
    });
  }
  const early=await readFile('public/next/boot.js','utf8');
  const palette=/\/\* palette \*\/.*?\/\* end-palette \*\//;
  if(!palette.test(early))throw Error('Startup palette block missing');
  await writeFile('public/next/boot.js',early.replace(palette,`/* palette */${JSON.stringify(themes)}/* end-palette */`));
  const original=['base','ui','glass','motion','themes','features','system','sound-draft','workspace-ui','support-report','veynelo-ds'];
  const scenes=['system','home','studio','dials','room','splitters','dock','shell','presence','field','people','chat','reading','composer','video','air','stereo','heritage','movement','surfaces','quick','preferences','identity','notices','contacts','personal','welcome','desktop','expression','watch','panels','directory'];
  const styles=[...original.map(name=>'/'+name+'.css?v=17.0.41'),...scenes.map(name=>'/next/'+name+'.css')];
  const links=styles.map(file=>`<link rel="stylesheet" data-vn-required href="${file}">`).join('\n  ');
  const ticks=Array.from({length:96},(_,i)=>{
    const theta=2*Math.PI*i/96,xy=r=>(64+Math.cos(theta)*r).toFixed(1)+' '+(64+Math.sin(theta)*r).toFixed(1);
    return 'M'+xy(i%8?55:51)+'L'+xy(58);
  }).join('');
  const bars=MARK_BARS.map(([x,h,c])=>`<path stroke="${c}" d="M${x} 38v${h}"/>`).join('');
  const emblem=`<svg viewBox="0 0 128 128" class="vn-start-dial" aria-hidden="true" fill="none">
    <circle cx="64" cy="64" r="47" stroke="currentColor" opacity=".24"/><path d="${ticks}" stroke="currentColor" opacity=".52"/>
    <circle class="vn-start-track" cx="64" cy="64" r="47" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="48 248"/>
    <g transform="translate(12.8 12.8) scale(.8)" stroke-linecap="round" stroke-width="9">${bars}</g>
  </svg>${wordmarkSvg()}`;
  const before=await readFile('public/index.html','utf8');
  const next=before.replace(/<!-- styles -->[\s\S]*?<!-- end-styles -->/,`<!-- styles -->\n  ${links}\n  <!-- end-styles -->`)
    .replace(/<!-- badge -->[\s\S]*?<!-- end-badge -->/,`<!-- badge -->\n    ${emblem}\n    <!-- end-badge -->`);
  await writeFile('public/index.html',next);
}
