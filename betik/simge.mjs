import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const kok = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), BOYLAR = [16, 20, 24, 32, 40, 48, 64, 128, 256];
const [svg, kucuk] = ['resona', 'resona-kucuk'].map(a => fs.readFileSync(path.join(kok, `paket/${a}.svg`), 'utf8')), KUCUK_SINIR = 32;
const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'resona-simge-'));
const YAN = { en: 164, boy: 314, simge: 96 };

const CIZ = `(async ({ svg, kucuk, KUCUK_SINIR, BOYLAR, YAN }) => {
  const ac = async s => { const r = new Image(); r.src = 'data:image/svg+xml;base64,' + btoa(s); await r.decode(); return r; };
  const resim = await ac(svg), kucukResim = await ac(kucuk);
  const ciz = (en, boy, f) => { const t = new OffscreenCanvas(en, boy), c = t.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; f(c); return t; };
  const nokta = (t, en, boy) => Array.from(t.getContext('2d').getImageData(0, 0, en, boy).data);
  const simgeler = [];
  for (const n of BOYLAR) { const t = ciz(n, n, c => c.drawImage(n <= KUCUK_SINIR ? kucukResim : resim, 0, 0, n, n)); simgeler.push({ n, rgba: nokta(t, n, n), png: Array.from(new Uint8Array(await (await t.convertToBlob({ type: 'image/png' })).arrayBuffer())) }); }
  const yan = ciz(YAN.en, YAN.boy, c => { c.fillStyle = '#17181A'; c.fillRect(0, 0, YAN.en, YAN.boy); c.drawImage(resim, (YAN.en - YAN.simge) / 2, 60, YAN.simge, YAN.simge); });
  return { simgeler, yan: nokta(yan, YAN.en, YAN.boy) };
})`;

fs.writeFileSync(path.join(gecici, 'package.json'), '{"name":"simge","main":"ana.cjs"}');
fs.writeFileSync(path.join(gecici, 'ana.cjs'), `const { app, BrowserWindow } = require('electron'), fs = require('node:fs');
app.setPath('userData', ${JSON.stringify(path.join(gecici, 'veri'))});
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  await w.loadURL('data:text/html,<meta charset=utf-8>');
  fs.writeFileSync(${JSON.stringify(path.join(gecici, 'sonuc.json'))}, JSON.stringify(await w.webContents.executeJavaScript(${JSON.stringify(`${CIZ}(${JSON.stringify({ svg, kucuk, KUCUK_SINIR, BOYLAR, YAN })})`)})));
  app.quit();
});`);

function dib(n, rgba) {
  const maske = Math.ceil(n / 32) * 4, b = Buffer.alloc(40 + n * n * 4 + maske * n);
  b.writeUInt32LE(40, 0); b.writeInt32LE(n, 4); b.writeInt32LE(n * 2, 8); b.writeUInt16LE(1, 12); b.writeUInt16LE(32, 14); b.writeUInt32LE(n * n * 4 + maske * n, 20);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = (y * n + x) * 4, h = 40 + ((n - 1 - y) * n + x) * 4;
    b[h] = rgba[k + 2]; b[h + 1] = rgba[k + 1]; b[h + 2] = rgba[k]; b[h + 3] = rgba[k + 3];
    if (!rgba[k + 3]) b[40 + n * n * 4 + (n - 1 - y) * maske + (x >> 3)] |= 0x80 >> (x & 7);
  }
  return b;
}
function ico(simgeler) {
  const govde = simgeler.map(s => s.n === 256 ? Buffer.from(s.png) : dib(s.n, s.rgba)), bas = Buffer.alloc(6 + 16 * govde.length);
  bas.writeUInt16LE(1, 2); bas.writeUInt16LE(govde.length, 4);
  let konum = bas.length;
  govde.forEach((g, i) => { const y = 6 + 16 * i, n = simgeler[i].n; bas[y] = n & 255; bas[y + 1] = n & 255; bas.writeUInt16LE(1, y + 4); bas.writeUInt16LE(32, y + 6); bas.writeUInt32LE(g.length, y + 8); bas.writeUInt32LE(konum, y + 12); konum += g.length; });
  return Buffer.concat([bas, ...govde]);
}
function bmp(en, boy, rgba) {
  const satir = Math.ceil(en * 3 / 4) * 4, b = Buffer.alloc(54 + satir * boy);
  b.write('BM'); b.writeUInt32LE(b.length, 2); b.writeUInt32LE(54, 10); b.writeUInt32LE(40, 14); b.writeInt32LE(en, 18); b.writeInt32LE(boy, 22); b.writeUInt16LE(1, 26); b.writeUInt16LE(24, 28); b.writeUInt32LE(satir * boy, 34);
  for (let y = 0; y < boy; y++) for (let x = 0; x < en; x++) { const k = (y * en + x) * 4, h = 54 + (boy - 1 - y) * satir + x * 3; b[h] = rgba[k + 2]; b[h + 1] = rgba[k + 1]; b[h + 2] = rgba[k]; }
  return b;
}

try {
  const ortam = { ...process.env };
  delete ortam.ELECTRON_RUN_AS_NODE;
  const s = spawnSync(createRequire(import.meta.url)('electron'), [gecici], { env: ortam, windowsHide: true, encoding: 'utf8', timeout: 60000 });
  if (!fs.existsSync(path.join(gecici, 'sonuc.json'))) throw new Error(`Simge çizilemedi: ${s.stderr}`);
  const { simgeler, yan } = JSON.parse(fs.readFileSync(path.join(gecici, 'sonuc.json'), 'utf8'));
  fs.writeFileSync(path.join(kok, 'paket/resona.ico'), ico(simgeler));
  fs.writeFileSync(path.join(kok, 'paket/yan.bmp'), bmp(YAN.en, YAN.boy, yan));
  if (process.argv[2]) for (const x of simgeler) fs.writeFileSync(path.join(process.argv[2], `resona-${x.n}.png`), Buffer.from(x.png));
  console.log(`resona.ico: ${BOYLAR.join(', ')} piksel`);
} finally { fs.rmSync(gecici, { recursive: true, force: true, maxRetries: 5 }); }
