import { describe, expect, it } from 'vitest';
import { asioOzeti, bicimYaz, kanalSecenekleri, windowsKarsiligi } from '../../src/arayuz/mantik/giris.ts';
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
