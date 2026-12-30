import { beforeEach, expect, it, vi } from 'vitest';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import { srtBirlestir, uygula } from '../../src/cekirdek/islemler.ts';
import { srtOku } from '../../src/cekirdek/srt.ts';
import type { Islem } from '../../src/ortak/sozlesme.ts';
import type { Medya, Proje, Replik } from '../../src/ortak/proje.ts';

const T = { tamam: true, deger: null }, geri: Islem[] = [], ileri: Islem[] = [];
let p: Proje, surum = 0, D: typeof import('../../src/arayuz/durum.ts');
const bildir = (): void => { surum++; D.olayIsle({ t: 'durum', durum: { proje: p, surum, geriAd: geri.at(-1)?.ad ?? null, yineleAd: ileri.at(-1)?.ad ?? null, diskte: true, kurtarilan: 0, salt: false } }); };
const medya = (): Medya => ({ id: crypto.randomUUID(), ad: 'a', konum: { tur: 'proje', yol: 'medya/altyazi/a.srt' }, boy: 1, sha256: null, tur: 'altyazi' }) as Medya;
const srt = (a: string): Islem => srtBirlestir(p, srtOku(new TextEncoder().encode(`1\n00:00:01,000 --> 00:00:02,000\n${a}\n\n2\n00:00:03,000 --> 00:00:04,000\nikinci satır\n`)).satirlar, medya()).islem as Islem;
const r = (i: number): Replik => D.proje()!.replikler[i]!, bekle = (): Promise<void> => new Promise(c => setTimeout(c, 10));
const kopru: Record<string, unknown> = {
  uygula: async (i: Islem) => { p = uygula(p, i, 'ileri'); geri.push(i); ileri.length = 0; bildir(); return T; },
  geriAl: async () => { const i = geri.pop()!; p = uygula(p, i, 'geri'); ileri.push(i); bildir(); return T; },
};
beforeEach(async () => {
  vi.stubGlobal('window', globalThis); vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }); vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('resona', new Proxy(kopru, { get: (o, a: string) => a === 'then' ? undefined : o[a] ?? (async () => ({ tamam: true, deger: a === 'sonProjeler' ? [] : null })) }));
  await (await import('../../src/arayuz/kopru.ts')).kopruKur(); D = await import('../../src/arayuz/durum.ts');
  p = bosProje('x', 48000); p = uygula(p, srt('Merhaba'), 'ileri'); geri.length = ileri.length = 0; bildir(); D.replikSec(r(0));
});

it('dokunulmamış metin kutusu geri almayı bozmaz ve yeni metni gösterir', async () => {
  D.duzenlemeAc(r(0)); D.taslakKoy({ metin: 'Selam' }); await D.taslagiYaz(); expect(r(0).metin).toBe('Selam');
  D.duzenlemeAc(r(0)); await D.geriAl(); expect(D.useArayuz.getState().duzenlenen?.metin).toBe('Merhaba');
  D.replikSec(r(1)); await bekle(); expect(r(0).metin).toBe('Merhaba'); expect(ileri).toHaveLength(1);
});
it('kutu açıkken gelen yeni altyazı ezilmez; yazılmış metin ise korunur', async () => {
  D.duzenlemeAc(r(0)); await D.islemUygula(srt('Merhaba, nasılsın?')); const yeni = r(0).metin;
  D.ekranKoy('duzelt'); await bekle(); expect(r(0).metin).toBe(yeni); expect(yeni).toBe('Merhaba, nasılsın?');
  D.ekranKoy('kayit'); D.duzenlemeAc(r(0)); D.taslakKoy({ metin: 'Benim yazdığım' }); await D.islemUygula(srt('Bir başkası')); D.replikSec(r(1)); await bekle(); expect(r(0).metin).toBe('Benim yazdığım');
});
it('dosya penceresi açıkken başka proje istenirse yazılan metin önce kaydedilir', async () => {
  let gordu: string | undefined, birak = (): void => {};
  kopru['istenenProje'] = async () => { gordu = p.replikler[0]!.metin; return T; }; kopru['dosyaEkle'] = () => new Promise(c => { birak = () => c({ tamam: false, kod: 'vazgecildi', ileti: '' }); });
  D.duzenlemeAc(r(0)); D.taslakKoy({ metin: 'Yazdığım' }); const ek = D.dosyaEkle('ses'); D.olayIsle({ t: 'projeIstendi' }); await bekle(); birak(); await ek; expect(gordu).toBe('Yazdığım');
});
it('kapanırken süren işlem bitmeden hazır denmez', async () => {
  const sira: string[] = [], asil = kopru['uygula'] as (i: Islem) => Promise<unknown>; let birak = (): void => {};
  kopru['uygula'] = async (i: Islem) => { await new Promise<void>(c => { birak = c; }); sira.push('uygulandı'); return asil(i); }; kopru['kapanisHazir'] = async () => { sira.push('hazır'); return T; };
  try { const is = D.islemUygula(srt('Başka')); D.olayIsle({ t: 'kapaniyor' }); await bekle(); expect(sira).toEqual([]); birak(); await is; await bekle(); expect(sira).toEqual(['uygulandı', 'hazır']); } finally { kopru['uygula'] = asil; }
});
it('dosya hatası bir sonraki eklemede kalkar, aynı bıraktaki ötekinin hatası ve başka uyarılar kalır', async () => {
  const dosya = (...l: string[]): File[] => l.map(name => ({ name }) as File), iletiler = (): string[] => D.useArayuz.getState().uyarilar.map(u => u.ileti);
  kopru['birakilan'] = async (d: File) => /kötü/.test(d.name) ? { tamam: false, kod: 'tur', ileti: d.name } : T; kopru['dosyaEkle'] = async () => T;
  D.uyar('uyari', 'başka'); await D.dosyalariBirak(dosya('kötü 1', 'iyi', 'kötü 2')); expect(iletiler()).toEqual(['başka', 'kötü 1', 'kötü 2']);
  await D.dosyalariBirak(dosya('iyi')); expect(iletiler()).toEqual(['başka']);
  await D.dosyalariBirak(dosya('kötü 3')); await D.dosyaEkle('srt'); expect(iletiler()).toEqual(['başka']);
  const ilk = D.dosyalariBirak(dosya('kötü 4', 'iyi')); await new Promise<void>(c => { const b = D.useArayuz.subscribe(() => { if (iletiler().includes('kötü 4')) { b(); c(); } }); }); await Promise.all([ilk, D.dosyalariBirak(dosya('iyi'))]); expect(iletiler()).toEqual(['başka', 'kötü 4']);
});
it('yazılan metin kaydedilirken proje kapatılır ya da başkası istenirse, kayıt olmazsa proje kalır ve metin geri gelir', async () => {
  const asil = kopru['uygula'], gecti: string[] = []; let birak = (): void => {};
  kopru['uygula'] = () => new Promise(c => { birak = () => c({ tamam: false, kod: 'yazilamadi', ileti: 'Yazılamadı.' }); }); kopru['projeKapat'] = async () => { gecti.push('kapandı'); return T; }; kopru['istenenProje'] = async () => { gecti.push('açıldı'); return T; };
  try {
    for (const git of [() => void D.projeKapat(), () => D.olayIsle({ t: 'projeIstendi' })]) {
      D.duzenlemeAc(r(0)); D.taslakKoy({ metin: 'Uzun yazı' }); void D.taslagiYaz(); git(); await bekle(); expect(gecti).toEqual([]); birak(); await bekle();
      expect(gecti).toEqual([]); expect(D.useArayuz.getState().duzenlenen?.metin).toBe('Uzun yazı'); D.duzenlemeBirak();
    }
    await D.projeKapat(); expect(gecti).toEqual(['kapandı']);
  } finally { kopru['uygula'] = asil; }
});
