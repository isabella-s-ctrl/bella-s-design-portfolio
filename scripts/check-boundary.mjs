import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { parseEnv } from 'node:util';
import { publicFiles } from './public-files.mjs';

const git = (...args) => execFileSync('git', args, {maxBuffer: 20_000_000}).toString();
const candidates = git('ls-files','-co','--exclude-standard','-z').split('\0').filter(Boolean);
const privatePath = 'api/_lib/boundary-case-study.html';
const hash = data => createHash('sha256').update(data).digest('hex');
const privateHashes = new Set([hash(fs.readFileSync(privatePath))]);
for (const name of fs.readdirSync('protected-media')) {
    if (name === '.gitkeep') continue;
    const file = 'protected-media/' + name;
    if (!fs.lstatSync(file).isFile()) throw Error('Only regular files are allowed in protected-media');
    privateHashes.add(hash(fs.readFileSync(file)));
}
const secrets = ['.env','.env.local','.env.preview.local','.env.production.local']
    .filter(file => fs.existsSync(file))
    .flatMap(file => Object.entries(parseEnv(fs.readFileSync(file,'utf8'))))
    .filter(([k,v]) => v && /PASSWORD|SECRET|TOKEN|PROTOTYPE_URL/.test(k))
    .map(([,v]) => v);
const privateNames = /(^|\/)(\.env(?!\.example$)|\.vercel(?:-preview)?\/|protected-media\/(?!\.gitkeep$)|boundary-case-study|.*\.(pem|key)$)/i;
const sensitive = /(?:-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|gh[pousr]_[a-zA-Z0-9]{30,}|github_pat_[a-zA-Z0-9_]{40,}|sk_live_[a-zA-Z0-9]{20,}|sb_secret_[a-zA-Z0-9_-]{20,})/;
function inspect(file, bytes) {
    if (privateNames.test(file) || privateHashes.has(hash(bytes))) throw Error('Private path or duplicate in ' + file);
    if (!bytes.subarray(0,8000).includes(0)) {
        const text = bytes.toString();
        if (secrets.some(v => text.includes(v)) || sensitive.test(text) ||
            /data-slot="(?:research-|redesign-|process-|outcomes-)/.test(text)) throw Error('Review sensitive content in ' + file);
    }
}
for (const file of new Set([...candidates, ...publicFiles])) {
    if (fs.existsSync(file)) inspect(file, fs.readFileSync(file));
}
for (const file of git('diff','--cached','--name-only','--diff-filter=ACMR','-z').split('\0').filter(Boolean)) {
    inspect(file, execFileSync('git',['show',':'+file],{maxBuffer:100_000_000}));
}
console.log('Boundary checks passed for the index, Git candidates and public sources.');
