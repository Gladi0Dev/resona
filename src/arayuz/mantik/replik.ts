import type { Alim, Iz, Karakter, Kimlik, Klip, Proje, Replik, Video } from '../../ortak/proje.ts';
import type { Islem } from '../../ortak/sozlesme.ts';
import { islemKur, kayitIzi, metinsizMi, replikAdi as cekirdekAdi, replikDegistir, ozgunSes, replikKisi, replikKlipleri, uygula, videodanKayma } from '../../cekirdek/islemler.ts';

const TAMAM: ReadonlySet<Replik['durum']> = new Set(['kaydedildi', 'secildi', 'onaylandi', 'mikste', 'bitti']);
export const tamamMi = (r: Replik): boolean => TAMAM.has(r.durum);
export const sayilir = (r: Replik): boolean => r.durum !== 'gereksiz';

export const sirali = (p: Proje): Replik[] => [...p.replikler].sort((a, b) => a.giris - b.giris || a.no - b.no);
export function ilerleme(l: Replik[]): { tamam: number; toplam: number } {
  const s = l.filter(sayilir);
  return { tamam: s.filter(tamamMi).length, toplam: s.length };
}
export function eksikReplikler(p: Proje): { sessiz: number; sesli: number } {
  const solo = p.izler.some(z => z.solo), ozgun = new Set(ozgunSes(p)?.klipler.map(k => k.id)), metinli = new Set(p.replikler.filter(r => !metinsizMi(r)).map(r => r.id)), baskasi = new Set(p.alimlar.filter(a => a.replik !== null && metinli.has(a.replik)).map(a => a.belge));
  const duyulan = new Set(p.izler.filter(z => z.rol !== 'kilavuz' && !z.sustur && z.kazanc !== '-inf' && (!solo || z.solo)).map(z => z.id));
  const l = p.klipler.filter(k => duyulan.has(k.iz) && !k.sustur && k.kazanc !== '-inf' && !ozgun.has(k.id) && k.kaynak.tur === 'belge' && !baskasi.has(k.kaynak.belge)).sort((a, b) => a.bas - b.bas);
  const dolu = (r: Replik): boolean => { let son = r.giris, n = 0; for (const k of l) { const a = Math.max(son, k.bas), b = Math.min(r.cikis, k.bas + k.uzunluk); if (b > a) { n += b - a; son = b; } } return n * 2 >= r.cikis - r.giris; };
  const eksik = p.replikler.filter(r => sayilir(r) && !tamamMi(r)), sesli = eksik.filter(dolu).length;
  return { sessiz: eksik.length - sesli, sesli };
}
export function siradakiEksik(l: Replik[], secili: Kimlik | null): Replik | null {
  const i = l.findIndex(r => r.id === secili), eksik = (r: Replik): boolean => sayilir(r) && !tamamMi(r);
  return l.slice(i + 1).find(eksik) ?? l.slice(0, Math.max(0, i)).find(eksik) ?? null;
}
export function komsu(l: Replik[], secili: Kimlik | null, yon: 1 | -1): Replik | null {
  const i = l.findIndex(r => r.id === secili);
  return i < 0 ? (yon > 0 ? l[0] : l[l.length - 1]) ?? null : l[i + yon] ?? null;
}
export const karakteri = (p: Proje, r: Replik): Karakter | null => p.karakterler.find(k => k.id === r.karakter) ?? null;
export function replikAdi(p: Proje, r: Replik): string {
  if (metinsizMi(r)) return cekirdekAdi(p, r);
  const k = karakteri(p, r);
  return k ? `${r.no} · ${k.ad}` : String(r.no);
}
export const alimlari = (p: Proje, r: Replik): Alim[] => p.alimlar.filter(a => a.replik === r.id && !a.copte);
export const repligiCalan = (p: Proje, r: Replik): Klip | null => replikKlipleri(p, r.id)[0] ?? null;
export function kullanilan(p: Proje, r: Replik): Kimlik | null {
  const k = repligiCalan(p, r);
  if (k?.kaynak.tur === 'belge') { const b = k.kaynak.belge; return p.alimlar.find(a => a.replik === r.id && a.belge === b)?.id ?? null; }
  return k ? r.comp[0]?.alim ?? null : null;
}
export function klipAlimi(p: Proje, k: Klip): { alim: Alim | null; replik: Replik | null } {
  const kay = k.kaynak, alim = kay.tur === 'belge' ? p.alimlar.find(a => a.belge === kay.belge) ?? null : null;
  const rid = kay.tur === 'comp' ? kay.replik : alim?.replik ?? null;
  return { alim, replik: rid ? p.replikler.find(r => r.id === rid) ?? null : null };
}
export interface Hedef { replik: Replik | null; iz: Iz | null; izAdi: string }
export function hedefBul(p: Proje, replik: Kimlik | null, kayitIz_: Kimlik | null): Hedef {
  const r = p.replikler.find(x => x.id === replik) ?? null, h = kayitIzi(p, r?.id ?? null, kayitIz_);
  return { replik: r, iz: h.yeni ? null : h.iz, izAdi: h.iz.ad };
}
export const imlectenHedef = (p: Proje, replik: Kimlik | null, kayitIz_: Kimlik | null): Hedef => hedefBul(p, null, kayitIz_ ?? hedefBul(p, replik, null).iz?.id ?? null);
export function replikYaz(p: Proje, id: Kimlik, metin: string, kisi: string): Islem | null {
  const k = replikKisi(p, id, kisi.slice(0, 80)), ara = k ? uygula(p, k, 'ileri') : p, m = metin.trim(), y = m === ara.replikler.find(r => r.id === id)?.metin ? null : replikDegistir(ara, id, { metin: m });
  return k && y ? islemKur(p, 'Repliği yaz', [...k.ileri, ...y.ileri]) : k ?? y;
}
export const videoKaymasi = (p: Proje): { klip: Klip; fark: number }[] =>
  p.klipler.flatMap(klip => { const fark = videodanKayma(p, klip); return fark !== null && Math.abs(fark) >= p.oran / 1000 ? [{ klip, fark }] : []; });
export const altyazisi = (p: Proje, konum: number): string => p.replikler.filter(r => konum >= r.giris && konum < r.cikis && r.metin).sort((a, b) => a.giris - b.giris || a.no - b.no).map(r => r.metin).join('\n');
export const etkinVideo = (p: Proje): Video | null => p.videolar.find(v => v.goster) ?? null;
export const projeUzunlugu = (p: Proje): number => {
  let u = 0;
  for (const k of p.klipler) u = Math.max(u, k.bas + k.uzunluk);
  const v = etkinVideo(p);
  if (v) u = Math.max(u, v.bas + v.uzunluk);
  for (const r of p.replikler) u = Math.max(u, r.cikis);
  return u;
};
export const aktarUzunlugu = (p: Proje): number => Math.max(0, ...p.klipler.map(k => k.bas + k.uzunluk), ...p.videolar.filter(v => v.goster).map(v => v.bas + v.uzunluk));
export const imlecSiniri = (p: Proje): number => Math.round(Math.max(projeUzunlugu(p) * 1.1, p.oran * (p.videolar.some(v => v.goster) ? 10 : 14400)));
