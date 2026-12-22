import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'boundary-test-'));
let server;
try {
    for (const file of ['api','scripts','projects','index.html','favicon.ico','css','js','about','fun-stuff','formsubmit-test.html']) {
        fs.cpSync(file, path.join(temp, file), {recursive:true});
    }
    for (const folder of ['assets','images','videos','optimized','project-images','protected-media']) {
        fs.mkdirSync(path.join(temp, folder));
    }
    fs.writeFileSync(path.join(temp,'protected-media/sample.mp4'), '0123456789');
    const password = randomBytes(24).toString('hex');
    const secret = randomBytes(32).toString('hex');
    const image = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="2"/></svg>';
    fs.writeFileSync(path.join(temp,'protected-media/sample.svg'), image);
    fs.writeFileSync(path.join(temp,'.env.local'), 'TEST_ONLY=true');
    const covers = path.join(temp, 'project-images/boundary');
    fs.mkdirSync(covers);
    for (const name of ['logo.jpg', 'preview.jpg', 'draft.png']) fs.writeFileSync(path.join(covers, name), name);
    execFileSync(process.execPath, ['scripts/build-public.mjs'], {cwd:temp});
    assert.deepEqual(fs.readdirSync(path.join(temp, 'dist/project-images/boundary')), ['logo.jpg']);
    const blocked = ['/.env.local','/api/_lib/boundary-case-study.html','/api/_lib/auth.js','/protected-media/sample.svg','/api/boundary-content.js'];
    for (const file of blocked) assert(!fs.existsSync(temp+'/dist'+file));
    const prototype = 'https://www.figma.com/private-example';
    const env = {...process.env, VERCEL:'', NODE_ENV:'test', BOUNDARY_PROTOTYPE_URL:prototype, PORT:'0', BOUNDARY_CASE_STUDY_PASSWORD:password, BOUNDARY_SESSION_SECRET:secret};
    server = spawn(process.execPath,['scripts/dev-server.mjs'],{cwd:temp,env, stdio:['ignore','pipe','inherit']});
    const [line] = await once(server.stdout,'data');
    const base = String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    async function check(url,status,options) {
        const response = await fetch(base+url,options);
        assert.equal(response.status,status,url);
        if (url.startsWith('/api/boundary-')) assert.match(response.headers.get('cache-control'),/no-store/);
        return response;
    }
    for (const file of [...blocked,'/%61pi/_lib/boundary-case-study','/protected%2dmedia/sample.svg','/%zz']) await check(file,404);
    await check('/project-images/boundary/logo.jpg',200);
    await check('/project-images/boundary/preview.jpg',404);
    await check('/project-images/boundary/draft.png',404);
    const page = await (await check('/projects/boundary/',200)).text();
    assert(!page.includes('During my 12-week') && !page.includes(password));
    assert(!page.includes(prototype));
    const home = await (await check('/',200)).text();
    assert.deepEqual([...home.matchAll(/href="projects\/([^/]+)\/index.html"/g)].map(m => m[1]),
        ['boundary','pianoprose','second-service','plaid-pickup']);
    for (const project of ['pianoprose','second-service','plaid-pickup']) await check('/projects/'+project+'/',200);
    const content = '/api/boundary-content';
    await check(content+'?restore=1',204);
    const media = '/api/boundary-media?file=sample.svg';
    const unlock = (value,status) => check('/api/boundary-unlock',status,{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:value})
    });
    assert.equal((await unlock('wrong',401)).headers.get('set-cookie'),null);
    const cookie = (await unlock(password,200)).headers.get('set-cookie');
    assert.doesNotMatch(cookie,/Max-Age|Expires/i);
    assert.match(cookie,/HttpOnly/);
    assert.match(cookie,/SameSite=Lax/);
    const session = cookie.split(';')[0];
    const auth = {headers:{cookie:session}};
    for (const url of [content, media]) {
        await check(url,401);
        for (const invalid of [session+'x',session+'.extra','boundary_session=%']) {
            await check(url,401,{headers:{cookie:invalid}});
        }
    }
    const restored = await check(content+'?restore=1',200,auth);
    assert(Number(restored.headers.get('x-session-remaining-ms')) > 0);
    const html = await restored.text();
    assert(html.includes(prototype));
    assert.match(html,/During my 12-week/);
    assert.equal((html.match(/<h2\b/g)||[]).length,9);
    assert(!page.includes('study-nav'));
    const contents = html.match(/<nav class="project-section study-nav".*?<\/nav>/s)[0];
    const destinations = [...contents.matchAll(/href="#([a-z-]+)"/g)].map(m => m[1]);
    assert.equal(new Set(destinations).size,14);
    for (const id of destinations) assert.equal(html.split('id="' + id + '"').length,2);
    const redesign = html.split('id="redesign"')[1].split('</section>')[0];
    assert.equal((redesign.match(/<h3\b/g)||[]).length,4);
    assert.equal((redesign.match(/file=before-/g)||[]).length,5);
    assert.equal((redesign.match(/class="step-number"/g)||[]).length,5);
    const videos = redesign.match(/<video[^>]*>/g);
    assert.equal(videos.length, 3);
    assert.match(videos[0], /muted loop playsinline.*step-connect\.mp4/s);
    assert.match(videos[1], /<video autoplay muted loop playsinline/);
    assert.doesNotMatch(videos[1], /controls/);
    assert.match(videos[2], /autoplay muted loop playsinline/);
    assert.doesNotMatch(videos[2], /controls/);
    assert.doesNotMatch(redesign, /low-fi"/);
    assert.doesNotMatch(html, /id="outcomes"/);
    const stages = html.split('class="stage-block"').slice(1);
    assert.equal(stages.length,5);
    for (const stage of stages) {
        const labels = [...stage.split('</section>')[0].matchAll(/class="ba-label">([^<]+)/g)];
        assert.deepEqual(labels.map(m => m[1]), ['Before', 'Redesign']);
    }
    assert.equal((html.match(/class="journey-step"/g)||[]).length,5);
    assert.equal(html.match(/<ol class="design-goals"[^>]*>(.*?)<\/ol>/s)[1].match(/<li>/g).length,6);
    assert.doesNotMatch(html, /data-slot="(overview-|problem-|research-competitive-matrix)/);
    for (const product of ['strongdm', 'boundary']) {
        for (const task of ['discovery', 'status', 'logo']) {
            assert(html.includes('src="/api/boundary-media?file=' + product + '-' + task + '.png"'));
        }
    }
    assert.doesNotMatch(html, /\bapplication\b/i);
    assert.doesNotMatch(page, /\bapplication\b/i);
    assert.match(page, /Microsoft Copilot, IBM Bob, Notion, Mural/);
    assert.match(html, /<h4>A\/B Testing<\/h4>/);
    assert.doesNotMatch(html, /data-slot="(next-|credits-)/);
    assert.equal(await (await check(media,200,auth)).text(),image);
    const video = '/api/boundary-media?file=sample.mp4';
    await check(video,401,{headers:{range:'bytes=2-4'}});
    const seek = (range,status=206) => check(video,status,{headers:{cookie:session,range}});
    const segment = await seek('bytes=2-4');
    assert.equal(segment.headers.get('content-range'),'bytes 2-4/10');
    assert.equal(await segment.text(),'234');
    assert.equal(await (await seek('bytes=-2')).text(),'89');
    assert.equal(await (await seek('bytes=7-')).text(),'789');
    await seek('bytes=10-',416);
    await check('/protected-media/sample.svg',404,auth);
    await check('/api/boundary-media?file=../sample.svg',400,auth);
    for(let i=0;i<10;i++) await unlock('wrong',401);
    await unlock(password,200);
    console.log('Boundary access and build tests passed');
} finally {
    server?.kill();
    fs.rmSync(temp,{recursive:true,force:true});
}
