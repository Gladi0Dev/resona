import type { YoutubeSonucu } from '../ortak/sozlesme.ts';

export const ondalik = (x: number): string => (Math.round(x * 10) / 10 || 0).toFixed(1).replace('-', '−').replace('.', ',');
export const kirpmaNotu = (tepe: number): string => `Ses yer yer tavanı aştı ve kırpıldı. En yüksek izin sesini ${ondalik(Math.max(0.1, Math.ceil(200 * Math.log10(tepe)) / 10))} dB kadar kısıp yeniden al.`;
export const yankiNotu = (ek: number, oran: number): string => `Yankı yarıda kesilmesin diye sona ${ondalik(ek / oran)} sn eklendi.`;
export function youtubeNotu(y: YoutubeSonucu, lufs: number | null): string {
  if (y.onceki === null || lufs === null) return y.kisilanDb >= 0.05 ? `Ses çok kısa, yüksekliği ölçülemedi. Patlamasın diye ${ondalik(y.kisilanDb)} dB kısıldı.` : 'Ses çok kısa ya da bütünüyle sessiz. Yüksekliği değiştirilmedi.';
  const once = ondalik(y.onceki), son = ondalik(lufs), yol = once === son ? `Sesin yüksekliği ${son} LUFS’ta kaldı.` : `Ses ${once} LUFS’tan ${son} LUFS’a getirildi.`;
  switch (y.durum) {
    case 'oldu': return `YouTube yüksekliğine getirildi. Öncesi: ${once} LUFS.`;
    case 'kisildi': return `Seste çok yüksek tepeler var. Patlamasın diye ses ${once} LUFS’tan ${son} LUFS’a kısıldı. O tepeleri kısıp yeniden al.`;
    case 'cokKisik': return `Miks çok kısık. ${yol} Daha fazlası arkadaki gürültüyü de büyütürdü. İzlerin sesini açıp yeniden al.`;
    default: return `${yol} Daha fazlası sesi ezerdi.`;
  }
}
