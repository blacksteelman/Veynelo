// Pixel difference between two folders of screenshots (same file names). Run with Electron:
//   electron tools/shot-diff.cjs <before-dir> <after-dir>
// Prints the share of changed pixels per file (channel delta > 24 counts as changed).
const {app, nativeImage} = require('electron');
const fs = require('fs'), path = require('path');
app.whenReady().then(() => {
  const [a, b] = process.argv.slice(-2);
  let worst = 0;
  for (const f of fs.readdirSync(a).filter(x => x.endsWith('.png'))) {
    if (!fs.existsSync(path.join(b, f))) { console.log('MISSING', f); continue; }
    const A = nativeImage.createFromPath(path.join(a, f)), B = nativeImage.createFromPath(path.join(b, f));
    const sa = A.getSize(), sb = B.getSize();
    if (sa.width !== sb.width || sa.height !== sb.height) { console.log('SIZE', f, sa, sb); worst = 1; continue; }
    const pa = A.toBitmap(), pb = B.toBitmap(); let changed = 0;
    for (let i = 0; i < pa.length; i += 4) if (Math.abs(pa[i] - pb[i]) > 24 || Math.abs(pa[i + 1] - pb[i + 1]) > 24 || Math.abs(pa[i + 2] - pb[i + 2]) > 24) changed++;
    const share = changed / (pa.length / 4); worst = Math.max(worst, share);
    console.log(`${(share * 100).toFixed(2).padStart(6)}%  ${f}`);
  }
  console.log(`WORST ${(worst * 100).toFixed(2)}%`);
  app.exit(0);
});
