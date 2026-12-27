// Offline preparation. Run with Node 22+ and FFmpeg 7.1.5 from the project
// root. Input is an LFS checkout of the exact commit in animated.json.
import {readFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {join,basename} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';

const source=process.argv[2];
if(!source)throw Error('Usage: node media/reactions/prepare.mjs /path/to/fluentui-emoji-animated');
const manifest=JSON.parse(readFileSync(new URL('./animated.json',import.meta.url),'utf8'));
const out='public/vendor/fluent/once';
mkdirSync(out,{recursive:true});
let total=0;
for(const [name,{path,frames,sha256}] of Object.entries(manifest.files)){
  const named=join(source,path);
  const png=existsSync(named)?named:join(source,'motion-'+basename(path));
  if(createHash('sha256').update(readFileSync(png)).digest('hex')!==sha256)throw Error('Original does not match the reference '+path);
  // Include both ends, skip intermediate frames evenly. The strip is inert
  // without WAAPI and has a bounded decode cost of <250 KiB in RGBA.
  const samples=20;
  const filter=Array.from({length:samples},(_,i)=>'eq(n,'+Math.round(i*(frames-1)/(samples-1))+')').join('+');
  const target=join(out,name+'.webp');
  execFileSync('ffmpeg',['-y','-loglevel','error','-ignore_loop','1','-i',png,'-vf',
    `select='${filter}',scale=56:56:flags=lanczos,format=rgba,tile=1x${samples}`,'-frames:v','1',
    '-c:v','libwebp','-quality','87','-compression_level','6',target]);
  total+=statSync(target).size;
}
if(total>300*1024)throw Error('Reaction assets exceed the budget');
console.log(total+' bytes in 8 motion strips');
