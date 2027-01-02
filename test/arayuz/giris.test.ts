import { describe, expect, it } from 'vitest';
import { asioOzeti, bicimYaz, duzeyAdimi, duzeySinirla, duzeyYaz, kanalSecenekleri } from '../../src/arayuz/mantik/giris.ts';
import { floatKardesi, floatMi, kesinKarsilik, windowsKarsiligi } from '../../src/ortak/aygitAdi.ts';
import { ayarKoy, kanallarGecerli, sesTercihiOku, type AygitAyari } from '../../src/ana/ses-tercihi.ts';
import type { AygitBilgisi } from '../../src/ortak/sozlesme.ts';

const aygit = (id: string, ad: string, ek: Partial<AygitBilgisi> = {}): AygitBilgisi => ({ id, ad, yon: 'giris', varsayilan: false, kip: 'paylasimli', oran: 48000, kanal: 1, bluetooth: false, ...ek });

describe('kanal seçenekleri', () => {
  it('tek kanallı mikrofonda mono ve iki yanda aynı ses', () => expect(kanalSecenekleri(1, [], [0]).map(k => k.kanallar)).toEqual([[0], [0, 0]]));
  it('iki kanalda tekler ve çift, adlarıyla', () => expect(kanalSecenekleri(2, ['Sol', 'Sağ'], [0, 1]).map(k => [k.deger, k.ad])).toEqual([['0', '1. kanal (mono): Sol'], ['1', '2. kanal (mono): Sağ'], ['0,1', '1 ve 2 (stereo)']]));
  it('üç kanalda yalnız tam çiftler', () => expect(kanalSecenekleri(3, [], [0]).filter(k => k.kanallar.length === 2).map(k => k.deger)).toEqual(['0,1']));
  it('seçili olan listede hep vardır', () => { expect(kanalSecenekleri(2, [], [1, 0]).at(-1)).toMatchObject({ deger: '1,0', ad: '2 ve 1' }); expect(kanalSecenekleri(64, [], [40]).some(k => k.deger === '40')).toBe(true); });
});

describe('ASIO sürücüsünün Windows karşılığı', () => {
  const l = [aygit('a', 'NT1 5th Gen (Float) ASIO Driver', { kip: 'asio' }), aygit('b', 'Mikrofon (Realtek Audio)', { varsayilan: true }), aygit('c', 'Mikrofon (NT1 5th Gen)')];
  it('adı tutanı bulur', () => expect(windowsKarsiligi('NT1 5th Gen (Float) ASIO Driver', l)?.id).toBe('c'));
  it('tutan yoksa varsayılanı, o da yoksa hiçbirini verir', () => { expect(windowsKarsiligi('Focusrite USB ASIO', l)?.id).toBe('b'); expect(windowsKarsiligi('x', l.slice(0, 1))).toBeNull(); });
});

describe('Float sürücü', () => {
  const f = aygit('f', 'NT1 5th Gen (Float) ASIO Driver', { kip: 'asio' }), t = aygit('t', 'NT1 5th Gen ASIO Driver', { kip: 'asio' }), b = aygit('b', 'Focusrite USB ASIO', { kip: 'asio' });
  it('yalnız adı tutan kardeşi önerir', () => { expect(floatKardesi(t, [b, t, f])).toBe(f); expect(floatKardesi(f, [t, f])).toBeNull(); expect(floatKardesi(b, [t, f])).toBeNull(); });
  it('Windows aygıtı Float sayılmaz', () => expect([f, t, aygit('w', 'Float mikrofon')].map(floatMi)).toEqual([true, false, false]));
  it('ses ayarı için karşılık kesin değilse aygıt seçmez', () => {
    expect(kesinKarsilik(f.ad, [f, aygit('c', 'Mikrofon (NT1 5th Gen)'), aygit('d', 'Mikrofon (Realtek)', { varsayilan: true })])?.id).toBe('c');
    expect(kesinKarsilik(b.ad, [aygit('d', 'Mikrofon (Realtek)', { varsayilan: true })])).toBeNull();
    expect(kesinKarsilik(f.ad, [aygit('c', 'Mikrofon (NT1 5th Gen)'), aygit('e', 'Mikrofon (2- NT1 5th Gen)')])).toBeNull();
  });
});

describe('mikrofon düzeyi', () => {
  it('sınırda kalır, tam dB yazar', () => { const d = { db: 34, enAz: 0, enCok: 60, adim: 1 }; expect([duzeySinirla(d, 70), duzeySinirla(d, -3), duzeySinirla(d, 33.6)]).toEqual([60, 0, 34]); expect([duzeyYaz(34), duzeyYaz(-2.06)]).toEqual(['34 dB', '−2,1 dB']); expect(duzeyAdimi({ ...d, adim: 0.03125 })).toBe(1); });
});

describe('ASIO bilgisi', () => {
  it('biçimi yalnız sürücünün verdiği gibi söyler', () => expect(['Float32LSB', 'Int32LSB', 'Int32LSB24', 'Int16LSB', 'Float64LSB'].map(bicimYaz)).toEqual(['32 bit float', '32 bit', '24 bit', '16 bit', '64 bit float']));
  it('arabelleği ve gecikmeyi yazar', () => expect(asioOzeti({ aygitOrani: 48000, arabellek: 288, oneri: 144, gecikmeKare: 336, bicim: 'Float32LSB', kanalSayisi: 2, kanalAdlari: [] })).toBe('Arabellek 288 örnek (6,0 ms), sürücünün bildirdiği gecikme 7,0 ms.'));
});

describe('ses tercihi', () => {
  it('eski ayar dosyası aynen okunur', () => { expect(sesTercihiOku({ giris: 'x', girisKip: 'ozel', cikis: null })).toEqual({ giris: 'x', girisKip: 'ozel', cikis: null }); expect(sesTercihiOku(undefined)).toEqual({ giris: null, girisKip: 'paylasimli', cikis: null }); });
  it('ASIO seçimi, kanal ve boy gidip gelir', () => { const t = { giris: 'NT1', girisKip: 'asio' as const, cikis: 'k', aygitlar: { 'asio|NT1': { kanallar: [0, 1], arabellek: 288, oneri: 144 } }, asioSupheli: 'NT1' }; expect(sesTercihiOku(JSON.parse(JSON.stringify(t)))).toEqual(t); });
  it('bozuk alanlar atılır', () => expect(sesTercihiOku({ giris: null, girisKip: 'asio', cikis: 5, asioSupheli: 3, aygitlar: { a: { kanallar: [-1] }, b: { arabellek: 5 }, c: null, d: { kanallar: [0, 0], arabellek: 'x', oneri: 4 } } })).toEqual({ giris: null, girisKip: 'paylasimli', cikis: null, aygitlar: { d: { kanallar: [0, 0] } } }));
  it('kanal listesi 1 ya da 2 geçerli sayıdır', () => expect([[0], [0, 0], [63, 1], [], [0, 1, 2], [64], [0.5], '0'].map(kanallarGecerli)).toEqual([true, true, true, false, false, false, false, false]));
  it('aygıt ayarları birleşir, en çok 50 aygıt kalır', () => { let l: Record<string, AygitAyari> = {}; for (let i = 0; i < 60; i++) l = ayarKoy(l, `k${i}`, { kanallar: [0] }); l = ayarKoy(l, 'k59', { arabellek: 256, oneri: 144 }); expect(Object.keys(l)).toHaveLength(50); expect(l['k59']).toEqual({ kanallar: [0], arabellek: 256, oneri: 144 }); expect(l['k0']).toBeUndefined(); });
});
