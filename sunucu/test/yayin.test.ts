import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import { kok } from './duzenek.ts';

test('yayımlanan derlemede sınama kancası yok', () => {
  const cikis = fs.mkdtempSync(path.join(os.tmpdir(), 'resona-oda-'));
  try {
    const s = spawnSync(process.execPath, [path.join(kok, 'node_modules/wrangler/bin/wrangler.js'), 'deploy', '--dry-run', '--outdir', cikis],
      { cwd: kok, encoding: 'utf8', env: { ...process.env, WRANGLER_SEND_METRICS: 'false', DO_NOT_TRACK: '1' } });
    expect(s.status, s.stderr).toBe(0);
    const kod = fs.readFileSync(path.join(cikis, 'index.js'), 'utf8');
    expect(kod).toContain('alarmYaz');
    for (const x of ['sinama', 'kayma', 'ariza', 'ilerlet']) expect(kod).not.toContain(x);
  } finally { fs.rmSync(cikis, { recursive: true, force: true }); }
});
test('yaşam kuralı kovaya 100 gün yazar, var olan kuralı korur', async () => {
  const { scripts } = JSON.parse(fs.readFileSync(path.join(kok, 'package.json'), 'utf8')) as { scripts: { yasam: string } }, [ad, ...ek] = scripts.yasam.split(' '), olan = { id: 'eski', enabled: true, conditions: {} };
  const yazilan: [string, { rules: unknown[] }][] = [], api = http.createServer(async (i, y) => {
    let govde = '';
    for await (const b of i) govde += b;
    if (i.method === 'PUT') yazilan.push([i.url!, JSON.parse(govde) as { rules: unknown[] }]);
    y.setHeader('Content-Type', 'application/json').end(JSON.stringify({ success: true, errors: [], messages: [], result: i.url!.endsWith('/lifecycle') ? { rules: [olan] } : {} }));
  }).listen(0, '127.0.0.1');
  await once(api, 'listening');
  try {
    const kova = /"bucket_name": "([^"]+)"/.exec(fs.readFileSync(path.join(kok, 'wrangler.jsonc'), 'utf8'))![1];
    const p = spawn(process.execPath, [path.join(kok, 'node_modules/wrangler/bin/wrangler.js'), ...ek], { cwd: kok, stdio: ['ignore', 'pipe', 'pipe'], env: {
      ...process.env, WRANGLER_SEND_METRICS: 'false', DO_NOT_TRACK: '1', WRANGLER_HIDE_BANNER: 'true', CLOUDFLARE_API_BASE_URL: `http://127.0.0.1:${(api.address() as AddressInfo).port}`, CLOUDFLARE_API_TOKEN: 'sinama', CLOUDFLARE_ACCOUNT_ID: 'sinama',
    } });
    let cikti = '';
    for (const a of [p.stdout, p.stderr]) a.on('data', b => { cikti += b; });
    expect([ad, (await once(p, 'close'))[0]], cikti).toEqual(['wrangler', 0]);
    expect(yazilan).toEqual([[`/accounts/sinama/r2/buckets/${kova}/lifecycle`, { rules: [olan, { id: 'oda-100-gun', enabled: true, conditions: { prefix: 'o/' }, deleteObjectsTransition: { condition: { type: 'Age', maxAge: 100 * 86_400 } } }] }]]);
  } finally { api.close(); }
});
