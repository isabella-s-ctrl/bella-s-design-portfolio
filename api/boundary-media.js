const fs = require('fs');
const path = require('path');
const { hasValidSession, noStoreHeaders } = require('./_lib/auth');

const MEDIA_DIR = path.join(process.cwd(), 'protected-media');
const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.mp4', '.webm', '.svg']);
const TYPES = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.svg': 'image/svg+xml'
};

function getFileName(req) {
    const url = new URL(req.url, 'http://localhost');
    return url.searchParams.get('file') || '';
}

module.exports = function handler(req, res) {
    Object.entries(noStoreHeaders()).forEach(([key, value]) => res.setHeader(key, value));

    if (req.method !== 'GET') {
        res.statusCode = 405;
        res.end('Method not allowed');
        return;
    }

    if (!hasValidSession(req)) {
        res.statusCode = 401;
        res.end('Unauthorized');
        return;
    }

    const requested = getFileName(req);
    const base = path.basename(requested);
    const ext = path.extname(base).toLowerCase();

    if (!base || /[\\\x00-\x1f]/.test(base) || base !== requested || !ALLOWED_EXT.has(ext)) {
        res.statusCode = 400;
        res.end('Invalid file');
        return;
    }

    const filePath = path.join(MEDIA_DIR, base);
    const stat = fs.lstatSync(filePath, { throwIfNoEntry: false });
    if (!stat?.isFile()) {
        res.statusCode = 404;
        res.end('Not found');
        return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', TYPES[ext] || 'application/octet-stream');
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    let range;
    if (TYPES[ext].startsWith('video/')) {
        const { size } = stat;
        res.setHeader('Accept-Ranges', 'bytes');
        const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
        if (match && (match[1] || match[2])) {
            const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
            const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
            if (start > end) {
                res.statusCode = 416;
                res.setHeader('Content-Range', 'bytes */' + size);
                res.end();
                return;
            }
            range = { start, end };
            res.statusCode = 206;
            res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
        }
        res.setHeader('Content-Length', range ? range.end - range.start + 1 : size);
    }
    fs.createReadStream(filePath, range).on('error', () => res.destroy()).pipe(res);
};
