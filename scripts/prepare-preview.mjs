// This creates local input only. It never invokes Vercel or modifies Git.
import './check-boundary.mjs';
import { publicFiles } from './public-files.mjs';
import fs from 'node:fs';
import path from 'node:path';

const pages = [...publicFiles].filter(file => /(^|\/)index\.html$/.test(file));
const files = new Set([...pages, 'favicon.ico', 'images/disco-preview.png', 'css/style.css', 'css/boundary.css', 'js/script.js',
    'images/hero/portrait-mask.png', 'js/portrait.js', 'js/hero.js', 'js/hero-strokes.js', 'js/gallery.js', 'js/boundary.js', 'api/boundary-content.js', 'api/boundary-unlock.js',
    'api/boundary-media.js', 'api/blocked.js', 'api/_lib/auth.js', 'api/_lib/rate-limit.js',
    'api/_lib/boundary-case-study.html', 'vercel.json', 'scripts/build-public.mjs',
    'scripts/public-files.mjs']);
const html = pages.map(file => fs.readFileSync(file,'utf8')).join('\n');
for (const file of publicFiles) {
    if (file.startsWith('images/hero/') && file.endsWith('.svg')) files.add(file);
    if (/^(assets|images|videos|project-images|optimized)\//.test(file) && ['"', "'", '"/', "'/", '"../', "'../", '"../../'].some(prefix => html.includes(prefix+file))) files.add(file);
}
for (const file of fs.readdirSync('protected-media')) {
    if (file === '.gitkeep') continue;
    if (!/^[a-z0-9_-][a-z0-9_.-]*\.(png|webp|jpe?g|gif|svg|mp4|webm)$/i.test(file)) throw Error('Unexpected private file type');
    files.add('protected-media/'+file);
}
const root = fs.realpathSync('.');
fs.mkdirSync('.vercel-preview',{recursive:true,mode:0o700});
if (fs.realpathSync('.vercel-preview') !== path.join(root,'.vercel-preview')) throw Error('Unexpected staging path');
const stage = fs.mkdtempSync('.vercel-preview/input-');
fs.chmodSync(stage,0o700);
for (const file of files) {
    if (fs.realpathSync(file) !== path.join(root,file)) throw Error('Unexpected symlink: '+file);
    const dest = path.join(stage,file);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.copyFileSync(file,dest);
}
fs.mkdirSync(path.join(stage,'protected-media'),{recursive:true});
fs.writeFileSync(path.join(stage,'protected-media/empty.txt'),'',{flag:'wx'});
console.log('Local preview input: '+stage);
