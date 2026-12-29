// Display the actual notices that ship with the UI. No remote requests.
// Sound attribution from blacksteelman/Veynelo@283ed5e (SOUND_LICENSES.md)
// is valid for these eight recordings only. Keep the originals unchanged.
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';

export const records=[
  ['Звук','RNNoise','BSD-3-Clause','noise/LICENSE-RNNOISE'],
  ['Звук','RNNoise WebAssembly','Apache-2.0','noise/LICENSE-RNNOISE-WASM'],
  ['Звук','Web Noise Suppressor','MIT','noise/LICENSE'],
  ['Звук','Записи животных','CC0 1.0 · Public Domain','SOUND_LICENSES.md'],
  ['Шрифты','Golos Text','OFL-1.1','fonts/LICENSE-golos-text.txt'],
  ['Шрифты','Mona Sans','OFL-1.1','fonts/LICENSE-mona-sans.txt'],
  ['Шрифты','Maple Mono','OFL-1.1','fonts/LICENSE-maple-mono.txt'],
  ['Шрифты','Departure Mono','OFL-1.1','fonts/LICENSE-DepartureMono.txt'],
  ['Значки и реакции','Lucide · Feather','ISC · MIT','icons/LICENSE-lucide.txt'],
  ['Значки и реакции','Microsoft Fluent Emoji','MIT','fluent/LICENSE.txt'],
  ['Значки и реакции','Emojibase','MIT','emoji/LICENSE-emojibase.txt'],
  ['Значки и реакции','Twemoji Country Flags','MIT · CC BY 4.0','emoji/LICENSE-twemoji-country-flags.md'],
  ['Интерфейс','TanStack Virtual','MIT','virtual/LICENSE.txt'],
  ['Интерфейс','Floating UI','MIT','floating-ui/LICENSE.txt'],
  ['Интерфейс','Motion','MIT','LICENSE-motion-dom.md'],
  ['Интерфейс','AffectUI','MIT','notices/affectui.txt'],
  ['Интерфейс','Flexoki','MIT','notices/flexoki.txt'],
  ['Интерфейс','Morphicons','MIT','notices/morphicons.txt'],
  ['Интерфейс','Pattern Craft','MIT','notices/pattern-craft.txt'],
  ['Интерфейс','SmoothUI','MIT','notices/smoothui.txt'],
  ['Интерфейс','Spectral.js','MIT','notices/spectral.js.txt'],
  ['Интерфейс','Three.js','MIT','three/LICENSE'],
  ['Интерфейс','ThreeUI','MIT','notices/threeui.txt'],
  ['Интерфейс','UI Layouts','MIT','notices/uilayouts.txt']
];

export async function compileNotices(){
  const catalog=JSON.parse(await readFile('tools/source/public-files.json','utf8')).files;
  const notices=catalog.filter(x=>x.startsWith('vendor/')&&/(\/LICENSE|\/notices\/)/.test(x));
  const paths=records.map(row=>'vendor/'+row[3]);
  if(notices.some(x=>!paths.includes(x))||new Set(paths).size!==records.length)
    throw Error('Update the in-app notices catalog');
  const stock=(await readFile('tools/source/stock-sounds.sha256','utf8')).trim().split('\n');
  const sounds=await readFile('tools/source/SOUND_LICENSES.md','utf8');
  const original=new Set();
  for(const row of stock){
    const [expected,name]=row.split('  ');
    if(!/^public\/sounds\/[a-z-]+\.og[ga]$/.test(name)||!sounds.includes(name.slice('public/sounds/'.length))||
        createHash('sha256').update(await readFile(name)).digest('hex')!==expected)
      throw Error('Verify recording credits for '+name);
    original.add(name.slice(7));
  }
  if(original.size!==8||catalog.some(x=>x.startsWith('sounds/')&&!original.has(x)))throw Error('Uncredited sound');
  return Promise.all(records.map(async ([group,name,terms,path])=>{
    const text=path==='SOUND_LICENSES.md'?sounds:await readFile('public/vendor/'+path,'utf8');
    if(!text.trim()||text.includes('\uFFFD'))throw Error('Unreadable credits '+name);
    return {group,name,terms,text};
  }));
}
export async function writeNotices(){
  const contents=JSON.stringify(await compileNotices())+'\n';
  await writeFile('public/next/credits.json',contents);
}
