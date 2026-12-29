import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Kimlik, Klip, Medya, Proje } from '../../src/ortak/proje.ts';
import type { Islem } from '../../src/ortak/sozlesme.ts';
import * as I from '../../src/cekirdek/islemler.ts';
import { ornekKodla, wavBasligiYaz, DEPO_BAYT, type Depo } from '../../src/cekirdek/wav.ts';

export type Rast = () => number;
export function rast(tohum: number): Rast { return () => { tohum = (tohum + 0x6d2b79f5) | 0; let t = Math.imul(tohum ^ (tohum >>> 15), 1 | tohum); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; }; }
export const tam = (r: Rast, a: number, b: number): number => a + Math.floor(r() * (b - a + 1));
export const sec = <T>(r: Rast, l: readonly T[]): T => l[Math.floor(r() * l.length)]!;
export const yeni = (): Kimlik => crypto.randomUUID();
export const ozet = (b: Uint8Array | string): string => createHash('sha256').update(b).digest('hex');

export function gecici(ad: string): string {
  const kok = process.env['RESONA_SINAMA'] ?? path.join(os.tmpdir(), 'resona-sinama');
  fs.mkdirSync(kok, { recursive: true });
  return fs.mkdtempSync(path.join(kok, `${ad}-`));
}
export function temizle(yol: string): void {
  const ac = (y: string): void => { for (const e of fs.readdirSync(y, { withFileTypes: true })) { const t = path.join(y, e.name); if (e.isDirectory()) ac(t); else fs.chmodSync(t, 0o666); } };
  ac(yol); fs.rmSync(yol, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

export function sesMedyasi(kare: number, oran = 48000, kanal = 1, tur: Medya['tur'] = 'kayit', depo: Depo = 'f32'): Medya {
  const id = yeni();
  return { id, ad: `ses ${id.slice(0, 4)}`, konum: { tur: 'proje', yol: `medya/kayit/${id}.wav` }, boy: 104 + kare * kanal * DEPO_BAYT[depo], sha256: null, tur, ses: { oran, kanal, ornekSayisi: kare, depo } };
}
export function wavYap(x: Float32Array, oran: number, kanal: number, depo: Depo): Uint8Array {
  const b = wavBasligiYaz({ oran, kanal, depo, kare: x.length / kanal }), v = x.length * DEPO_BAYT[depo], c = new Uint8Array(b.length + v + v % 2);
  c.set(b); ornekKodla(x, depo, c.subarray(b.length, b.length + v));
  return c;
}
const klipler = (r: Rast, p: Proje, enCok = 4): Klip[] => p.klipler.length ? Array.from({ length: tam(r, 1, enCok) }, () => sec(r, p.klipler)) : [];
const db = (r: Rast): number | '-inf' => r() < 0.1 ? '-inf' : Math.round((r() * 60 - 48) * 10) / 10;

export function rastgeleIslem(r: Rast, p: Proje, medya?: () => Medya): Islem | null {
  const k = p.klipler.length ? sec(r, p.klipler) : undefined, z = sec(r, p.izler), rep = p.replikler.length ? sec(r, p.replikler) : undefined;
  const ids = klipler(r, p).map(x => x.id), kayit = (): Medya => medya?.() ?? sesMedyasi(tam(r, 100, 200_000), sec(r, [44100, 48000, 96000]), tam(r, 1, 2));
  switch (tam(r, 0, 27)) {
    case 0: case 1: case 2: return k ? I.klipTasi(p, ids, tam(r, -100_000, 100_000), r() < 0.3 ? sec(r, p.izler).id : undefined) : null;
    case 3: case 4: return k ? I.klipKirp(p, k.id, r() < 0.5 ? 'bas' : 'son', k.bas + tam(r, -1000, k.uzunluk + 1000)) : null;
    case 5: case 6: return k ? I.klipBol(p, [k.id, ...ids], k.bas + tam(r, 1, Math.max(1, k.uzunluk - 1))) : null;
    case 7: return p.klipler.length > 5 ? I.klipSil(p, ids) : null;
    case 8: return I.klipKazanc(p, ids, db(r));
    case 9: case 10: return k ? I.klipFade(p, k.id, r() < 0.5 ? 'giris' : 'cikis', tam(r, 0, k.uzunluk)) : null;
    case 11: return I.izDegistir(p, z.id, { kazanc: db(r), pan: Math.round((r() * 2 - 1) * 100) / 100 }, 'İz düzeyi');
    case 12: return I.izDegistir(p, r() < 0.2 ? p.master.id : z.id, sec(r, [{ sustur: !z.sustur }, { solo: !z.solo }, { ad: `İz ${tam(r, 1, 99)} ğüşiöç` }]), 'İz');
    case 13: return p.izler.length < 30 ? I.izEkle(p, `İz ${p.izler.length}`) : null;
    case 14: return p.izler.length > 5 && r() < 0.3 ? I.izSil(p, z.id) : null;
    case 15: return rep ? I.replikDegistir(p, rep.id, sec(r, [{ metin: `söz ${tam(r, 1, 1e6)}` }, { giris: rep.giris - 10, cikis: rep.cikis + 10 }, { durum: 'onaylandi' as const }, { yenidenNedeni: 'gürültü' }])) : null;
    case 16: { const b = tam(r, 0, 5_000_000); return p.replikler.length < 200 ? I.replikEkle(p, { giris: b, cikis: b + tam(r, 100, 200_000), metin: 'ek' }) : null; }
    case 17: return p.replikler.length > 5 ? I.replikSil(p, [rep!.id]) : null;
    case 18: return p.replikler.length < 100 ? I.srtEkle(p, Array.from({ length: tam(r, 1, 12) }, (_, i) => ({ no: i + 1, basMs: tam(r, 0, 100_000), sonMs: 200_000, metin: `satır ${i}`, konusan: sec(r, [null, 'Ayşe', 'AYŞE', 'Mehmet']) }))) : null;
    case 19: case 20: { if (p.medya.length > 1500) return null; const m = kayit(), b = I.belgeKur(m); return I.alimYerlestir(p, { medya: m, belge: b, alim: I.alimKur(m, b, { gecikme: tam(r, 0, 50) }), replik: r() < 0.8 && rep ? rep.id : null, konum: (rep?.giris ?? 1000) + tam(r, -5000, 5000), iz: r() < 0.3 ? sec(r, p.izler).id : null }); }
    case 21: { const a = p.alimlar.length ? sec(r, p.alimlar) : undefined; return a?.replik ? I.alimSec(p, a.replik, a.id) : null; }
    case 22: { if (p.medya.length > 1500) return null; const m = kayit(); return I.sesEkle(p, m, I.belgeKur(m), sec(r, ['Özgün ses', 'Müzik']), sec(r, ['kilavuz', 'muzik']), tam(r, 0, 1_000_000)); }
    case 23: return k && p.izler.length < 60 ? I.klipTasiYeniIze(p, ids, tam(r, -100_000, 100_000)) : null;
    case 24: case 25: { const l = I.sahipsizAlimlar(p); return l.length && rep ? I.alimBagla(p, sec(r, l).id, rep.id) : null; }
    case 26: { const l = p.replikler.filter(x => x.altyazi || x.metin).slice(0, 20); return l.length ? I.srtEkle(p, l.map((x, i) => { const kay = r() < 0.3 ? tam(r, 1, 3000) : 0, bas = Math.max(0, Math.round(x.giris / 48)) + kay; return { no: i + 1, basMs: bas, sonMs: bas + 1000, metin: r() < 0.3 ? `değişen ${i}` : x.metin, konusan: null }; })) : null; }
    case 27: return rep ? I.replikKisi(p, rep.id, sec(r, ['Ayşe', 'Mehmet', 'Zeynep', `Kişi ${tam(r, 1, 30)}`])) : null;
    default: { if (p.videolar.length > 5) return null; const m: Medya = { ...sesMedyasi(1), tur: 'video', video: { en: 1920, boy: 1080, hiz: sec(r, [{ pay: 24000, payda: 1001 }, { pay: 25, payda: 1 }]), kareSayisi: 100 } }; delete m.ses; return I.videoEkle(p, m, tam(r, 1, 1e7)); }
  }
}
export const kaliciyla = (p: Proje, i: Islem): Proje => I.uygula(p, { ad: '', geri: [], ileri: [], kalici: i.kalici }, 'ileri');
