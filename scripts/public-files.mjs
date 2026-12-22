import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

// Both servers use this list. Never publish the repository root.
export const publicFiles = new Set(['index.html', 'favicon.ico']);
if (fs.existsSync(path.join(root,'formsubmit-test.html'))) publicFiles.add('formsubmit-test.html');
function collect(folder, allowed) {
    for (const entry of fs.readdirSync(path.join(root, folder), { withFileTypes: true })) {
        if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
        const relative = folder + '/' + entry.name;
        // Only the public cover belongs in this project's static output.
        if (folder === 'project-images/boundary' && entry.name !== 'logo.jpg') continue;
        if (entry.isDirectory()) collect(relative, allowed);
        if (entry.isFile() && allowed.test(entry.name)) publicFiles.add(relative);
    }
}
for (const folder of ['projects', 'about', 'fun-stuff']) collect(folder, /^index\.html$/);
collect('css', /\.css$/);
collect('js', /\.js$/);
for (const folder of ['assets', 'images', 'optimized', 'videos', 'project-images']) {
    if (fs.existsSync(path.join(root, folder))) collect(folder, /\.(png|jpe?g|webp|gif|svg|mp4|webm|mov|pdf|ico|avif)$/i);
}
