import { describe, expect, test } from 'vitest';
import { kirpmaNotu, yankiNotu, youtubeNotu } from '../../src/ana/aktarNotu.ts';
import type { YoutubeSonucu } from '../../src/ortak/sozlesme.ts';

const y = (durum: YoutubeSonucu['durum'], onceki: number | null, kisilanDb = 0): YoutubeSonucu => ({ onceki, gercekTepeDb: -1, kisilanDb, durum });
describe('dışa aktarma notları', () => {
  test('ses kısıldıysa kısıldığı, yükseldiyse öncesi ve sonrası söylenir', () => {
    expect(youtubeNotu(y('kisildi', -16.44), -17.66)).toBe('Seste çok yüksek tepeler var. Patlamasın diye ses −16,4 LUFS’tan −17,7 LUFS’a kısıldı. O tepeleri kısıp yeniden al.');
    expect(youtubeNotu(y('ezilirdi', -21.2), -15.7)).toBe('Ses −21,2 LUFS’tan −15,7 LUFS’a getirildi. Daha fazlası sesi ezerdi.');
    expect(youtubeNotu(y('ezilirdi', -16.41), -16.44)).toBe('Sesin yüksekliği −16,4 LUFS’ta kaldı. Daha fazlası sesi ezerdi.');
    expect(youtubeNotu(y('cokKisik', -60), -36)).toContain('−60,0 LUFS’tan −36,0 LUFS’a getirildi');
    expect(youtubeNotu(y('oldu', -20), -14)).toBe('YouTube yüksekliğine getirildi. Öncesi: −20,0 LUFS.');
  });
  test('çok kısa seste kısma varsa “değiştirilmedi” denmez', () => {
    expect(youtubeNotu(y('sessiz', null, 1.02), null)).toBe('Ses çok kısa, yüksekliği ölçülemedi. Patlamasın diye 1,0 dB kısıldı.');
    expect(youtubeNotu(y('sessiz', null), null)).toBe('Ses çok kısa ya da bütünüyle sessiz. Yüksekliği değiştirilmedi.');
  });
  test('yankı ve kırpma', () => { expect(yankiNotu(7.98 * 48000, 48000)).toBe('Yankı yarıda kesilmesin diye sona 8,0 sn eklendi.'); expect(kirpmaNotu(1.0001)).toContain('0,1 dB'); expect(kirpmaNotu(2)).toContain('6,1 dB'); });
});
