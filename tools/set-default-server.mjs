// Writes the server address that the installer will know by itself (desktop/default-server.json).
//   node tools/set-default-server.mjs https://5.16.20.122 [spare address …]
//   node tools/set-default-server.mjs --none        (an installer without an address: the built-in server, as before 13.0)
//   node tools/set-default-server.mjs               (shows what is set now)
// Run it once before building the installer; the file is packed with the app. People who install it never type an address.
import fs from 'node:fs'; import path from 'node:path'; import {fileURLToPath} from 'node:url';
import {normalizeDefaultServer} from '../desktop/default-server.mjs';
const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'desktop', 'default-server.json');
const args = process.argv.slice(2);
const now = () => { try { return normalizeDefaultServer(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { return {url: '', fallback: []}; } };
if (!args.length) { const cur = now(); console.log(cur.url ? `The installer will open ${cur.url}${cur.fallback.length ? ' (spares: ' + cur.fallback.join(', ') + ')' : ''}` : 'No address is built in: the installer opens the built-in server.'); process.exit(0); }
const next = args[0] === '--none' ? {url: '', fallback: []} : normalizeDefaultServer({url: args[0], fallback: args.slice(1)});
if (args[0] !== '--none' && !next.url) { console.error('Not an address the app can use (HTTPS is required): ' + args[0]); process.exit(1); }
fs.writeFileSync(file, JSON.stringify(next, null, 2) + '\n');
console.log(next.url ? `Built-in server: ${next.url}${next.fallback.length ? ' (spares: ' + next.fallback.join(', ') + ')' : ''}` : 'Built-in server removed.');
