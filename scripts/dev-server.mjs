import { publicFiles } from './public-files.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT ?? 4173);

function loadEnvFile(filePath) {
    if (!fs.existsSync(filePath)) return;
    const text = fs.readFileSync(filePath, 'utf8');
    text.split('\n').forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return;
        const idx = trimmed.indexOf('=');
        if (idx === -1) return;
        const key = trimmed.slice(0, idx).trim();
        const value = trimmed.slice(idx + 1).trim();
        if (!process.env[key]) process.env[key] = value;
    });
}

loadEnvFile(path.join(ROOT, '.env.local'));
loadEnvFile(path.join(ROOT, '.env'));

const unlock = require(path.join(ROOT, 'api/boundary-unlock.js'));
const content = require(path.join(ROOT, 'api/boundary-content.js'));
const media = require(path.join(ROOT, 'api/boundary-media.js'));
const blocked = require(path.join(ROOT, 'api/blocked.js'));

const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.mp4': 'video/mp4',
    '.pdf': 'application/pdf'
};

function sendFile(res, filePath) {
    const ext = path.extname(filePath).toLowerCase();
    res.statusCode = 200;
    res.setHeader('Content-Type', TYPES[ext] || 'application/octet-stream');
    fs.createReadStream(filePath).pipe(res);
}

function resolveStatic(urlPath) {
    let name;
    try {
        name = decodeURIComponent(urlPath.slice(1));
    } catch {
        return null;
    }
    if (!name || name.endsWith('/')) name += 'index.html';
    for (const file of [name, name + '.html', name + '/index.html']) {
        if (!publicFiles.has(file)) continue;
        const absolute = path.join(ROOT, file);
        if (fs.realpathSync(absolute) === fs.realpathSync(ROOT) + '/' + file) return absolute;
    }
    return null;
}

function wrapRes(res) {
    return res;
}

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${server.address().port}`);
    const pathname = url.pathname;

    if (pathname.startsWith('/protected-media') || pathname.startsWith('/api/_lib')) {
        blocked(req, res);
        return;
    }

    req.url = pathname + url.search;

    try {
        if (pathname === '/api/boundary-unlock') {
            await unlock(req, wrapRes(res));
            return;
        }
        if (pathname === '/api/boundary-content') {
            content(req, wrapRes(res));
            return;
        }
        if (pathname === '/api/boundary-media') {
            media(req, wrapRes(res));
            return;
        }

        const filePath = resolveStatic(pathname);
        if (!filePath) {
            blocked(req, res);
            return;
        }
        sendFile(res, filePath);
    } catch (err) {
        console.error(err);
        res.statusCode = 500;
        res.end('Server error');
    }
});

server.listen(PORT, '127.0.0.1', () => {
    const configured = Boolean(process.env.BOUNDARY_CASE_STUDY_PASSWORD && process.env.BOUNDARY_SESSION_SECRET);
    console.log(`Local portfolio server: http://127.0.0.1:${server.address().port}`);
    if (!configured) {
        console.warn('Set BOUNDARY_CASE_STUDY_PASSWORD and BOUNDARY_SESSION_SECRET in .env.local to unlock the Boundary case study.');
    }
});
