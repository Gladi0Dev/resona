import { createReadStream, statSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const denemeVideosu = (): Plugin => ({
  name: 'resona-deneme-videosu', apply: 'serve',
  configureServer(s) {
    const yol = process.env.RESONA_DENEME_VIDEO;
    if (!yol) return;
    s.middlewares.use('/__deneme.mp4', (istek, yanit) => {
      const boy = statSync(yol).size, m = /^bytes=(\d+)-(\d*)$/.exec(istek.headers.range ?? '');
      const bas = m ? Number(m[1]) : 0, son = m?.[2] ? Math.min(Number(m[2]), boy - 1) : boy - 1;
      yanit.writeHead(m ? 206 : 200, { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': son - bas + 1, ...(m ? { 'Content-Range': `bytes ${bas}-${son}/${boy}` } : {}) });
      createReadStream(yol, { start: bas, end: son }).pipe(yanit);
    });
  },
});

export default defineConfig({ root: import.meta.dirname, base: './', plugins: [react(), denemeVideosu()], server: { host: '127.0.0.1', port: 5179, strictPort: true } });
