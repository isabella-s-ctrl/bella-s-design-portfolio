const crypto = require('node:crypto');
const { getSecret, getClientIp } = require('./auth');

const local = new Map();
const windowSeconds = 900;
const limit = 8;

// Reserve an attempt before checking the password, including concurrent requests.
// A successful login also counts. Do not reset other in-flight attempts.
async function allowAttempt(req) {
    // Only the loopback development server can skip the attempt counter.
    // Authentication still checks every submitted password.
    if (!process.env.VERCEL && !process.env.VERCEL_ENV && process.env.NODE_ENV !== 'production' &&
        req.socket?.localAddress === '127.0.0.1' && req.socket.remoteAddress === '127.0.0.1') {
        return true;
    }
    const ip = getClientIp(req);
    // Only a deliberately opted-in Preview may use the development limiter.
    const preview = process.env.VERCEL_ENV === 'preview' &&
        process.env.BOUNDARY_PREVIEW_LIMITER === 'local' &&
        !process.env.UPSTASH_REDIS_REST_URL && !process.env.UPSTASH_REDIS_REST_TOKEN;
    if (preview || (!process.env.VERCEL && process.env.NODE_ENV !== 'production')) {
        const now = Date.now();
        for (const [key, entry] of local) if (entry.until <= now) local.delete(key);
        const entry = local.get(ip) || { count: 0, until: now + windowSeconds * 1000 };
        local.set(ip, entry);
        return ++entry.count <= limit;
    }

    const url = new URL(process.env.UPSTASH_REDIS_REST_URL);
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;
    if (!token || url.protocol !== 'https:' || !url.hostname.endsWith('.upstash.io') ||
        url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
        throw new Error('Invalid limiter configuration');
    }
    const digest = crypto.createHmac('sha256', getSecret()).update(ip).digest('hex');
    const key = 'boundary:' + (process.env.VERCEL_ENV || 'production') + ':' + digest;
    const script = "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n";
    const response = await fetch(url, {
        method: 'POST',
        redirect: 'error',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(['EVAL', script, 1, key, windowSeconds]),
        signal: AbortSignal.timeout(3000)
    });
    if (!response.ok) throw new Error('Limiter unavailable');
    const { result } = await response.json();
    if (!Number.isSafeInteger(result) || result < 1) throw new Error('Invalid limiter response');
    return result <= limit;
}

module.exports = { allowAttempt };
