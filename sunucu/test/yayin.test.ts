import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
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
