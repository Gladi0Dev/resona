import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { bekle, Uygulama } from './ana-ortak.mjs';

export const O = 48000;
export const ff = (...a) => { const s = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { encoding: 'utf8', windowsHide: true }); if (s.status !== 0) throw new Error(s.stderr || String(s.error)); };
export const sha = d => createHash('sha256').update(fs.readFileSync(d)).digest('hex');
export const siraya = a => [...a].sort((x, y) => x - y);
export const yuzde = (a, y) => { const s = siraya(a); return s[Math.min(s.length - 1, Math.floor(s.length * y))]; };

export function filmUret(k, { hiz = '25', sure = 16, bipler = [1.5, 5.25, 9.5, 13], boy = '1280x720', ad = 'film' } = {}) {
  const acik = bipler.map(b => `between(t,${b},${b + 0.04 - 1e-6})`).join('+'), wav = path.join(k, `${ad}.wav`), mp4 = path.join(k, `${ad}.mp4`);
  ff('-f', 'lavfi', '-i', `aevalsrc='0.5*sin(2*PI*1000*t)*(${acik})':s=${O}:d=${sure}`, '-c:a', 'pcm_f32le', wav);
  ff('-f', 'lavfi', '-i', `testsrc=size=${boy}:rate=${hiz}:duration=${sure}`, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-g', '50', '-c:a', 'aac', '-b:a', '192k', '-shortest', mp4);
  return { mp4, wav, bipler };
}
const srtZaman = sn => { const ms = Math.round(sn * 1000), i = (n, b = 2) => String(n).padStart(b, '0'); return `${i(Math.floor(ms / 3600000))}:${i(Math.floor(ms / 60000) % 60)}:${i(Math.floor(ms / 1000) % 60)},${i(ms % 1000, 3)}`; };
export function srtUret(k, satirlar, ad = 'film') { const y = path.join(k, `${ad}.srt`); fs.writeFileSync(y, satirlar.map(([b, s, m], i) => `${i + 1}\r\n${srtZaman(b)} --> ${srtZaman(s)}\r\n${m}\r\n`).join('\r\n')); return y; }

export function kayma(v, beklenen, kaynak, kaynakYer, aralik = 600) {
  const n = 1920; let en = -Infinity, d = NaN, ev = 0;
  for (let i = 0; i < n; i++) ev += kaynak[kaynakYer + i] ** 2;
  for (let x = -aralik; x <= aralik; x++) { let t = 0; for (let i = 0; i < n; i++) t += kaynak[kaynakYer + i] * (v[beklenen + x + i] ?? 0); if (t > en) { en = t; d = x; } }
  let vv = 0; for (let i = 0; i < n; i++) vv += (v[beklenen + d + i] ?? 0) ** 2;
  return { kayma: d, guc: en / Math.sqrt(ev * vv) };
}
export function sayac(v) { let kopuk = 0; const s = i => Math.round(v[i] * 8388608); for (let i = 1; i < v.length; i++) if (((s(i) - s(i - 1)) & 0x7fffff) !== 1) kopuk++; return { ilk: s(0), kopuk }; }
export const satirlar = d => fs.readFileSync(d, 'utf8').split('\n').filter(Boolean).flatMap(s => { try { return [JSON.parse(s.slice(9))]; } catch { return []; } });

export class Kullanici extends Uygulama {
  static async ac(k, secenek = {}) {
    const u = await Uygulama.ac(k, secenek);
    Object.setPrototypeOf(u, Kullanici.prototype);
    await u.cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
    await u.cdp('Emulation.setDeviceMetricsOverride', { width: secenek.en ?? 1920, height: secenek.boy ?? 1080, deviceScaleFactor: 1, mobile: false });
    await bekle(100);
    return u;
  }
  async nokta(sec, ms = 8000) {
    const ara = sec instanceof RegExp ? `[...document.querySelectorAll('button')].filter(b => ${sec}.test(b.getAttribute('aria-label') ?? '') || ${sec}.test(b.textContent))` : `[...document.querySelectorAll(${JSON.stringify(sec)})]`;
    const y = `(() => { const l = ${ara}; let n = 'yok'; for (const e of l) { if (e.disabled) { n = 'kapalı'; continue; } e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); if (!r.width || !r.height) { n = 'görünmüyor'; continue; } const x = r.x + r.width / 2, y = r.y + r.height / 2, u = document.elementFromPoint(x, y); if (!u || !(e.contains(u) || u.contains(e) && u.tagName === 'LABEL')) { n = 'üstü örtülü: ' + (u?.className || u?.tagName); continue; } return { x, y }; } return n; })()`;
    for (const s = Date.now(); ;) { const n = await this.js(y); if (typeof n === 'object') return n; if (Date.now() - s > ms) throw new Error(`Basılamıyor: ${sec} (${n})`); await bekle(40); }
  }
  fare(type, x, y, ek = {}) { return this.cdp('Input.dispatchMouseEvent', { type, x, y, button: 'none', buttons: 0, ...ek }); }
  async tiklaYer(x, y, modifiers = 0) { const b = { button: 'left', clickCount: 1, modifiers }; await this.fare('mouseMoved', x, y, { modifiers }); await this.fare('mousePressed', x, y, { ...b, buttons: 1 }); await bekle(30); await this.fare('mouseReleased', x, y, b); await bekle(30); }
  async tikla(sec, ms) { const n = await this.nokta(sec, ms); await this.tiklaYer(n.x, n.y); return n; }
  async surukle(x0, y0, x1, y1, adim = 12, modifiers = 0) {
    await this.fare('mouseMoved', x0, y0); await this.fare('mousePressed', x0, y0, { button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= adim; i++) { await this.fare('mouseMoved', x0 + (x1 - x0) * i / adim, y0 + (y1 - y0) * i / adim, { button: 'left', buttons: 1, modifiers }); await bekle(12); }
    await this.fare('mouseReleased', x1, y1, { button: 'left', clickCount: 1, modifiers }); await bekle(60);
  }
  async tus(t) {
    const p = t.split('+'), ad = p.pop(), m = p.reduce((n, x) => n | { alt: 1, ctrl: 2, shift: 8 }[x], 0);
    const [key, code, vk] = { Space: [' ', 'Space', 32], Delete: ['Delete', 'Delete', 46], Enter: ['Enter', 'Enter', 13], ArrowUp: ['ArrowUp', 'ArrowUp', 38], ArrowDown: ['ArrowDown', 'ArrowDown', 40], ArrowLeft: ['ArrowLeft', 'ArrowLeft', 37], ArrowRight: ['ArrowRight', 'ArrowRight', 39], Escape: ['Escape', 'Escape', 27], Home: ['Home', 'Home', 36] }[ad] ?? [ad, `Key${ad.toUpperCase()}`, ad.toUpperCase().charCodeAt(0)];
    const o = { key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: m };
    await this.cdp('Input.dispatchKeyEvent', { type: m & 2 || key.length > 1 ? 'rawKeyDown' : 'keyDown', ...(m & 2 || key.length > 1 ? {} : { text: key }), ...o }); await bekle(20);
    await this.cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...o }); await bekle(40);
  }
  async yaz(metin) { for (const c of metin) await this.cdp('Input.insertText', { text: c }); await bekle(30); }
  async kutu(sec) { const r = await this.js(`(() => { const r = document.querySelector(${JSON.stringify(sec)})?.getBoundingClientRect(); return r && { x: r.x, y: r.y, en: r.width, boy: r.height, ox: r.x + r.width / 2, oy: r.y + r.height / 2 }; })()`); if (!r) throw new Error(`Ekranda yok: ${sec}`); return r; }
  async dosyaBirak(yol, x, y) { const data = { items: [], files: [yol], dragOperationsMask: 1 }; for (const type of ['dragEnter', 'dragOver', 'dragOver', 'drop']) { await this.cdp('Input.dispatchDragEvent', { type, x, y, data }); await bekle(40); } }
  sec(yol) { fs.writeFileSync(this.dosyaKancasi, yol); }
  async p() { return (await this.durum()).proje; }
  async projede(f, ad, ms = 20000) { for (const s = Date.now(); ;) { const p = (await this.durum())?.proje; if (p && f(p)) return p; if (Date.now() - s > ms) throw new Error(`Beklenen olmadı: ${ad}\n${this.cikti.slice(-1500)}`); await bekle(40); } }
  async kaydet(ms, { basla = () => this.tikla('.kayitD'), dur = () => this.tikla('.kayitD') } = {}) {
    const once = (await this.p()).alimlar.length;
    await basla();
    await this.kadar('document.querySelector(".kayitYazi b")?.textContent === "KAYIT"', 15000);
    await bekle(ms);
    const durma = Date.now(); await dur();
    const p = await this.projede(q => q.alimlar.length === once + 1, 'tekrar eklenmesi');
    await this.kadar('!document.querySelector(".kayitYazi")');
    return { p, alim: p.alimlar.at(-1), durma };
  }
  klasoru() { return path.join(this.k, 'projeler', fs.readdirSync(path.join(this.k, 'projeler'))[0]); }
  async cizelge() {
    await this.tikla('[aria-label="Hepsini göster"]'); await bekle(120);
    const r = await this.js('(() => { const r = document.querySelector(".cizAlan").getBoundingClientRect(); return { x: r.x, y: r.y, en: r.width }; })()'), p = await this.p();
    const uz = Math.max(...p.klipler.map(k => k.bas + k.uzunluk), ...p.videolar.filter(v => v.goster).map(v => v.bas + v.uzunluk), ...p.replikler.map(q => q.cikis)), sik = Math.max(uz * 1.02, p.oran * 10) / r.en;
    return { sik, x: t => r.x + t / sik, cetvel: r.y + 14, y: k => r.y + 28 + (p.izler.findIndex(z => z.id === k.iz) + 0.6) * 88 };
  }
}
export function parcalar(pid) {
  const s = spawnSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "ParentProcessId=${pid}" | Select-Object ProcessId,Name,CommandLine | ConvertTo-Json -Compress`], { encoding: 'utf8', windowsHide: true }).stdout, l = [JSON.parse(s)].flat();
  const bul = f => l.find(f)?.ProcessId;
  return { arayuz: bul(x => /--type=renderer/.test(x.CommandLine)), motor: bul(x => /node\.mojom\.NodeService/.test(x.CommandLine)), aygit: bul(x => x.Name === 'resona-aygit.exe') };
}
