import { spawn } from 'node:child_process';
import path from 'node:path';

const kok = path.resolve(import.meta.dirname, '..'), ek = process.argv.slice(2);
const varsayilan = [['--persist-to', '.yerel'], ['--port', '8787']].filter(([ad]) => !ek.includes(ad)).flat();
const surec = spawn(process.execPath, [path.join(kok, 'node_modules/wrangler/bin/wrangler.js'), 'dev', '--local', ...varsayilan, ...ek], {
  cwd: kok, stdio: 'inherit',
  env: { ...process.env, WRANGLER_SEND_METRICS: 'false', DO_NOT_TRACK: '1', WRANGLER_HIDE_BANNER: 'true', CLOUDFLARE_CF_FETCH_ENABLED: 'false' },
});
surec.on('exit', kod => process.exit(kod ?? 1));
