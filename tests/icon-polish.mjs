import fs from 'node:fs';
const file='public/server-presence.js',source=fs.readFileSync(file,'utf8');const from='<span class="presence-game">${icon(\'game\')}';if(!source.includes(from))throw Error('Missing game');fs.writeFileSync(file,source.replace(from,'<span class="presence-game">${gameImage(p.activity)}'));
