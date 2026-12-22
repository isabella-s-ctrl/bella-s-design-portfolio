const crypto = require('crypto');

const COOKIE_NAME = 'boundary_session';
const SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000;

function getPassword() {
    return process.env.BOUNDARY_CASE_STUDY_PASSWORD || '';
}

function getSecret() {
    const secret = process.env.BOUNDARY_SESSION_SECRET;
    const password = getPassword();
    if (!password || !secret || secret.length < 32 || secret === password || secret === 'generate-a-long-random-string' ||
        password === 'choose-a-strong-password') return '';
    // Rotate sessions when either credential changes.
    return crypto.createHmac('sha256', secret).update(password).digest();
}

function getClientIp(req) {
    const forwarded = process.env.VERCEL && (req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for']);
    if (typeof forwarded === 'string' && forwarded.length > 0) {
        return forwarded.split(',')[0].trim();
    }
    return req.socket?.remoteAddress || req.headers['x-real-ip'] || 'unknown';
}

function safeEqual(a, b) {
    const bufA = Buffer.from(String(a));
    const bufB = Buffer.from(String(b));
    const max = Math.max(bufA.length, bufB.length, 1);
    const padA = Buffer.alloc(max);
    const padB = Buffer.alloc(max);
    bufA.copy(padA);
    bufB.copy(padB);
    const match = crypto.timingSafeEqual(padA, padB);
    return match && bufA.length === bufB.length;
}

function passwordsMatch(submitted) {
    const expected = getPassword();
    if (!expected) return false;
    return safeEqual(submitted, expected);
}

function createSessionToken() {
    const secret = getSecret();
    const payload = Buffer.from(JSON.stringify({
        v: 1,
        iat: Date.now(),
        exp: Date.now() + SESSION_MAX_AGE_MS
    })).toString('base64url');
    const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
}

function sessionRemaining(token) {
    if (!token || typeof token !== 'string' || !token.includes('.')) return false;
    const secret = getSecret();
    if (!secret) return false;
    const [payload, sig, extra] = token.split('.');
    if (!payload || !sig || extra !== undefined) return false;
    const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    if (!safeEqual(sig, expected)) return false;
    try {
        const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        return data?.v === 1 && Number.isSafeInteger(data.exp) ? Math.max(0, data.exp - Date.now()) : 0;
    } catch (err) {
        return false;
    }
}

function parseCookies(req) {
    const header = req.headers.cookie || '';
    const out = {};
    header.split(';').forEach((part) => {
        const idx = part.indexOf('=');
        if (idx === -1) return;
        const key = part.slice(0, idx).trim();
        const value = part.slice(idx + 1).trim();
        if (key === COOKIE_NAME) out[key] = value;
    });
    return out;
}

function isSecureRequest(req) {
    const proto = req.headers['x-forwarded-proto'];
    if (typeof proto === 'string') return proto.split(',')[0].trim() === 'https';
    return Boolean(req.socket && req.socket.encrypted);
}

function sessionCookie(token, req) {
    const parts = [
        `${COOKIE_NAME}=${encodeURIComponent(token)}`,
        'HttpOnly',
        'Path=/',
        'SameSite=Lax'
    ];
    if (process.env.VERCEL || process.env.NODE_ENV === 'production' || isSecureRequest(req)) parts.push('Secure');
    return parts.join('; ');
}

function remainingSessionMs(req) {
    const cookies = parseCookies(req);
    return sessionRemaining(cookies[COOKIE_NAME]) || 0;
}

function hasValidSession(req) {
    return remainingSessionMs(req) > 0;
}

function noStoreHeaders() {
    return {
        'Cache-Control': 'private, no-store, max-age=0, must-revalidate',
        'X-Content-Type-Options': 'nosniff',
        Pragma: 'no-cache',
        Expires: '0',
        'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet'
    };
}

function readJsonBody(req) {
    if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
        return Promise.resolve(req.body);
    }
    if (typeof req.body === 'string') {
        try {
            return Promise.resolve(JSON.parse(req.body || '{}'));
        } catch (err) {
            return Promise.resolve({});
        }
    }
    return new Promise((resolve) => {
        const chunks = [];
        req.on('data', (chunk) => chunks.push(chunk));
        req.on('end', () => {
            const raw = Buffer.concat(chunks).toString('utf8');
            try {
                resolve(raw ? JSON.parse(raw) : {});
            } catch (err) {
                resolve({});
            }
        });
        req.on('error', () => resolve({}));
    });
}

module.exports = {
    COOKIE_NAME,
    getPassword,
    getSecret,
    getClientIp,
    passwordsMatch,
    createSessionToken,
    hasValidSession,
    remainingSessionMs,
    sessionCookie,
    noStoreHeaders,
    readJsonBody
};
