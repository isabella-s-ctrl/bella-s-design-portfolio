const { allowAttempt } = require('./_lib/rate-limit');
const {
    getPassword,
    getSecret,
    passwordsMatch,
    createSessionToken,
    sessionCookie,
    noStoreHeaders,
    readJsonBody
} = require('./_lib/auth');

module.exports = async function handler(req, res) {
    Object.entries(noStoreHeaders()).forEach(([key, value]) => res.setHeader(key, value));
    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    if (req.method !== 'POST') {
        res.statusCode = 405;
        res.end(JSON.stringify({ ok: false, error: 'method_not_allowed' }));
        return;
    }

    if (!getPassword() || !getSecret()) {
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: 'not_configured' }));
        return;
    }

    let allowed;
    try {
        allowed = await allowAttempt(req);
    } catch {
        res.statusCode = 503;
        res.end(JSON.stringify({ ok: false, error: 'unavailable' }));
        return;
    }
    if (!allowed) {
        res.statusCode = 429;
        res.end(JSON.stringify({ ok: false, error: 'rate_limited' }));
        return;
    }

    const body = (await readJsonBody(req)) || {};
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!passwordsMatch(password)) {
        res.statusCode = 401;
        res.end(JSON.stringify({ ok: false, error: 'incorrect' }));
        return;
    }

    res.setHeader('Set-Cookie', sessionCookie(createSessionToken(), req));
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: true }));
};
