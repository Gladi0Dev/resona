import { createHash } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import { mp4Oku, type Oku } from '../../src/ana/mp4.ts';
import { gorunenSonu, kaynakOku } from '../../src/ana/mp4-tablo.ts';
import { kutu, planla, sec, videoDenetle, videoYaz } from '../../src/ana/mp4-yaz.ts';
import { birles, FILM, KARE, kaynak, sesli, u32, yazi } from './mp4-ornek.ts';

describe('mp4 yazma', () => {
  test('4 GB üstü video: 64 bitlik yerler, büyük mdat, her kare doğru yerden', async () => {
    const boy = 45_000_000, k = kaynak({ boy }), src = await kaynakOku(k.oku, k.boy), s = sec(src), { s: ses } = sesli(s.sureSn), p = planla(src, s, ses);
    expect(p.boy).toBeGreaterThan(4.5e9);
    const oku: Oku = async (yer, n) => { const t = new Uint8Array(Math.max(0, Math.min(n, p.boy - yer))); if (yer < p.bas.length) t.set(p.bas.subarray(yer, yer + t.length)); return t; };
    const c = await kaynakOku(oku, p.boy), v = c.izler.find(i => i.tur === 'video')!, m = await mp4Oku(oku, p.boy);
    expect(v.t.n).toBe(KARE); expect(v.kesik).toBe(false); expect([...v.t.boy.subarray(0, KARE)].every(x => x === boy)).toBe(true);
    const araliklar = p.parcalar.map(x => { let n = 0; for (let i = x.ilk; i < x.son; i++) n += x.iz ? x.iz.t.boy[i]! : ses.boylar[i]!; return [x.yer, x.yer + n] as const; });
    expect(araliklar[0]![0]).toBe(p.bas.length); araliklar.forEach((x, i) => { if (i) expect(x[0]).toBe(araliklar[i - 1]![1]); }); expect(araliklar.at(-1)![1]).toBe(p.boy);
    for (const x of p.parcalar) if (x.iz) { let yer = x.yer; for (let i = x.ilk; i < x.son; i++) { expect(v.t.yer[i]).toBe(yer); yer += boy; } }
    expect(v.t.yer[KARE - 1]).toBeGreaterThan(0xffffffff);
    const a = m.izler.find(i => i.tur === 'ses')!;
    expect(a.sunumBas).toBe(1024); expect(a.paketler.length).toBe(ses.boylar.length); expect(a.paketler.at(-1)!.konum).toBeGreaterThan(4e9);
  });
  test('küçük video: bayt bayt aynı, denetim bozulmayı yakalar', async () => {
    const k = kaynak({ boy: 9000 }), src = await kaynakOku(k.oku, k.boy), s = sec(src), { s: ses, veri } = sesli(s.sureSn), p = planla(src, s, ses), c = new Uint8Array(p.boy);
    const o = await videoYaz(p, k.oku, async (y, n) => veri.subarray(y, y + n), async (v, y) => { c.set(v, y); }, () => {}, () => {}), oku: Oku = async (y, n) => c.slice(y, y + n);
    const h = createHash('sha256'); for (let i = 0; i < KARE; i++) h.update(await k.oku(k.bas.length + i * 9000, 9000));
    expect(o[0]!.sha256).toBe(h.digest('hex'));
    await videoDenetle(p, o, oku, c.length, () => {}, () => {});
    c[p.parcalar.find(x => x.iz)!.yer + 5]! ^= 1;
    await expect(videoDenetle(p, o, oku, c.length, () => {}, () => {})).rejects.toThrow(/görüntü/);
    expect(c.subarray(0, p.bas.length)).toEqual(p.bas);
  });
  test('çok parçalı düzenleme listesi aynen kalır, sesin boyu parçaların toplamıdır', async () => {
    const elst = kutu('elst', u32(0, 3, 500, 0xffffffff, 0x10000, 1000, 2, 0x10000, 1200, 52, 0x10000)), k = kaynak({ boy: 100, elst }), src = await kaynakOku(k.oku, k.boy), s = sec(src);
    expect(s.sureSn).toBeCloseTo(2.7, 9);
    const p = planla(src, s, sesli(s.sureSn).s), c = await kaynakOku(async (y, n) => p.bas.slice(y, y + n), p.boy).catch(() => null);
    const v = (c ?? src).izler.find(i => i.tur === 'video')!;
    expect(c).not.toBeNull(); expect(v.duzenleme).toEqual(src.izler[0]!.duzenleme); expect(gorunenSonu(v, FILM)).toBeCloseTo(2.7, 9);
  });
  test('düzenleme listesi görüntüden uzunsa ses görüntünün boyunda kalır; donuk kare ve boşluk sayılır', async () => {
    const boyu = async (...l: number[]): Promise<number> => { const k = kaynak({ boy: 100, elst: kutu('elst', u32(0, l.length / 3, ...l)) }); return sec(await kaynakOku(k.oku, k.boy)).sureSn; };
    const tam = await boyu(0, 0, 0x10000);
    expect(tam).toBeGreaterThan(3.9);
    expect(await boyu(7000, 0, 0x10000)).toBeCloseTo(tam, 9);
    expect(await boyu(500, 0xffffffff, 0x10000, 9000, 50, 0x10000)).toBeCloseTo(0.5 + tam - 2, 9);
    expect(await boyu(1000, 0, 0x10000, 2500, 25, 0)).toBeCloseTo(3.5, 9);
    expect(await boyu(1200, 0, 0x10000)).toBeCloseTo(1.2, 9);
  });
  test('kopya korumalı, dışarı bağlı ve görüntüsüz dosya nedenini söyler', async () => {
    for (const [a, ne] of [[{ boy: 100, kod: 'encv' }, /korumalı/], [{ boy: 100, dref: 0 }, /başka bir dosyada/], [{ boy: 100, kod: 'apcn' }, /görüntü bulunamadı/]] as const) { const k = kaynak(a), src = await kaynakOku(k.oku, k.boy); expect(() => sec(src)).toThrow(ne); }
  });
  test('konum bilgisi atılır, öteki etiketler kalır', async () => {
    const key = (s: string): Uint8Array => birles(u32(8 + s.length), yazi('mdta'), yazi(s)), deger = (no: number, s: string): Uint8Array => birles(u32(24 + s.length, no, 16 + s.length), yazi('data'), u32(1, 0), yazi(s));
    const meta = kutu('meta', kutu('hdlr', u32(0, 0), yazi('mdta'), new Uint8Array(13)), kutu('keys', u32(0, 2), key('com.apple.quicktime.location.ISO6709'), key('com.apple.quicktime.model')), kutu('ilst', deger(1, '+41.0+029.0/'), deger(2, 'Telefon')));
    const k = kaynak({ boy: 100, ek: [kutu('udta', kutu('\u00a9xyz', u32(0x000c15c7), yazi('+41.0+029.0/')), kutu('name', yazi('Film'))), meta] }), src = await kaynakOku(k.oku, k.boy), s = sec(src), p = planla(src, s, sesli(s.sureSn).s), metin = Buffer.from(p.bas).toString('latin1');
    expect(metin).not.toContain('+41.0'); expect(metin).toContain('Telefon'); expect(metin).toContain('Film'); expect(s.gidenler.join()).toMatch(/yerin bilgisi/);
  });
  test('bozuk tablolar çökmeden reddedilir', async () => {
    const k = kaynak({ boy: 50 }), b = new Uint8Array(k.boy); b.set(k.bas);
    let r = 12345; const zar = (n: number): number => { r = Math.imul(r ^ r >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return (r >>> 0) % n; };
    const kotu: string[] = [];
    for (let i = 0; i < 1500; i++) {
      const c = b.slice(); for (let j = 0; j < 1 + zar(3); j++) c[40 + zar(k.bas.length - 40)] = [0, 255, 127, zar(256)][zar(4)]!;
      try { const src = await kaynakOku(async (y, n) => c.slice(y, y + n), c.length), s = sec(src); if (s.sureSn < 60) planla(src, s, sesli(s.sureSn).s); } catch (e) { if (!(e instanceof RangeError) && (e as Error).constructor.name !== 'Mp4Hatasi') kotu.push(String((e as Error).stack)); }
    }
    expect(kotu).toEqual([]);
  });
});
