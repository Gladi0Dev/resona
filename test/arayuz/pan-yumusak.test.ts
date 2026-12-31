import { describe, expect, it } from 'vitest';
import type { Klip } from '../../src/ortak/proje.ts';
import { panSuruk, panTus, panYaz } from '../../src/arayuz/mantik/pan.ts';
import { gorunenUyarilar, uyariBiriktir } from '../../src/arayuz/mantik/uyari.ts';
import { cekilenFade, FADE_ESIK, sureKutusu, sureOku, sureYaz, TUTAMAC, tutamaclar, tutulanKenar } from '../../src/arayuz/mantik/yumusak.ts';

const S = 48000, fade = (uzunluk: number): Klip['girisFade'] => uzunluk ? { uzunluk, egri: 'kosinus', bukum: 0, capraz: false } : null;

describe('sağ sol', () => {
  it('okunur yazılır', () => { expect([0, 0.004, -0.3, 0.45, -1, 1].map(panYaz)).toEqual(['Orta', 'Orta', 'Sol 30', 'Sağ 45', 'Sol 100', 'Sağ 100']); });
  it('sürükleme sınırda kalır, ortaya yapışır, Shift ile ince gider', () => {
    expect(panSuruk(0, 30, false)).toBe(0.3); expect(panSuruk(0.3, -500, false)).toBe(-1); expect(panSuruk(0.9, 40, false)).toBe(1);
    expect(panSuruk(0.3, -27, false)).toBe(0); expect(Object.is(panSuruk(0.3, -30, false), 0)).toBe(true); expect(panSuruk(0, 10, true)).toBe(0.02);
  });
  it('klavye', () => { expect(panTus(0, 'ArrowLeft', false)).toBe(-0.05); expect(panTus(0.3, 'ArrowRight', true)).toBe(0.31); expect(panTus(0.98, 'ArrowUp', false)).toBe(1); expect(panTus(0.2, 'Home', false)).toBe(-1); expect(panTus(0.2, 'a', false)).toBeNull(); });
});

describe('yumuşatma tutamağı', () => {
  it('küçük klipte ve alçak izde çıkmaz', () => {
    const k = { girisFade: null, cikisFade: null };
    expect(tutamaclar(k, 0, 71, 0, 60, 100)).toBeNull(); expect(tutamaclar(k, 0, 200, 0, 31, 100)).toBeNull(); expect(tutamaclar(k, 0, 72, 0, 35, 100)).not.toBeNull();
  });
  it('kırpma kenarına girmez, ikisi üst üste binmez, tutulan yer kendi kenarını verir', () => {
    let t = 11; const r = (): number => (t = (t * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 5000; i++) {
      const sik = 1 + r() * 3000, a = -500 + r() * 900, en = 72 + r() * r() * 1500, uz = en * sik, g = r() < 0.2 ? 0 : r() * uz, c = r() < 0.2 ? 0 : r() < 0.3 ? uz - g : r() * (uz - g);
      const y = tutamaclar({ girisFade: fade(g), cikisFade: fade(c) }, a, a + en, 50, 40, sik)!;
      expect(y.giris).toBeGreaterThanOrEqual(a + 9 - 1e-6); expect(y.cikis + TUTAMAC).toBeLessThanOrEqual(a + en - 9 + 1e-6); expect(y.cikis - y.giris).toBeGreaterThanOrEqual(TUTAMAC - 1e-6);
      expect(tutulanKenar(y, y.giris + 5, y.y + 5)).toBe('giris'); expect(tutulanKenar(y, y.cikis + 7, y.y + 5)).toBe('cikis');
      expect(tutulanKenar(y, a + 6, y.y + 5)).toBeNull(); expect(tutulanKenar(y, y.giris + 5, y.y + TUTAMAC + 3)).toBeNull();
    }
  });
  it('içe çekince uzar, dışa çekince sıfırda kalkar', () => {
    expect(cekilenFade(0, 'giris', 5000, 100)).toBe(5000); expect(cekilenFade(5000, 'cikis', -700, 100)).toBe(5700); expect(cekilenFade(5000, 'giris', -9000, 100)).toBe(0); expect(cekilenFade(5000, 'cikis', 5000 - 100 * FADE_ESIK + 1, 100)).toBe(0);
  });
  it('kısa yumuşatma başladığı yere dönünce silinmez, dışa çekilince kalkar', () => {
    expect([[200, 'giris', 0], [200, 'cikis', -100], [200, 'giris', -400], [200, 'giris', 400], [200, 'cikis', 400]].map(([ilk, kenar, fark]) => cekilenFade(ilk as number, kenar as 'giris', fark as number, 100))).toEqual([200, 200, 0, 600, 0]); expect(cekilenFade(0, 'giris', 300, 100)).toBe(0);
  });
  it('süre: virgül, nokta, boş; bozuk yazı alınmaz', () => {
    expect(['0,35', '0.35', ' 1,5 sn ', '2', ',5', '', '3saniye'].map(sureOku)).toEqual([0.35, 0.35, 1.5, 2, 0.5, 0, 3]);
    for (const x of ['-1', 'abc', '1:20', '1,2,3', '1e5']) expect(sureOku(x)).toBeNull();
    expect(sureYaz(0.35 * S, S)).toBe('0,35 sn'); expect(sureYaz(0.045 * S, S)).toBe('0,045 sn'); expect([0, 0.35 * S, 0.3512 * S, 2 * S].map(n => sureKutusu(n, S))).toEqual(['0,00', '0,35', '0,351', '2,00']);
  });
});

describe('biriken iletiler', () => {
  const l = (s: string) => [...s].map((c, i) => ({ no: i, duzey: ({ h: 'hata', u: 'uyari', b: 'bilgi' } as const)[c as 'h' | 'u' | 'b'] })), no = (x: { no: number }[]): number[] => x.map(u => u.no);
  it('en yeni iki tanesi ve bütün hatalar görünür', () => {
    expect(gorunenUyarilar(l('uu'))).toMatchObject({ gizli: 0 }); const x = gorunenUyarilar(l('uhuuhuu')); expect(no(x.gorunen)).toEqual([1, 4, 5, 6]); expect(x.gizli).toBe(3);
    expect(gorunenUyarilar(l('hhhh')).gizli).toBe(0); expect(gorunenUyarilar(l('')).gorunen).toEqual([]);
  });
  it('birikince hata atılmaz, eski iletiler atılır', () => { const x = uyariBiriktir(l(`h${'u'.repeat(20)}h`)); expect(no(x)).toEqual([0, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]); });
});
