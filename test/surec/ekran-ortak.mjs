import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { bekle, KOK, Uygulama } from './ana-ortak.mjs';
import { Kullanici } from './kullanici.mjs';

const electron = createRequire(import.meta.url)('electron');
const ANA = `const { app, BrowserWindow } = require('electron');
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.setPath('userData', process.env.EKRAN_VERI);
app.whenReady().then(() => { const w = new BrowserWindow({ show: false, width: 1920, height: 1080, webPreferences: { offscreen: true, backgroundThrottling: false } }); w.webContents.setAudioMuted(true); w.loadURL(process.env.EKRAN_ADRES); });
app.on('window-all-closed', () => app.quit());`;

export async function ekranAc(k, { en = 1920, boy = 1080 } = {}) {
  const { createServer } = await import('vite');
  const sunucu = await createServer({ configFile: path.join(KOK, 'src/arayuz/vite.config.ts'), root: path.join(KOK, 'src/arayuz'), logLevel: 'error', server: { port: 0, strictPort: false, host: '127.0.0.1' } });
  await sunucu.listen();
  const adres = `http://127.0.0.1:${sunucu.httpServer.address().port}/`, uyg = path.join(k, 'uyg');
  fs.mkdirSync(uyg, { recursive: true });
  fs.writeFileSync(path.join(uyg, 'package.json'), '{"name":"ekran","main":"ana.js"}'); fs.writeFileSync(path.join(uyg, 'ana.js'), ANA);
  const env = { ...process.env, EKRAN_ADRES: adres, EKRAN_VERI: path.join(k, 'ekran-veri') };
  delete env.ELECTRON_RUN_AS_NODE;
  const u = Object.setPrototypeOf(new Uygulama(), Kullanici.prototype), s = u.s = spawn(electron, ['--remote-debugging-port=0', uyg], { cwd: uyg, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const temizle = () => s.kill(); process.on('exit', temizle);
  u.k = k; u.cikti = '';
  u.cikis = new Promise(c => s.on('exit', kod => { u.oldu = true; process.off('exit', temizle); c(kod); }));
  const ws = await new Promise((c, r) => { const bak = d => { u.cikti += d; const m = /DevTools listening on (ws:\S+)/.exec(u.cikti); if (m) c(m[1]); }; s.stderr.on('data', bak); s.stdout.on('data', bak); u.cikis.then(() => r(new Error('Electron açılmadı: ' + u.cikti))); setTimeout(() => r(new Error('Electron süresi doldu')), 20000).unref(); });
  let h;
  for (let i = 0; i < 200 && !h; i++) { h = (await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json`)).json()).find(x => x.type === 'page' && x.url.startsWith(adres)); if (!h) await bekle(50); }
  if (!h) throw new Error('Sayfa açılmadı: ' + u.cikti);
  await u.bagla(h.webSocketDebuggerUrl);
  await u.cdp('Runtime.enable'); await u.cdp('Log.enable'); await u.cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
  u.boyut = (e, b) => u.cdp('Emulation.setDeviceMetricsOverride', { width: e, height: b, deviceScaleFactor: 1, mobile: false }).then(() => bekle(250));
  u.bitir = async () => { await u.cdp('Browser.close').catch(() => {}); await Promise.race([u.cikis, bekle(5000)]); if (!u.oldu) s.kill(); await u.cikis; await sunucu.close(); };
  await u.boyut(en, boy);
  await u.kadar('!!window.__durum && !!document.querySelector(".uyg")', 40000);
  return u;
}
