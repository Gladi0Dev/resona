import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { crc32 } from 'node:zlib';
import { afterAll, expect, test } from 'vitest';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import { crcSatiri, dosyaOzeti, kayitGunluguOku, kayitKurtar, kurtarmaMedyasi, sahipsizKayitlar, WavDosya } from '../../src/cekirdek/wavDosya.ts';
import { DEPO_BAYT, wavBasligiYaz, type Depo } from '../../src/cekirdek/wav.ts';
import { gecici, rast, sec, tam, temizle, yeni } from './uretec.ts';

const kok = gecici('kurtarma'), yer = path.join(kok, 'medya', 'kayit');
fs.mkdirSync(yer, { recursive: true });
afterAll(() => temizle(kok));

function kayit(kare: number, kanal: number, depo: Depo, blokKare: number, bitti = false): { id: string; wav: string; gunluk: string; ses: Buffer; satirlar: string[]; veriBas: number } {
  const id = yeni(), blok = DEPO_BAYT[depo] * kanal, ses = Buffer.alloc(kare * blok), bas = wavBasligiYaz({ oran: 48000, kanal, depo, kare: bitti ? kare : 0 });
  for (let i = 0; i < kare * kanal; i++) if (depo === 'f32') ses.writeFloatLE((i % 2 ** 23) / 2 ** 23, i * 4); else ses.writeIntLE(i % 2 ** 23, i * 3, 3);
  const satirlar = [crcSatiri({ tur: 'basla', kayit: id, oran: 48000, kanal, depo, veriBas: bas.length, aygit: 'sahte' })];
  for (let k = 0; k < kare; k += blokKare) { const p = ses.subarray(k * blok, Math.min(kare, k + blokKare) * blok); satirlar.push(crcSatiri({ tur: 'blok', bas: k * blok, bayt: p.length, crc: crc32(p).toString(16).padStart(8, '0'), tepe: 0.5 })); }
  if (bitti) satirlar.push(crcSatiri({ tur: 'bitti', kare, sha256: createHash('sha256').update(bas).update(ses).digest('hex') }));
  const wav = path.join(yer, `${id}.wav`), gunluk = path.join(yer, `${id}.gunluk.jsonl`);
  fs.writeFileSync(wav, Buffer.concat([bas, ses])); fs.writeFileSync(gunluk, satirlar.join(''));
  return { id, wav, gunluk, ses, satirlar, veriBas: bas.length };
}

test('250 yarım kayıt: CRC tuttuğu yere kadar örneği örneğine kurtarılır, asıl dosya değişmez', async () => {
  const r = rast(21); let bos = 0, kesik = 0;
  for (let n = 0; n < 250; n++) {
    const kanal = tam(r, 1, 2), depo = sec(r, ['f32', 's24'] as const), blokKare = tam(r, 100, 4800), kare = tam(r, 1, 20_000), k = kayit(kare, kanal, depo, blokKare), blok = DEPO_BAYT[depo] * kanal;
    let w = fs.readFileSync(k.wav), g = Buffer.from(k.satirlar.join('')), beklenen = kare;
    const bozulan = (konum: number): void => { beklenen = Math.min(beklenen, Math.floor(konum / blok / blokKare) * blokKare); };
    const gunlukte = (boy: number): void => { let t = 0, b = -1; for (const s of k.satirlar) { t += Buffer.byteLength(s); if (t > boy) break; b++; } beklenen = Math.min(beklenen, Math.max(0, b) * blokKare); };
    switch (n % 5) {
      case 0: { const c = tam(r, 0, w.length); w = w.subarray(0, c); if (c < k.veriBas + kare * blok) bozulan(Math.max(0, c - k.veriBas)); break; }
      case 1: { const c = tam(r, 0, kare * blok - 1); w = Buffer.from(w); if (w.subarray(k.veriBas + c).every(x => x === 0)) break; w.fill(0, k.veriBas + c); const ilk = k.ses.subarray(c).findIndex(x => x !== 0); bozulan(c + ilk); break; }
      case 2: { const c = tam(r, 0, g.length); g = g.subarray(0, c); gunlukte(c); break; }
      case 3: { const c = tam(r, 0, kare * blok - 1); w = Buffer.from(w); w[k.veriBas + c]! ^= 4; bozulan(c); break; }
      default: w = Buffer.concat([w, Buffer.alloc(tam(r, 0, 5000), 7)]);
    }
    fs.writeFileSync(k.wav, w); fs.writeFileSync(k.gunluk, g);
    const once = [await dosyaOzeti(k.wav), await dosyaOzeti(k.gunluk)], hedef = path.join(yer, `${yeni()}.wav`), s = await kayitKurtar(k.wav, k.gunluk, hedef);
    expect([await dosyaOzeti(k.wav), await dosyaOzeti(k.gunluk)]).toEqual(once);
    if (beklenen === 0) { expect(s, `tur ${n}`).toBeNull(); expect(fs.existsSync(hedef)).toBe(false); bos++; continue; }
    if (beklenen < kare) kesik++;
    expect(s, `tur ${n}`).toMatchObject({ kare: beklenen, kanal, depo, oran: 48000 });
    expect(await dosyaOzeti(hedef)).toEqual({ sha256: s!.sha256, boy: s!.boy });
    const d = await WavDosya.ac(hedef); expect(d.bilgi).toMatchObject({ kare: beklenen, kesik: false, uyarilar: [] }); d.kapat();
    const h = fs.readFileSync(hedef); expect(h.subarray(d.bilgi.veriBas, d.bilgi.veriBas + beklenen * blok).equals(k.ses.subarray(0, beklenen * blok))).toBe(true);
    expect(() => fs.openSync(hedef, 'r+')).toThrow();
    if (n % 5 === 4) expect(s!.dogrulanmayanKare).toBe(Math.floor((w.length - k.veriBas) / blok) - kare);
  }
  expect(kesik).toBeGreaterThan(60); expect(bos).toBeGreaterThan(3);
});
test('hedef varsa üstüne yazılmaz; kötü niyetli günlük bellek ayırtmaz', async () => {
  const k = kayit(1000, 1, 'f32', 100), var_ = path.join(yer, 'var.wav'); fs.writeFileSync(var_, 'dokunma');
  await expect(kayitKurtar(k.wav, k.gunluk, var_)).rejects.toThrow('EEXIST'); expect(fs.readFileSync(var_, 'utf8')).toBe('dokunma');
  const kotu = (l: object[]) => kayitGunluguOku(Buffer.from(l.map(crcSatiri).join('')));
  const bas = { tur: 'basla', oran: 48000, kanal: 1, depo: 'f32', veriBas: 104 };
  for (const x of [{ ...bas, kanal: 1e9 }, { ...bas, depo: '__proto__' }, { ...bas, depo: 'toString' }, { ...bas, veriBas: -5 }, { ...bas, oran: 1e308 }]) expect(kotu([x])).toMatchObject({ basla: null, bozukSatir: 1 });
  expect(kotu([bas, { tur: 'blok', bas: 0, bayt: 1e15, crc: '0' }])).toMatchObject({ bloklar: [], bozukSatir: 2 });
  expect(kotu([bas, { tur: 'blok', bas: 4, bayt: 4, crc: '0' }])).toMatchObject({ bloklar: [], bozukSatir: 2 });
});
test('sahipsiz kayıtlar bulunur, kurtarılan ikinci kez çıkmaz', async () => {
  for (const a of fs.readdirSync(yer)) { fs.chmodSync(path.join(yer, a), 0o666); fs.rmSync(path.join(yer, a)); }
  const a = kayit(1000, 1, 'f32', 100), b = kayit(500, 1, 'f32', 100, true), p = bosProje('x', 48000);
  expect(sahipsizKayitlar(kok, p).map(x => [x.kayit, x.bitti?.kare ?? null]).sort()).toEqual([[a.id, null], [b.id, 500]].sort());
  expect(sahipsizKayitlar(kok, p).find(x => x.kayit === b.id)!.bitti!.sha256).toBe((await dosyaOzeti(b.wav)).sha256);
  const id = yeni(), s = await kayitKurtar(a.wav, a.gunluk, path.join(yer, `${id}.wav`));
  expect(sahipsizKayitlar(kok, { ...p, medya: [kurtarmaMedyasi(id, a.id, s!, 'Kurtarılan', '2026-12-29T00:00:00Z')] }).map(x => x.kayit)).toEqual([b.id]);
});
test('WavDosya: dosya dışı sıfır, tepe piramidi diskten', async () => {
  const k = kayit(70_000, 2, 'f32', 4800, true), d = await WavDosya.ac(k.wav), t = await d.tepeUret();
  expect(d.oku(-2, 4)).toHaveLength(8); expect([...d.oku(-1, 2)]).toEqual([0, 0, 0, Math.fround(1 / 2 ** 23)]); expect([...d.oku(69_999, 2)].slice(2)).toEqual([0, 0]);
  const y = d.tepeler(t, 1, 0, 70_000, 7); expect(y[0]).toBe(Math.fround(1 / 2 ** 23)); expect(y[13]).toBe(Math.fround(139_999 / 2 ** 23)); d.kapat();
});
