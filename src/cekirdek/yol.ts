const UZANTI = new Set(['wav', 'flac', 'mp3', 'm4a', 'opus', 'ogg', 'mp4', 'mkv', 'mov', 'webm', 'srt', 'ass', 'vtt']);
const AYGIT = /^(con|prn|aux|nul|conin\$|conout\$|com[0-9¹²³]|lpt[0-9¹²³])$/i;
const YASAK = /[\x00-\x1f\x7f<>:"\\|?*\u200e\u200f\u202a-\u202e\u2066-\u2069]/;

export function medyaYoluGecerli(yol: unknown): yol is string {
  if (typeof yol !== 'string' || !yol || yol.length > 240 || yol !== yol.normalize('NFC') || YASAK.test(yol)) return false;
  const p = yol.split('/');
  if (p[0] !== 'medya' || p.length < 2) return false;
  if (p.some(a => !a || /[. ]$/.test(a) || AYGIT.test(a.split('.')[0]!.trim()))) return false;
  const son = p[p.length - 1]!, n = son.lastIndexOf('.');
  return n > 0 && UZANTI.has(son.slice(n + 1).toLowerCase());
}
export function dosyaAdi(ad: string): string {
  const t = [...ad.normalize('NFC')].map(c => (YASAK.test(c) || c === '/' ? ' ' : c)).join('').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/[. ]+$/, '');
  return !t || AYGIT.test(t.split('.')[0]!.trim()) ? 'Proje' : t;
}

export const donusecekVideo = (ad: string): boolean => /\.(mkv|avi|webm|wmv|flv|mpe?g|m2?ts|mts|ogv|vob|divx)$/i.test(ad);
export const donusturIletisi = (ad: string): string => `“${ad.length > 80 ? `${ad.slice(0, 80)}…` : ad}” bu hâliyle açılmaz. Önce MP4’e (H.264) dönüştür, sonra ekle.`;

export const ESKI_KILIT = 'dublor.kilit';
export const projeDosyasiMi = (ad: string): boolean => /\.(resona|dublor)$/i.test(ad);
export const eskiAdlar = (metin: string): string => metin.replace(/(?<!\\)"dublor(-proje|\.(?:kayit|srtMetni|ayri))"/g, '"resona$1"');
export const paketMi = (ad: string): boolean => /\.resonapaket( ?\(\d+\))?(\.zip)?$/i.test(ad);
