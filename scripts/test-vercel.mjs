import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const password = randomBytes(20).toString('hex');
Object.assign(process.env, {
    VERCEL: '1', VERCEL_ENV: 'preview',
    BOUNDARY_CASE_STUDY_PASSWORD: password,
    BOUNDARY_SESSION_SECRET: randomBytes(32).toString('hex'),
    UPSTASH_REDIS_REST_URL: 'https://mock.upstash.io',
    UPSTASH_REDIS_REST_TOKEN: randomBytes(20).toString('hex')
});
const calls = new Map();
global.fetch = async (url, options) => {
    assert.equal(url.hostname,'mock.upstash.io');
    assert.equal(options.headers.Authorization, 'Bearer '+process.env.UPSTASH_REDIS_REST_TOKEN);
    const [command,script,num,key,ttl] = JSON.parse(options.body);
    assert.equal(command,'EVAL');
    assert.equal(num,1);
    assert.equal(ttl,900);
    assert.match(script,/INCR.*EXPIRE/);
    assert.match(key,/^boundary:preview:[a-f0-9]{64}$/);
    calls.set(key,(calls.get(key)||0)+1);
    return Response.json({result:calls.get(key)});
};
async function attempt(ip, value) {
    for (const mod of ['../api/_lib/rate-limit','../api/boundary-unlock']) delete require.cache[require.resolve(mod)];
    const unlock = require('../api/boundary-unlock');
    const headers = {};
    const res = {setHeader(k,v){headers[k]=v},end(){}};
    await unlock({method:'POST',headers:{'x-vercel-forwarded-for':ip},body:{password:value}},res);
    if (res.statusCode===200) {
        assert.match(headers['Set-Cookie'],/HttpOnly.*SameSite=Lax.*Secure/);
        assert(!headers['Set-Cookie'].includes(password));
    } else assert(!headers['Set-Cookie']);
    return res.statusCode;
}
const ip = '192.0.2.1';
assert.deepEqual(await Promise.all(Array.from({length:8},()=>attempt(ip,'wrong'))),Array(8).fill(401));
assert.equal(await attempt(ip,password),429);
assert.equal(await attempt('192.0.2.2',password),200);
global.fetch = async () => { throw Error('offline'); };
assert.equal(await attempt(ip,password),503);
delete process.env.UPSTASH_REDIS_REST_TOKEN;
assert.equal(await attempt(ip,password),503);
delete process.env.UPSTASH_REDIS_REST_URL;
assert.equal(await attempt(ip,password),503);
process.env.BOUNDARY_PREVIEW_LIMITER = 'local';
assert.equal(await attempt(ip,password),200);
process.env.VERCEL_ENV = 'production';
assert.equal(await attempt(ip,password),503);
console.log('Vercel-mode tests with simulated Redis passed');
