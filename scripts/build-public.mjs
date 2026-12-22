import fs from 'node:fs';
import path from 'node:path';
import { publicFiles } from './public-files.mjs';

// A Git-only build lacks the ignored private inputs. Never release it by mistake.
if (process.env.VERCEL) {
    fs.accessSync('api/_lib/boundary-case-study.html', fs.constants.R_OK);
    const required = ['BOUNDARY_CASE_STUDY_PASSWORD', 'BOUNDARY_SESSION_SECRET'];
    const preview = process.env.VERCEL_ENV === 'preview' &&
        process.env.BOUNDARY_PREVIEW_LIMITER === 'local' &&
        !process.env.UPSTASH_REDIS_REST_URL && !process.env.UPSTASH_REDIS_REST_TOKEN;
    if (!preview) required.push('UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN');
    for (const key of required) {
        if (!process.env[key]) throw Error('Missing server configuration: ' + key);
    }
}

const output = 'dist';
fs.rmSync(output, { recursive: true, force: true });
for (const file of publicFiles) {
    const destination = path.join(output, file);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(file, destination);
}
