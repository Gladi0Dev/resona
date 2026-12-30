import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const UYG = process.env.RESONA_UYG ?? KOK;
const electron = createRequire(import.meta.url)('electron');
export const PAKET = process.env.RESONA_PAKET ? path.resolve(process.env.RESONA_PAKET) : null;
export const GECICI = process.env.RESONA_GECICI ?? path.join(os.tmpdir(), 'resona-sinama');
export const bekle = ms => new Promise(c => setTimeout(c, ms));
export const YEREL = path.join(process.env.RESONA_UYG ?? KOK, 'dist/yerel/resona-aygit.exe');
export const JS_AYGIT = path.join(KOK, 'test/surec/sahte-aygit.mjs');

export function klasorAc(ad) { fs.mkdirSync(GECICI, { recursive: true }); return fs.mkdtempSync(path.join(GECICI, `${ad}-`)); }

let gecen = 0, kalan = 0;
export function denet(ad, kosul, ayrinti = '') { if (kosul) { gecen++; console.log(`  tamam  ${ad}${ayrinti ? ` (${ayrinti})` : ''}`); } else { kalan++; console.log(`  HATA   ${ad} ${ayrinti}`); } }
export function bitir() { console.log(`${gecen} geçti, ${kalan} kaldı`); process.exitCode = kalan ? 1 : 0; }

export class Uygulama {
  static async ac(k, { aygit = JS_AYGIT, ortam = {}, arg = [] } = {}) {
    const u = new Uygulama();
    u.k = k; u.cikti = '';
    fs.mkdirSync(path.join(k, 'veri'), { recursive: true });
    u.dosyaKancasi = path.join(k, 'sec.txt'); u.kaydetKancasi = path.join(k, 'kaydet.txt'); u.soruKancasi = path.join(k, 'soru.txt');
    const env = { ...process.env, RESONA_KLASOR: path.join(k, 'projeler'), RESONA_VERI: path.join(k, 'veri'), RESONA_SAHTE: '1', RESONA_GIZLI: '1', RESONA_CDP: '1', RESONA_AYGIT: aygit, RESONA_NODE: process.execPath, RESONA_SINAMA_DOSYA: u.dosyaKancasi, RESONA_SINAMA_KAYDET: u.kaydetKancasi, RESONA_SINAMA_SORU: u.soruKancasi, ...ortam };
    delete env.ELECTRON_RUN_AS_NODE;
    if (PAKET && aygit === YEREL) delete env.RESONA_AYGIT;
    u.env = env;
    u.s = spawn(PAKET ?? electron, PAKET ? arg : [UYG, ...arg], { cwd: PAKET ? path.dirname(PAKET) : UYG, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const temizle = () => u.s.kill(); process.on('exit', temizle);
    u.cikis = new Promise(c => u.s.on('exit', kod => { u.oldu = true; process.off('exit', temizle); c(kod); }));
    const ws = await new Promise((c, r) => {
      const bak = d => { u.cikti += d; const m = /DevTools listening on (ws:\S+)/.exec(u.cikti); if (m) c(m[1]); };
      u.s.stderr.on('data', bak); u.s.stdout.on('data', bak);
      u.cikis.then(() => r(new Error('Electron açılmadı: ' + u.cikti)));
      setTimeout(() => r(new Error('Electron süresi doldu: ' + u.cikti)), 20000).unref();
    });
    const port = new URL(ws).port;
    let h;
    for (let i = 0; i < 200 && !h; i++) { h = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page' && x.url.startsWith('resona://uygulama')); if (!h) await bekle(50); }
    if (!h) throw new Error('Arayüz sayfası yok: ' + u.cikti);
    await u.bagla(h.webSocketDebuggerUrl);
    await u.cdp('Runtime.enable'); await u.cdp('Log.enable');
    for (let i = 0; ; i++) { try { if (await u.js('!!window.resona && document.readyState === "complete"')) break; } catch (e) { if (i > 200) throw e; } await bekle(30); }
    await u.js('window.__o = []; window.__cik = resona.dinle(o => { if (o.t !== "olcer" && o.t !== "miksOlcer") __o.push(o); else window.__olcer = o; }); true');
    return u;
  }
  bagla(adres) {
    return new Promise((c, r) => {
      this.w = new WebSocket(adres); this.no = 0; this.konsol = []; this.bekleyen = new Map(); this.w.onerror = r;
      this.w.onopen = () => c();
      this.w.onmessage = e => { const o = JSON.parse(e.data), b = this.bekleyen.get(o.id);
        if (o.method === 'Log.entryAdded' && o.params.entry.level === 'error') this.konsol.push(`${o.params.entry.text} ${o.params.entry.url ?? ''}`);
        if (o.method === 'Runtime.exceptionThrown') this.konsol.push(o.params.exceptionDetails.exception?.description ?? o.params.exceptionDetails.text);
        if (o.method === 'Runtime.consoleAPICalled' && o.params.type === 'error') this.konsol.push(o.params.args.map(a => a.value ?? a.description).join(' '));
        if (b) { this.bekleyen.delete(o.id); o.error ? b.r(new Error(o.error.message)) : b.c(o.result); } };
      this.w.onclose = () => { for (const b of this.bekleyen.values()) b.r(new Error('CDP kapandı')); };
    });
  }
  cdp(method, params = {}) { const id = ++this.no; return new Promise((c, r) => { this.bekleyen.set(id, { c, r }); this.w.send(JSON.stringify({ id, method, params })); }); }
  async js(ifade) {
    const y = await this.cdp('Runtime.evaluate', { expression: ifade, awaitPromise: true, returnByValue: true });
    if (y.exceptionDetails) throw new Error(y.exceptionDetails.exception?.description ?? y.exceptionDetails.text);
    return y.result.value;
  }
  async k_(ad, ...a) { return this.js(`resona.${ad}(${a.map(x => x === undefined ? 'undefined' : JSON.stringify(x)).join(',')})`); }
  async cagir(ad, ...a) { const y = await this.k_(ad, ...a); if (y && y.tamam === false) throw new Error(`${ad}: ${y.kod}: ${y.ileti}`); return y && 'deger' in y ? y.deger : y; }
  durum() { return this.js('(() => { const l = __o.filter(o => o.t === "durum"); return l.length ? l.at(-1).durum : null; })()'); }
  olaylar(t) { return this.js(`__o.filter(o => o.t === ${JSON.stringify(t)})`); }
  async kadar(ifade, ms = 15000) { const s = Date.now(); for (;;) { const v = await this.js(ifade); if (v) return v; if (Date.now() - s > ms) throw new Error(`süre doldu: ${ifade}\n${this.cikti.slice(-2000)}`); await bekle(25); } }
  hazir() { return this.kadar('(() => { const l = __o.filter(o => o.t === "ses"); return l.length && l.at(-1).ses.hazir; })()'); }
  async dosyaEkle(tur, yol) { fs.writeFileSync(this.dosyaKancasi, yol); return this.cagir('dosyaEkle', tur); }
  async birak(yol) {
    await this.js('(() => { const i = document.createElement("input"); i.type = "file"; i.id = "__f"; document.body.append(i); })()');
    const { root } = await this.cdp('DOM.getDocument'), { nodeId } = await this.cdp('DOM.querySelector', { nodeId: root.nodeId, selector: '#__f' });
    await this.cdp('DOM.setFileInputFiles', { nodeId, files: [yol] });
    const y = await this.js('resona.birakilan(document.getElementById("__f").files[0])');
    await this.js('document.getElementById("__f").remove()');
    return y;
  }
  async wavAl(bit, yol) {
    fs.writeFileSync(this.kaydetKancasi, yol);
    await this.js('__o = __o.filter(o => o.t !== "aktar"); true');
    await this.cagir('wavAktar', bit);
    const o = await this.kadar('__o.find(o => o.t === "aktar" && o.bitti)', 60000);
    if (!o.dosyaAdi) throw new Error(o.ileti);
    return o;
  }
  async resim(yol) { const r = await this.cdp('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(yol, Buffer.from(r.data, 'base64')); }
  async kapat(yol = 'carpi') {
    if (this.oldu) return;
    const t0 = Date.now(); let ileti = 'window.close', son = t0, islenen = 0, enUzun = 0;
    if (yol === 'carpi') ileti = await this.kapatIletisi(); else this.js('window.close()').catch(() => {});
    while (!this.oldu && islenen < 15000) { await Promise.race([this.cikis, bekle(100)]); const s = Date.now(), ara = s - son; son = s; enUzun = Math.max(enUzun, ara); islenen += Math.min(ara, 500); }
    if (!this.oldu) { console.log(await this.kapanmamaDokumu(ileti, Date.now() - t0, enUzun)); this.zorla = true; this.s.kill(); await this.cikis; }
    denet('program kendi kapanır', !this.zorla, `${Date.now() - t0} ms`);
  }
  async kapatIletisi() {
    const l = [];
    for (let i = 0; i < 3 && !this.oldu; i++) {
      const t0 = Date.now(), [kod, yazi] = await new Promise(c => { let y = ''; const p = spawn('taskkill', ['/PID', String(this.s.pid)], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); p.stdout.on('data', d => { y += d; }); p.stderr.on('data', d => { y += d; }); p.on('error', e => c([-1, e.message])); p.on('close', k => c([k, y.trim()])); });
      l.push(`taskkill ${kod}, ${Date.now() - t0} ms: ${yazi}`);
      if (kod === 0) break;
      await bekle(300);
    }
    return l.join(' | ');
  }
  async kapanmamaDokumu(ileti, ms, enUzun) {
    const sor = async (ad, is) => { const t0 = Date.now(), y = await Promise.race([is().then(v => `${v}`, e => e.message), bekle(3000).then(() => 'YANIT YOK')]); return `${ad}: ${y} (${Date.now() - t0} ms)`; }, asama = this.cikti.match(/Kapanış sürüyor: .*/g)?.at(-1);
    const surecler = () => new Promise(c => { let y = ''; const p = spawn('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter 'ParentProcessId=${this.s.pid} OR ProcessId=${this.s.pid}' | ForEach-Object { '{0} {1} {2} sn' -f $_.ProcessId, ([regex]::Match($_.CommandLine, '--(type|utility-sub-type)=\\S+').Value + ' ' + $_.Name), [math]::Round(($_.KernelModeTime + $_.UserModeTime) / 1e7, 1) }`], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); p.stdout.on('data', d => { y += d; }); p.on('error', e => c(e.message)); p.on('close', () => c(y.trim().replace(/\s*\n\s*/g, '; '))); });
    return ['--- program kapanmadı', `kapatma iletisi: ${ileti}`, asama ?? 'program kapanışa başladığını yazmadı: ileti ulaşmadı ya da ana süreç takılı', await sor('arayüz', () => this.js('document.readyState')), await sor('ana süreç', () => this.js('resona.surum()')),
      `sınama ${ms} ms bekledi, en uzun duraksama ${enUzun} ms`, `boş bellek ${(os.freemem() / 1e9).toFixed(1)} / ${(os.totalmem() / 1e9).toFixed(1)} GB`, await sor('süreçler', surecler), `çıktının sonu: ${this.cikti.slice(-1500)}`, '---'].join('\n  ');
  }
  async oldur() { this.s.kill('SIGKILL'); await this.cikis; }
}
export function wavOku(y) {
  const b = fs.readFileSync(y);
  let k = 12, f = null, d = null;
  while (k + 8 <= b.length && !(f && d)) { const ad = b.toString('latin1', k, k + 4), n = b.readUInt32LE(k + 4); if (ad === 'fmt ') f = { tur: b.readUInt16LE(k + 8), kanal: b.readUInt16LE(k + 10), oran: b.readUInt32LE(k + 12), bit: b.readUInt16LE(k + 22) }; if (ad === 'data') d = [k + 8, n]; k += 8 + n + n % 2; }
  const n = d[1] / (f.bit / 8), v = new Float32Array(n);
  for (let i = 0; i < n; i++) v[i] = f.bit === 32 ? b.readFloatLE(d[0] + i * 4) : f.bit === 24 ? b.readIntLE(d[0] + i * 3, 3) / 8388608 : b.readInt16LE(d[0] + i * 2) / 32768;
  return { ...f, kare: n / f.kanal, v, kanalAl: c => { const o = new Float32Array(n / f.kanal); for (let i = 0; i < o.length; i++) o[i] = v[i * f.kanal + c]; return o; } };
}
