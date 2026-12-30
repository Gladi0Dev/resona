import fs from 'node:fs';
import path from 'node:path';
import { projeDosyasiMi } from '../cekirdek/yol.ts';

const EN_UZUN = 32767, YEREL = /^[a-z]:\\[^\x00-\x1f<>:"/|?*]+$/i;

export function istenenDosya(degiskenler: readonly string[], klasor: string): string | null {
  const d = degiskenler.find(a => a !== '' && !a.startsWith('-'));
  return d === undefined || d.length > EN_UZUN || d.includes('\0') ? null : path.resolve(klasor, d);
}

const kisaAd = (dosya: string): string => { const ad = path.basename(dosya); return ad.length > 80 ? `${ad.slice(0, 80)}…` : ad; };
export function tekDosyaIletisi(dosya: string): string | null {
  if (!projeDosyasiMi(dosya) || fs.existsSync(path.join(path.dirname(dosya), 'nesil'))) return null;
  return `“${kisaAd(dosya)}” tek başına açılmaz. Kayıtlar projenin klasöründe durur; klasörün tamamını kopyalayıp içindeki dosyayı aç.`;
}

export function projeYeri(dosya: unknown): { klasor: string; ad: string } | { ileti: string } {
  if (typeof dosya !== 'string' || dosya.length > EN_UZUN) return { ileti: 'Bu dosya açılamıyor.' };
  if (/^\\\\[^?.\\]/.test(dosya)) return { ileti: 'Ağdaki proje çift tıklayınca açılmaz. Klasörünü bu bilgisayara kopyalayıp oradan aç.' };
  if (!YEREL.test(dosya)) return { ileti: 'Bu dosya açılamıyor.' };
  const ad = path.basename(dosya), klasor = path.dirname(dosya), kisa = kisaAd(dosya);
  if (!projeDosyasiMi(ad)) return { ileti: `“${kisa}” bir Resona projesi değil.` };
  try { if (!fs.statSync(dosya).isFile()) return { ileti: `“${kisa}” bir proje dosyası değil.` }; } catch { return { ileti: `“${kisa}” bulunamadı ya da okunamıyor.` }; }
  const tek = tekDosyaIletisi(dosya);
  if (tek !== null) return { ileti: tek };
  return { klasor, ad: path.basename(ad, path.extname(ad)).slice(0, 80) };
}
