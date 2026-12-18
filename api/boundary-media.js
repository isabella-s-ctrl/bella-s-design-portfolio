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
    if (!fs.lstatSync(filePath, { throwIfNoEntry: false })?.isFile()) {
        res.statusCode = 404;
        res.end('Not found');
        return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', TYPES[ext] || 'application/octet-stream');
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    fs.createReadStream(filePath).on('error', () => res.destroy()).pipe(res);
};
