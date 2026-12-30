import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Depo } from '../../src/cekirdek/depo.ts';
import { alimKur, alimYerlestir, belgeKur, sesEkle, srtEkle, videoEkle } from '../../src/cekirdek/islemler.ts';
import { srtOku } from '../../src/cekirdek/srt.ts';
import { DEPO_BAYT, ornekKodla, wavBasligiYaz } from '../../src/cekirdek/wav.ts';
import { crcSatiri } from '../../src/cekirdek/wavDosya.ts';

export const O = 48000;
const ff = (...a) => { const s = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { encoding: 'utf8', windowsHide: true }); if (s.status !== 0) throw new Error(s.stderr || String(s.error)); };
const zaman = ms => { const i = (n, b = 2) => String(n).padStart(b, '0'); return `${i(Math.floor(ms / 3600000))}:${i(Math.floor(ms / 60000) % 60)}:${i(Math.floor(ms / 1000) % 60)},${i(ms % 1000, 3)}`; };

export function konusma(kare, kanal, tohum, guc = 0.3) {
  const v = new Float32Array(kare * kanal), f0 = 95 + tohum * 37 % 140;
  let s = tohum * 7919 + 1 | 0, faz = 0, r1 = 0, r2 = 0;
  for (let n = 0; n < kare; n++) {
    const t = n / O; s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    faz += f0 * (1 + 0.06 * Math.sin(5 * t + tohum)) / O; faz -= Math.floor(faz);
    const hece = Math.max(0, Math.sin(2 * Math.PI * 3.1 * t + tohum)) * (Math.sin(2 * Math.PI * 0.27 * t + tohum) > -0.6 ? 1 : 0), g = (faz < 0.08 ? 1 : -0.08) + (s / 2147483648) * 0.08;
    const y = g + 1.86 * r1 - 0.9 * r2; r2 = r1; r1 = y;
    const x = guc * hece * y * 0.12 + (s / 2147483648) * 0.0006;
    for (let k = 0; k < kanal; k++) v[n * kanal + k] = k ? x * 0.8 : x;
  }
  return v;
}
export function wavYaz(yol, kanal, depo, kare, blok, oran = O) {
  const fd = fs.openSync(yol, 'w'), bas = wavBasligiYaz({ oran, kanal, kare, depo });
  let yer = 0;
  const yaz = b => { for (let o = 0; o < b.length;) o += fs.writeSync(fd, b, o, b.length - o, yer + o); yer += b.length; };
  yaz(bas);
  for (let n = 0; n < kare;) { const v = blok(n), m = Math.min(kare - n, v.length / kanal), c = new Uint8Array(m * kanal * DEPO_BAYT[depo]); ornekKodla(v.subarray(0, m * kanal), depo, c); yaz(c); n += m; }
  if (yer % 2) yaz(new Uint8Array(1));
  fs.closeSync(fd);
  return yer;
}
export function uzunVideo(yol, sn, { boy = '1280x720', hiz = 25 } = {}) {
  const parca = `${yol}.parca.mp4`, bir = Math.min(sn, 20);
  ff('-f', 'lavfi', '-i', `testsrc2=size=${boy}:rate=${hiz}:duration=${bir}`, '-f', 'lavfi', '-i', `aevalsrc=0.1*sin(2*PI*330*t)*between(mod(t\\,2)\\,0\\,0.5):s=${O}:d=${bir}`, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '32', '-pix_fmt', 'yuv420p', '-g', '50', '-c:a', 'aac', '-b:a', '128k', parca);
  ff('-stream_loop', String(Math.ceil(sn / bir) - 1), '-i', parca, '-c', 'copy', '-t', String(sn), '-movflags', '+faststart', yol);
  fs.rmSync(parca);
}
export function uzunSrt(yol, replik, sn, kisi) {
  const adim = sn * 1000 / replik, l = [];
  for (let i = 0; i < replik; i++) { const bas = Math.round(i * adim + 400), son = Math.round(bas + Math.min(adim * 0.75, 2000 + i * 677 % 2500)); l.push(`${i + 1}\n${zaman(bas)} --> ${zaman(son)}\nKişi ${String(i % kisi + 1).padStart(2, '0')}: Bu, uzun projenin ${i + 1}. repliği.\n`); }
  fs.writeFileSync(yol, l.join('\n'));
  return yol;
}

export function uzunProje(klasor, { sn = 3600, replik = 600, kisi = 23, video = true, muzik = true, gecmis = 0 } = {}) {
  const d = Depo.olustur(klasor, path.basename(klasor), O), uy = i => { if (!i) throw new Error('uzun proje kurulamadı'); d.uygula(i); }, y = g => path.join(klasor, ...g.split('/'));
  const medya = (ad, tur, goreli, kanal, depo, kare, boy, ek = {}) => ({ id: path.basename(goreli).slice(0, 36), ad, konum: { tur: 'proje', yol: goreli }, boy, sha256: null, tur, ses: { oran: O, kanal, ornekSayisi: kare, depo }, ...ek });
  try {
    if (video) {
      const g = `medya/video/${randomUUID()}.mp4`; uzunVideo(y(g), sn);
      const v = { id: path.basename(g).slice(0, 36), ad: 'uzun', konum: { tur: 'proje', yol: g }, boy: fs.statSync(y(g)).size, sha256: null, tur: 'video', video: { en: 1280, boy: 720, hiz: { pay: 25, payda: 1 }, kareSayisi: sn * 25 } };
      uy(videoEkle(d.proje, v, sn * O));
      const s = `medya/islenmis/${randomUUID()}.wav`, b = konusma(O * 7, 2, 3, 0.1), m = medya('uzun', 'acilmis', s, 2, 'f32', sn * O, wavYaz(y(s), 2, 'f32', sn * O, () => b), { uretim: { islem: 'sesAc', kaynaklar: [v.id], param: {} } });
      uy(sesEkle(d.proje, m, belgeKur(m), 'Özgün ses', 'kilavuz', 0));
    }
    if (muzik) { const g = `medya/ice-alinan/${randomUUID()}.wav`, b = konusma(O * 11, 2, 9, 0.12), m = medya('Müzik', 'iceAlinan', g, 2, 's24', sn * O, wavYaz(y(g), 2, 's24', sn * O, () => b)); uy(sesEkle(d.proje, m, belgeKur(m), 'Müzik', 'muzik', 0)); }
    const srt = path.join(klasor, 'medya/altyazi/uzun.srt'); uzunSrt(srt, replik, sn, kisi);
    uy(srtEkle(d.proje, srtOku(fs.readFileSync(srt)).satirlar));
    const l = d.proje.replikler;
    for (const [i, r] of l.entries()) {
      const id = randomUUID(), kanal = i % kisi % 4 === 3 ? 2 : 1, on = O / 2, kare = r.cikis - r.giris + O, v = konusma(kare, kanal, i % kisi * 100 + i % 5 + 1), g = `medya/kayit/${id}.wav`;
      const boy = wavYaz(y(g), kanal, 'f32', kare, () => v), sha256 = createHash('sha256').update(fs.readFileSync(y(g))).digest('hex'), veriBas = wavBasligiYaz({ oran: O, kanal, kare, depo: 'f32' }).length, blok = 4800 * 4 * kanal, bayt = kare * 4 * kanal, saat = new Date(1.8e12 + i * 1000).toISOString();
      let gunluk = crcSatiri({ tur: 'basla', kayit: id, oran: O, kanal, depo: 'f32', veriBas, basKare: 0 });
      for (let n = 0; n < bayt; n += blok) gunluk += crcSatiri({ tur: 'blok', bas: n, bayt: Math.min(blok, bayt - n), crc: '00000000', tepe: 0.5 });
      fs.writeFileSync(y(g).replace(/wav$/, 'gunluk.jsonl'), gunluk + crcSatiri({ tur: 'bitti', kare, sha256 }));
      fs.writeFileSync(y(g).replace(/wav$/, 'niyet.jsonl'), crcSatiri({ tur: 'niyet', kayit: id, proje: d.proje.id, replik: r.id, iz: null, konum: r.giris, oran: O, zaman: saat }) + crcSatiri({ tur: 'basladi', duyulan: r.giris - on, oran: O, kanal }));
      fs.chmodSync(y(g), 0o444);
      const m = { ...medya(`Replik ${r.no}`, 'kayit', g, kanal, 'f32', kare, boy, { kayit: { zaman: saat, olculenOran: null, bosluklar: [], yarim: false } }), sha256 }, b = belgeKur(m);
      uy(alimYerlestir(d.proje, { medya: m, belge: b, alim: alimKur(m, b), replik: r.id, konum: Math.max(0, r.giris - on) }));
    }
    for (let i = 0; i < gecmis; i++) { const z = d.proje.izler[2 + i % 20]; d.uygula({ ad: 'İz ses düzeyi', geri: [], ileri: [{ tablo: 'izler', id: z.id, alan: 'kazanc', deger: -1 - i % 9 }] }); }
    return d.proje;
  } finally { d.kapat(); }
}
export function klasorSil(k) { try { for (const e of fs.readdirSync(k, { recursive: true, withFileTypes: true })) if (e.isFile()) try { fs.chmodSync(path.join(e.parentPath, e.name), 0o666); } catch { } fs.rmSync(k, { recursive: true, force: true }); } catch (e) { console.error('Geçici klasör silinemedi:', e.code); } }
export function boyu(k) { let n = 0; for (const e of fs.readdirSync(k, { recursive: true, withFileTypes: true })) if (e.isFile()) n += fs.statSync(path.join(e.parentPath, e.name)).size; return n; }
