import { crc32 } from 'node:zlib';
import { expect, test } from 'vitest';
import { EN_COK_GIRIS, zipAdiGecerli, ZipHatasi, zipOku, ZipYazici, type ZipGirisi } from '../../src/cekirdek/zip.ts';
import { rast, tam } from './uretec.ts';

const metin = (s: string): Uint8Array => new TextEncoder().encode(s);
async function yap(l: [string, Uint8Array][]): Promise<Uint8Array> {
  let b = new Uint8Array(1024);
  const y = new ZipYazici(async (p, k) => { if (k + p.length > b.length) { const c = new Uint8Array((k + p.length) * 2); c.set(b); b = c; } b.set(p, k); }, new Date(2026, 9, 1, 12, 30, 10));
  for (const [ad, v] of l) await y.ekle(ad, v.length, [v.subarray(0, 3), v.subarray(3)]);
  return b.slice(0, await y.bitir());
}
const oku = (b: Uint8Array, boy = b.length): Promise<ZipGirisi[]> => zipOku(async (k, n) => b.subarray(k, k + n), boy);
const ornek = (): Promise<Uint8Array> => yap([['kayitlar/12 - Ayşe - tekrar 2.wav', metin('ses baytları')], ['video/İlk bölüm.mp4', metin('görüntü')], ['boş', new Uint8Array(0)], ['paket.json', metin('{}')]]);
function elle(l: { ad: string; veri?: string; yer?: number; bayrak?: number; yontem?: number; yerelAd?: string; boy?: number }[], ek: { sayi?: number; dizinYeri?: number } = {}): Uint8Array {
  const parca: Buffer[] = [], dizin: Buffer[] = [];
  let konum = 0;
  for (const g of l) {
    const v = Buffer.from(g.veri ?? ''), a = Buffer.from(g.ad), ya = Buffer.from(g.yerelAd ?? g.ad), y = Buffer.alloc(30), m = Buffer.alloc(46), boy = g.boy ?? v.length;
    y.writeUInt32LE(0x04034b50, 0); y.writeUInt16LE(20, 4); y.writeUInt16LE(g.bayrak ?? 0x800, 6); y.writeUInt16LE(g.yontem ?? 0, 8); y.writeUInt32LE(crc32(v), 14); y.writeUInt32LE(boy, 18); y.writeUInt32LE(boy, 22); y.writeUInt16LE(ya.length, 26);
    m.writeUInt32LE(0x02014b50, 0); m.writeUInt16LE(20, 4); m.writeUInt16LE(20, 6); m.writeUInt16LE(g.bayrak ?? 0x800, 8); m.writeUInt16LE(g.yontem ?? 0, 10); m.writeUInt32LE(crc32(v), 16); m.writeUInt32LE(boy, 20); m.writeUInt32LE(boy, 24); m.writeUInt16LE(a.length, 28); m.writeUInt32LE(g.yer ?? konum, 42);
    parca.push(y, ya, v); dizin.push(m, a); konum += 30 + ya.length + v.length;
  }
  const d = Buffer.concat(dizin), s = Buffer.alloc(22);
  s.writeUInt32LE(0x06054b50, 0); s.writeUInt16LE(ek.sayi ?? l.length, 8); s.writeUInt16LE(ek.sayi ?? l.length, 10); s.writeUInt32LE(d.length, 12); s.writeUInt32LE(ek.dizinYeri ?? konum, 16);
  return Buffer.concat([...parca, d, s]);
}

test('yazılan paket okunur, baytlar ve adlar aynı kalır', async () => {
  const b = await ornek(), l = await oku(b);
  expect(l.map(g => g.ad)).toEqual(['kayitlar/12 - Ayşe - tekrar 2.wav', 'video/İlk bölüm.mp4', 'boş', 'paket.json']);
  expect(new TextDecoder().decode(b.subarray(l[0]!.veri, l[0]!.veri + l[0]!.boy))).toBe('ses baytları');
  expect(l.every(g => crc32(b.subarray(g.veri, g.veri + g.boy)) === g.crc)).toBe(true);
  expect(await oku(await yap([]))).toEqual([]);
});
test('elle kurulan geçerli paket de okunur', async () => { expect((await oku(elle([{ ad: 'a', veri: 'x' }, { ad: 'b' }]))).length).toBe(2); });
test('4 GB üstü ZIP64 ile yazılır ve okunur', async () => {
  const parcalar = new Map<number, Uint8Array>(), blok = new Uint8Array(64 * 1024 * 1024), boy = 4 * 1024 ** 3 + 5;
  const y = new ZipYazici(async (p, k) => { parcalar.set(k, p.length === blok.length ? blok : p.slice()); }, new Date());
  await y.ekle('kayitlar/uzun.wav', boy, (function* () { for (let n = 0; n < boy; n += blok.length) yield blok.subarray(0, Math.min(blok.length, boy - n)); })());
  await y.ekle('paket.json', 2, [metin('{}')]);
  const son = await y.bitir(), l = await zipOku(async (k, n) => { const c = new Uint8Array(n); for (const [b, p] of parcalar) { const a = Math.max(k, b), z = Math.min(k + n, b + p.length); if (z > a) c.set(p.subarray(a - b, z - b), a - k); } return c; }, son);
  expect(l.map(g => [g.ad, g.boy])).toEqual([['kayitlar/uzun.wav', boy], ['paket.json', 2]]);
  expect(l[1]!.veri).toBeGreaterThan(0xffffffff);
}, 60_000);
test('her kesme noktası reddedilir', async () => {
  const b = await ornek();
  for (let n = 0; n < b.length; n++) await expect(oku(b.subarray(0, n), n)).rejects.toThrow(ZipHatasi);
});
test('bayt bozulunca ya reddedilir ya da özet tutmaz, hiçbir zaman başka hata çıkmaz', async () => {
  const b = await ornek(), r = rast(7), asil = await oku(b);
  let ret = 0, sessiz = 0;
  for (let i = 0; i < 4000; i++) {
    const c = b.slice(), k = i < b.length ? i : tam(r, 0, b.length - 1);
    c[k] = c[k]! ^ tam(r, 1, 255);
    const l = await oku(c).catch((h: unknown) => { expect(h).toBeInstanceOf(ZipHatasi); return null; });
    if (!l) { ret++; continue; }
    if (l.every(g => crc32(c.subarray(g.veri, g.veri + g.boy)) === g.crc) && JSON.stringify(l) !== JSON.stringify(asil)) sessiz++;
  }
  expect(ret).toBeGreaterThan(1000);
  expect(sessiz).toBe(0);
});
test('40 kötü ad reddedilir', async () => {
  const kotu = ['', '/a', '\\a', 'C:\\a', 'C:/a', 'c:a', '../a', 'a/../b', '..', '.', './a', 'a/./b', 'a//b', 'a/', 'a\\b', '\\\\sunucu\\x', '//sunucu/x', 'a\0b', 'a\nb', 'a\x7f', 'a:b', 'a.wav:gizli', 'con', 'CON.wav', 'nul', 'a/aux.txt', 'prn', 'com1', 'LPT9.wav', 'com¹', 'conin$', 'a.', 'a ', 'a./b', ' a', 'a*b', 'a?b', 'a"b', 'a<b', 'a|b', 'a\u202egnp.exe', 'e\u0301', 'x'.repeat(2000)];
  expect(kotu.length).toBeGreaterThanOrEqual(40);
  for (const ad of kotu) { expect(zipAdiGecerli(ad), JSON.stringify(ad.slice(0, 30))).toBe(false); await expect(oku(elle([{ ad, veri: 'x' }])), ad.slice(0, 30)).rejects.toThrow(ZipHatasi); await expect(yap([[ad, metin('x')]])).rejects.toThrow(ZipHatasi); }
});
test('sıkıştırılmış, şifreli, çift adlı, örtüşen, taşan ve bomba paketler hızla reddedilir', async () => {
  const t = performance.now(), buyuk = elle([{ ad: 'a', veri: 'x' }]);
  const kotu: Uint8Array[] = [elle([{ ad: 'a', veri: 'x', yontem: 8 }]), elle([{ ad: 'a', veri: 'x', bayrak: 0x801 }]), elle([{ ad: 'a', veri: 'x', bayrak: 0x808 }]), elle([{ ad: 'Ses.wav' }, { ad: 'ses.WAV' }]), elle([{ ad: 'a', veri: 'xxxx' }, { ad: 'b', yer: 0 }]), elle([{ ad: 'a', yer: 0xfffffff0 }]), elle([{ ad: 'a', veri: 'x', boy: 0xfffffff0 }]), elle([{ ad: 'a', veri: 'x', yerelAd: 'b' }]), elle([{ ad: 'a', veri: 'x' }], { sayi: 65000 }), elle([{ ad: 'a', veri: 'x' }], { dizinYeri: 5 }), Buffer.concat([buyuk, Buffer.from('ek')]), Buffer.concat([Buffer.from('MZ önek'), buyuk]), new Uint8Array(1000)];
  kotu.push(elle(Array.from({ length: EN_COK_GIRIS + 1 }, (_, i) => ({ ad: `d${i}` }))));
  kotu.push(elle([{ ad: 'cekirdek', veri: 'x'.repeat(1000) }, ...Array.from({ length: 5000 }, (_, i) => ({ ad: `k${i}`, yer: 0 }))]));
  for (const [i, b] of kotu.entries()) await expect(oku(b), String(i)).rejects.toThrow(ZipHatasi);
  await expect(zipOku(async () => { throw new ZipHatasi('okunmamalı'); }, 2 ** 60)).rejects.toThrow(ZipHatasi);
  expect(performance.now() - t).toBeLessThan(2000);
});
test('boyu tutmayan dosya yazılmaz', async () => {
  const y = new ZipYazici(async () => {}, new Date());
  await expect(y.ekle('a', 5, [metin('abc')])).rejects.toThrow(ZipHatasi);
  await expect(new ZipYazici(async () => {}, new Date()).ekle('a', 2, [metin('abc')])).rejects.toThrow(ZipHatasi);
});
