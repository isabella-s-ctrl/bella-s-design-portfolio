const fs = require('fs');
const path = require('path');
const { remainingSessionMs, noStoreHeaders } = require('./_lib/auth');

function loadProtectedHtml() {
    const filePath = path.join(__dirname, '_lib', 'boundary-case-study.html');
    const html = fs.readFileSync(filePath, 'utf8');
    if (!process.env.BOUNDARY_PROTOTYPE_URL || !URL.canParse(process.env.BOUNDARY_PROTOTYPE_URL)) return html;
    const url = new URL(process.env.BOUNDARY_PROTOTYPE_URL);
    if (url.username || url.password || url.protocol !== 'https:' || !/(^|\.)figma\.com$/.test(url.hostname)) return html;
    const link = url.href.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
    return html.replace('<!-- Set BOUNDARY_PROTOTYPE_URL on the server for a restricted Figma link. -->',
        () => `<a href="${link}" target="_blank" rel="noopener noreferrer">Open the interactive prototype</a>`);
}

module.exports = function handler(req, res) {
    Object.entries(noStoreHeaders()).forEach(([key, value]) => res.setHeader(key, value));

    if (req.method !== 'GET') {
        res.statusCode = 405;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: 'method_not_allowed' }));
        return;
    }

    const remaining = remainingSessionMs(req);
    if (!remaining) {
        if (new URL(req.url, 'http://localhost').searchParams.has('restore')) {
            res.statusCode = 204;
            res.end();
            return;
        }
        res.statusCode = 401;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: 'unauthorized' }));
        return;
    }

    res.setHeader('X-Session-Remaining-Ms', String(remaining));
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(loadProtectedHtml());
};
