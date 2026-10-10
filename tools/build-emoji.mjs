// Builds public/vendor/emoji/ru.json from emojibase-data (MIT, © Miles Johnson).
// Usage: node tools/build-emoji.mjs <path to extracted emojibase-data package>
// Output rows: [emoji, label, "tag tag", group]; groups: 0 smileys, 1 people, 3 animals, 4 food,
// 5 travel, 6 activities, 7 objects, 8 symbols, 9 flags (2 = skin/hair components, dropped).
import fs from 'node:fs'; import path from 'node:path'; import {fileURLToPath} from 'node:url';
const src = process.argv[2]; if (!src) throw Error('Pass the emojibase-data package folder');
const root = fileURLToPath(new URL('../', import.meta.url));
const data = JSON.parse(fs.readFileSync(path.join(src, 'ru', 'compact.json'), 'utf8'));
const rows = data.filter(e => Number.isInteger(e.group) && e.group !== 2).sort((a, b) => a.order - b.order)
  .map(e => [e.unicode, e.label, (e.tags || []).join(' '), e.group]);
const out = path.join(root, 'public', 'vendor', 'emoji'); fs.mkdirSync(out, {recursive: true});
fs.writeFileSync(path.join(out, 'ru.json'), JSON.stringify(rows));
fs.copyFileSync(path.join(src, 'LICENSE'), path.join(out, 'LICENSE-emojibase.txt'));
console.log(rows.length, 'emoji,', Math.round(fs.statSync(path.join(out, 'ru.json')).size / 1024), 'KB');
