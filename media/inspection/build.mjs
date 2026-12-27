import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
const here=fileURLToPath(new URL('.',import.meta.url));
await build({absWorkingDir:here,entryPoints:['model.js','speech.js'],outdir:'out',bundle:true,
  format:'iife',globalName:'SourceViewer',platform:'browser',minify:false,legalComments:'inline'});
