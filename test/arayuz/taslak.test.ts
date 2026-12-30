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
