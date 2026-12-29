import { expect, test } from 'vitest';
import { srtOku } from '../../src/cekirdek/srt.ts';
import { rast, sec, tam } from './uretec.ts';

const u8 = (s: string): Uint8Array => new TextEncoder().encode(s);
const TABLO = new Map(Array.from({ length: 128 }, (_, i) => [new TextDecoder('windows-1254').decode(Uint8Array.of(128 + i)), 128 + i] as const));
const w1254 = (s: string): Uint8Array => Uint8Array.from([...s], c => { const k = c.charCodeAt(0); return k < 128 ? k : TABLO.get(c) ?? 63; });
const u16 = (s: string, buyuk: boolean, bom: boolean): Uint8Array => { const t = (bom ? '\ufeff' : '') + s, b = new Uint8Array(t.length * 2), d = new DataView(b.buffer); for (let i = 0; i < t.length; i++) d.setUint16(i * 2, t.charCodeAt(i), !buyuk); return b; };
const METIN = '1\r\n00:00:01,000 --> 00:00:02,500\r\nAyşe: Çok güzel, ığdır şöyle!\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\n[MEHMET] İyi\r\nakşamlar\r\n';
const BEKLENEN = [{ no: 1, basMs: 1000, sonMs: 2500, metin: 'Çok güzel, ığdır şöyle!', konusan: 'Ayşe' }, { no: 2, basMs: 3000, sonMs: 4000, metin: 'İyi\nakşamlar', konusan: 'MEHMET' }];

test('yedi kodlama aynı sonucu verir', () => {
  for (const [ad, b] of [['utf8', u8(METIN)], ['utf8 bom', u8('\ufeff' + METIN)], ['16le', u16(METIN, false, true)], ['16be', u16(METIN, true, true)], ['16le bomsuz', u16(METIN, false, false)], ['16be bomsuz', u16(METIN, true, false)], ['1254', w1254(METIN)]] as const)
    expect(srtOku(b).satirlar, ad).toEqual(BEKLENEN);
});
test('1254 tablosu tarayıcınınkiyle aynı; geçerli UTF-8 tuzağı', () => {
  const hepsi = [...TABLO].filter(([c, k]) => c !== '\ufffd' && k >= 0xa1).map(([c]) => c).join('');
  expect(srtOku(w1254(`1\n00:00:01,000 --> 00:00:02,000\nş${hepsi}`)).satirlar[0]!.metin).toBe('ş' + hepsi);
  const tuzak = '1\n00:00:01,000 --> 00:00:02,000\nÖ… Ü… İ…\n';
  expect(new TextDecoder('utf-8', { fatal: true }).decode(w1254(tuzak))).not.toBe(tuzak);
  const s = srtOku(w1254(tuzak));
  expect(s.satirlar[0]!.metin).toBe('Ö… Ü… İ…');
  expect(s.uyarilar[0]).toContain('1254');
  expect(srtOku(u8('1\n00:00:01,000 --> 00:00:02,000\nПривет, мир\n')).satirlar[0]!.metin).toBe('Привет, мир');
});
test('gevşek zaman yazımları', () => {
  const z = (s: string): [number, number] | null => { const x = srtOku(u8(`${s}\nsöz`)).satirlar[0]; return x ? [x.basMs, x.sonMs] : null; };
  expect(z('00:00:01.5 --> 00:00:02.25')).toEqual([1500, 2250]);
  expect(z('01:02 -> 01:03,007')).toEqual([62000, 63007]);
  expect(z('  1 : 00:01:500  -->   1:00:02   X1:10 X2:20')).toEqual([3601500, 3602000]);
  expect(z('00:00:01,000-->00:00:02,000')).toEqual([1000, 2000]);
  expect(z('00:61:01,000 --> 00:62:02,000')).toBeNull();
  expect(z('99:00:01,000 --> 99:00:02,000')).toBeNull();
});
test('bozuk satır sessizce atılmaz; komşusuna karışmaz', () => {
  const s = srtOku(u8('1\n00:00:01,000 --> 00:00:02,000\nbir\n\n2\n00:00:xx,000 --> 00:00:04,000\nkayıp söz\n\n3\n00:00:05,000 --> 00:00:04,000\nters\n4\n00:00:07,000 --> 00:00:08,000\n1999\n\n5\n00:00:09,000 --> 00:00:10,000\n\n'));
  expect(s.satirlar.map(x => [x.no, x.metin, x.basMs, x.sonMs])).toEqual([[1, 'bir', 1000, 2000], [3, 'ters', 5000, 6000], [4, '1999', 7000, 8000]]);
  expect(s.uyarilar.some(x => x.startsWith('6. satır') && x.includes('kayıp söz'))).toBe(true);
  expect(s.uyarilar.some(x => x.includes('bitiş başlangıçtan önce'))).toBe(true);
  expect(s.uyarilar.some(x => x.includes('boş'))).toBe(true);
});
test('konuşan: ad olan ve olmayan', () => {
  const s = (...m: string[]) => srtOku(u8(m.map((x, i) => `${i + 1}\n00:00:0${i},000 --> 00:00:0${i},900\n${x}\n`).join('\n'))).satirlar.map(x => [x.konusan, x.metin]);
  expect(s('Dikkat: geliyor', 'merhaba', 'saat 10:30', 'http://x.y')).toEqual([[null, 'Dikkat: geliyor'], [null, 'merhaba'], [null, 'saat 10:30'], [null, 'http://x.y']]);
  expect(s('AYŞE: gel', 'x', 'y', 'Ayşe: git')).toEqual([['AYŞE', 'gel'], [null, 'x'], [null, 'y'], ['AYŞE', 'git']]);
  expect(s('[Kapı çalar]', '[gülerek] Ah', '[Işık Hanım]\nBuyurun', 'x', '[Işık Hanım] Peki')).toEqual([[null, '[Kapı çalar]'], [null, '[gülerek] Ah'], ['Işık Hanım', 'Buyurun'], [null, 'x'], ['Işık Hanım', 'Peki']]);
  expect(s('<i>Ali: eğik</i>', '{\\an8}Veli: üstte')).toEqual([['Ali', 'eğik'], ['Veli', 'üstte']]);
});
test('sıra, tekrar eden numara, numarasız', () => {
  const s = srtOku(u8('00:00:05,000 --> 00:00:06,000\nson\n\n00:00:01,000 --> 00:00:02,000\nilk'));
  expect(s.satirlar.map(x => x.metin)).toEqual(['ilk', 'son']);
  expect(s.uyarilar.join()).toContain('sıralandı');
});
test('kötü niyetli dosya: sınırlar, geri izleme patlaması yok', () => {
  expect(srtOku(new Uint8Array(11 << 20))).toMatchObject({ satirlar: [] });
  expect(srtOku(u8('\n'.repeat(50_001))).uyarilar[0]).toContain('çok uzun');
  const t = performance.now();
  for (const s of ['<i '.repeat(1300), '{\\'.repeat(2000), ' '.repeat(4000) + '-->', '1:'.repeat(2000) + '-->', '[' + 'A'.repeat(4000), '0'.repeat(4000)])
    srtOku(u8(Array.from({ length: 300 }, () => `00:00:01,000 --> 00:00:02,000\n${s}`).join('\n')));
  expect(performance.now() - t).toBeLessThan(5000);
  const p = srtOku(u8('1\n00:00:01,000 --> 00:00:02,000\n__proto__: <script>alert(1)</script>\n'));
  expect(p.satirlar[0]!.metin).toContain('<script>');
  expect(srtOku(u8('1\n00:00:01,000 --> 00:00:02,000\n' + 'a'.repeat(9000))).satirlar[0]!.metin.length).toBe(4096);
});
test('20.000 rastgele dosya: çökme yok, her satır geçerli', () => {
  const r = rast(3), parca = ['1\n', '2\n', '\n', '\r\n', '00:00:01,000 --> 00:00:02,000\n', '00:00:0a --> \n', '-->', 'Ali: ', '[Ali] ', 'söz\n', '\0', '<i>', ':', '99:99:99,999 --> 0:0:0\n', '->', '\u202e', '0:0 --> 0:1 '];
  for (let i = 0; i < 20_000; i++) {
    const b = u8(Array.from({ length: tam(r, 0, 25) }, () => sec(r, parca)).join(''));
    if (r() < 0.3 && b.length) b[tam(r, 0, b.length - 1)] = tam(r, 0, 255);
    for (const s of srtOku(b).satirlar) if (!(s.sonMs > s.basMs && s.basMs >= 0 && s.metin && Number.isInteger(s.no))) throw new Error(JSON.stringify(s));
  }
});
test('B35: birkaç baytı bozuk UTF-8 dosyada Türkçe harfler durur, kaç harfin okunamadığı söylenir', () => {
  const b = u8(METIN), i = b.findIndex((x, n) => x === 0xc3 && b[n + 1] === 0xbc), kirik = new Uint8Array([...b.subarray(0, i), ...b.subarray(i + 1)]), s = srtOku(kirik);
  expect(s.satirlar[0]!.metin).toBe('Çok g\ufffdzel, ığdır şöyle!'); expect(s.satirlar[1]).toEqual(BEKLENEN[1]); expect(s.uyarilar).toEqual([expect.stringContaining('1 harf bozuk')]);
  const son = u8('1\n00:00:01,000 --> 00:00:02,000\nöğün şöyle ş'); expect(srtOku(son.subarray(0, -1)).satirlar[0]!.metin).toBe('öğün şöyle \ufffd');
  expect(srtOku(new Uint8Array([0xef, 0xbb, 0xbf, ...kirik])).uyarilar).toEqual([expect.stringContaining('1 harf bozuk')]);
  for (const m of ['ağaç', 'Ö… şu', 'ÇĞİÖŞÜ çğıöşü', 'İ… Ö… Ü… ş']) expect(srtOku(w1254(`1\n00:00:01,000 --> 00:00:02,000\n${m}`)).satirlar[0]!.metin).toBe(m);
});
test('B36: oku farklı yazılmış zaman satırı ayrı altyazıdır; okunamayan zaman metne karışmaz', () => {
  for (const ok of ['→', '-- >', '—>', '–>', '- ->', '--&gt;', '=>', '-', '/', ' ⟶ ', '--->']) {
    const s = srtOku(u8(`1\n00:00:01,000 --> 00:00:02,000\na\n\n2\n00:00:03,000 ${ok} 00:00:04,000\nb\n`)); expect(s.satirlar.map(x => [x.no, x.basMs, x.sonMs, x.metin]), ok).toEqual([[1, 1000, 2000, 'a'], [2, 3000, 4000, 'b']]); expect(s.uyarilar, ok).toEqual([]);
  }
  const k = srtOku(u8('1\n00:00:01,000 --> 00:00:02,000\na\n\n2\n00:00:03,000 ile 00:00:04,000\nb\n')); expect(k.satirlar.map(x => x.metin)).toEqual(['a']); expect(k.uyarilar).toEqual([expect.stringContaining('zaman okunamadı')]);
  expect(srtOku(u8('1\n00:00:01,000 --> 00:00:02,000\n10:30 - 11:00 arası\n5 > 3\n')).satirlar[0]!.metin).toBe('10:30 - 11:00 arası\n5 > 3');
});
test('B64: tireli satırda konuşan bulunur, ikinci konuşan söylenir', () => {
  const s = (...m: string[]) => srtOku(u8(m.map((x, i) => `${i + 1}\n00:00:0${i},000 --> 00:00:0${i},900\n${x}\n`).join('\n')));
  expect(s('-AYŞE: Gel.', '-ALİ: Git.', '– AYŞE: Peki.').satirlar.map(x => [x.konusan, x.metin])).toEqual([['AYŞE', 'Gel.'], ['ALİ', 'Git.'], ['AYŞE', 'Peki.']]);
  const c = s('- AYŞE: Nereye?\n- ALİ: Eve.'); expect(c.satirlar[0]).toMatchObject({ konusan: 'AYŞE', metin: 'Nereye?\n- ALİ: Eve.' }); expect(c.uyarilar).toEqual([expect.stringContaining('birden çok konuşan')]);
  expect(s('- Nereye?\n- Eve.', 'x').satirlar[0]).toMatchObject({ konusan: null, metin: '- Nereye?\n- Eve.' });
});
