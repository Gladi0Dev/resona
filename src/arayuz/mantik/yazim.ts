import type { Db } from '../../ortak/proje.ts';

const iki = (n: number): string => String(n).padStart(2, '0');

export function sayacYaz(ornek: number, oran: number): string {
  const ms = Math.floor((Math.max(0, ornek) * 1000) / oran + 1e-6), sn = Math.floor(ms / 1000);
  return `${iki(Math.floor(sn / 3600))}:${iki(Math.floor(sn / 60) % 60)}:${iki(sn % 60)},${String(ms % 1000).padStart(3, '0')}`;
}
export function zamanOku(yazi: string, simdi: number): number | null {
  const m = /^([+\-−]?)(?:(?:(\d{1,4}):)?(\d{1,5}):)?(\d{1,7})(?:[.,](\d{0,9}))?$/.exec(yazi.replace(/\s+/g, ''));
  if (!m) return null;
  const [, isaret, saat, dakika, tam, kesir] = m, sn = Number(tam), dk = Number(dakika ?? 0);
  if ((dakika !== undefined && sn >= 60) || (saat !== undefined && dk >= 60)) return null;
  const t = Number(saat ?? 0) * 3600 + dk * 60 + sn + (kesir ? Number(`0.${kesir}`) : 0);
  return isaret ? simdi + (isaret === '+' ? t : -t) : t;
}
export function kareOku(yazi: string, simdi: number): number | null {
  const m = /^([+\-−]?)(\d{1,9})$/.exec(yazi.replace(/\s+/g, ''));
  return m ? (m[1] ? simdi + (m[1] === '+' ? 1 : -1) * Number(m[2]) : Number(m[2])) : null;
}
export function kisaZaman(sn: number, basamak = 0): string {
  const k = 10 ** basamak, t = Math.round(Math.max(0, sn) * k), s = Math.floor(t / k), saat = Math.floor(s / 3600);
  return (saat ? `${saat}:` : '') + `${iki(Math.floor(s / 60) % 60)}:${iki(s % 60)}` + (basamak ? ',' + String(t % k).padStart(basamak, '0') : '');
}
export const sayiYaz = (x: number, basamak = 1): string => {
  const s = Math.abs(x).toFixed(basamak).replace('.', ',');
  return x < 0 && Number(Math.abs(x).toFixed(basamak)) !== 0 ? '−' + s : s;
};
export const dbSayi = (d: Db): number => (d === '-inf' ? -Infinity : d);
export const dbYaz = (d: Db): string => (d === '-inf' ? 'Kapalı' : `${d > 0 ? '+' : ''}${sayiYaz(d)} dB`);
export const oranYaz = (hz: number): string => `${(hz / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 3 })} kHz`;

export function kisaYol(yol: string, hepsi: readonly string[]): string {
  const bol = (y: string): string[] => y.split(/[\\/]+/).filter(Boolean), son = (y: string, n: number): string => bol(y).slice(-n).join('\\'), boy = bol(yol).length;
  for (let n = 1; n < boy; n++) if (hepsi.filter(y => son(y, n).toLowerCase() === son(yol, n).toLowerCase()).length <= 1) return son(yol, n);
  return son(yol, boy);
}

const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const saatYaz = (iso: string): string => { const t = new Date(iso); return Number.isNaN(t.getTime()) ? '' : `${iki(t.getHours())}.${iki(t.getMinutes())}`; };
export function tarihYaz(iso: string, simdi = new Date()): string {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return '';
  const gun = (d: Date): number => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000, fark = gun(simdi) - gun(t);
  const saat = `${iki(t.getHours())}.${iki(t.getMinutes())}`;
  if (fark === 0) return `Bugün ${saat}`;
  if (fark === 1) return `Dün ${saat}`;
  return `${t.getDate()} ${AYLAR[t.getMonth()]}${t.getFullYear() === simdi.getFullYear() ? '' : ' ' + t.getFullYear()}`;
}
export interface NoktaGunu<T> { gun: string; noktalar: T[] }
export function gunlereBol<T extends { zaman: string }>(l: readonly T[], simdi = new Date()): NoktaGunu<T>[] {
  const c: NoktaGunu<T>[] = [];
  for (const x of l) { const gun = tarihYaz(x.zaman, simdi).replace(/ \d\d\.\d\d$/, '') || 'Tarihi bilinmiyor'; if (c.at(-1)?.gun === gun) c.at(-1)!.noktalar.push(x); else c.push({ gun, noktalar: [x] }); }
  return c;
}
export const varsayilanAd = (simdi = new Date()): string => `Dublaj ${simdi.getDate()} ${AYLAR[simdi.getMonth()]} ${iki(simdi.getHours())}.${iki(simdi.getMinutes())}`;
export const dosyadanAd = (ad: string): string => ad.replace(/\.[^.]{1,5}$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || varsayilanAd();
