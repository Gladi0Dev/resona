import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { hedefBul, onizle, paketAc, paketTani, paketYaz } from '../../src/ana/paket.ts';
import { Oturum, projeKunyesi, projeOzeti } from '../../src/ana/oturum.ts';
import { klasorYoluVar } from '../../src/ana/video-yolu.ts';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import { Depo } from '../../src/cekirdek/depo.ts';
import { alimKur, alimYerlestir, belgeKur, replikEkle, uygula, videoEkle } from '../../src/cekirdek/islemler.ts';
import { dahaYenisiAcilmis, donusHazirla, gidisIslemi, gidisManifesti } from '../../src/cekirdek/paket.ts';
import { paketMi } from '../../src/cekirdek/yol.ts';
import { paketMetni } from '../../src/arayuz/mantik/paket.ts';
import type { Medya, Proje } from '../../src/ortak/proje.ts';
import { gecici, ozet, sesMedyasi, temizle, yeni } from './../cekirdek/uretec.ts';

vi.mock('electron', () => ({ app: { isPackaged: false, getPath: () => '' }, ipcMain: { handle: () => {} }, BrowserWindow: class {}, session: {}, protocol: {}, net: {}, utilityProcess: {}, MessageChannelMain: class {} }));
let k = '';
beforeEach(() => { k = gecici('ana-paket'); });
afterEach(() => temizle(k));
const yaz = async (ad: string): Promise<string> => { const y = path.join(k, ad); await paketYaz(y, { manifest: gidisManifesti(bosProje('Bölüm', 48000), { kisi: 'Ayşe', karakterler: [], video: false }, yeni(), new Date().toISOString(), null), dosyalar: [], notlar: [] }, new AbortController().signal, () => {}); return y; };

test('paket adıyla ve içeriğiyle tanınır', async () => {
  for (const a of ['a.resonapaket', 'A.RESONAPAKET', 'a.resonapaket.zip', 'a.resonapaket (1)', 'a.resonapaket(2).zip']) expect(paketMi(a), a).toBe(true);
  for (const a of ['a.resona', 'a.zip', 'resonapaket', 'a.resonapaket.exe']) expect(paketMi(a), a).toBe(false);
  const y = await yaz('a.zip');
  expect(await paketTani(y)).toBe('paket');
  expect((await paketAc(y)).manifest.proje.ad).toBe('Bölüm');
  fs.writeFileSync(path.join(k, 'b.wav'), 'RIFF');
  expect(await paketTani(path.join(k, 'b.wav'))).toBeNull();
  expect(await paketTani(path.join(k, 'yok.wav'))).toBeNull();
  expect(await paketTani('\\\\sunucu\\x\\a.resonapaket')).toMatchObject({ ileti: expect.stringContaining('bu bilgisayara kopyala') });
  expect(fs.readdirSync(k).sort()).toEqual(['a.zip', 'b.wav']);
});
test('bozuk paket sade iletiyle reddedilir', async () => {
  const y = await yaz('a.resonapaket'), b = fs.readFileSync(y);
  for (const [i, v] of [Buffer.alloc(0), Buffer.from('MZ'), b.subarray(0, b.length - 1), Buffer.concat([b, b])].entries()) { const d = path.join(k, `${i}.resonapaket`); fs.writeFileSync(d, v); await expect(paketAc(d)).rejects.toThrow(/eksik ya da bozuk/); }
  await expect(paketAc(path.join(k, 'yok.resonapaket'))).rejects.toThrow(/bulunamadı/);
});
test('vazgeçilen paket iz bırakmaz, üstüne yazılacak dosyayı bozmaz', async () => {
  const y = await yaz('a.resonapaket'), b = fs.readFileSync(y), v = path.join(k, 'v'), iptal = new AbortController();
  fs.writeFileSync(v, Buffer.alloc(5e6)); iptal.abort();
  await expect(paketYaz(y, { manifest: (await paketAc(y)).manifest, dosyalar: [{ yol: 'video/v.mp4', kaynak: v, boy: 5e6, beklenen: null, koy: () => {} }], notlar: [] }, iptal.signal, () => {})).rejects.toThrow('Vazgeçildi.');
  expect(fs.readFileSync(y).equals(b)).toBe(true);
  expect(fs.readdirSync(k).sort()).toEqual(['a.resonapaket', 'v']);
});
test('eski özet dosyası geçerli kalır, proje kimliği yine de bulunur', () => {
  const d = Depo.olustur(path.join(k, 'p'), 'P', 48000), { id } = d.proje; d.kapat();
  expect(projeOzeti(path.join(k, 'p'), null)).toMatchObject({ ad: 'P' });
  expect(projeKunyesi(path.join(k, 'p'))).toMatchObject({ id, bag: null });
  expect(projeKunyesi(k)).toBeNull();
});
test('ileri tarihli paketin zamanı şimdiye kırpılır, geçmiş tarih olduğu gibi kalır', async () => {
  const y = await yaz('a.resonapaket'), { manifest: m } = await paketAc(y), once = Date.now();
  await paketYaz(y, { manifest: { ...m, yazildi: '9999-12-31T00:00:00.000Z' }, dosyalar: [], notlar: [] }, new AbortController().signal, () => {});
  const t = Date.parse((await paketAc(y)).manifest.yazildi); expect(t).toBeGreaterThanOrEqual(once); expect(t).toBeLessThanOrEqual(Date.now());
  await paketYaz(y, { manifest: { ...m, yazildi: '2020-01-01T00:00:00.000Z' }, dosyalar: [], notlar: [] }, new AbortController().signal, () => {});
  expect((await paketAc(y)).manifest.yazildi).toBe('2020-01-01T00:00:00.000Z');
});
test('ikisi de ileri tarihli iki paketten eskisi, yenisi açıldıktan sonra engellenir', async () => {
  const y = await yaz('a.resonapaket'), { manifest: m } = await paketAc(y), t = Date.now(), al = async (id: string, ileri: number): Promise<Awaited<ReturnType<typeof paketAc>>['manifest'] & { tur: 'gidis' }> => { await paketYaz(y, { manifest: { ...m, id, yazildi: new Date(t + ileri).toISOString() }, dosyalar: [], notlar: [] }, new AbortController().signal, () => {}); const { manifest } = await paketAc(y); if (manifest.tur !== 'gidis') throw new Error('gidiş değil'); return manifest; };
  const p2 = await al(yeni(), 300_000), o = bosProje('x', 48000), acik = uygula(o, gidisIslemi(o, p2).islem!, 'ileri'), p1 = await al(yeni(), 240_000); expect(Date.parse(p1.yazildi)).toBeGreaterThanOrEqual(Date.parse(p2.yazildi));
  expect(dahaYenisiAcilmis(acik, p1)).toBe(true); expect(dahaYenisiAcilmis(acik, await al(yeni(), 360_000))).toBe(false); expect('ham' in await al(yeni(), -1000)).toBe(false);
});
test('oyuncunun kendi dönüş paketi: kaynağın kopyası da bulunursa uyarılır, yönetmenin açık projesinde uyarı yok, kopya yoksa engellenir', async () => {
  const kaynak = path.join(k, 'kaynak'), bagli = path.join(k, 'bagli'), d = Depo.olustur(kaynak, 'Bölüm', 48000); d.uygula(replikEkle(d.proje, { giris: 1000, cikis: 50_000, metin: 'söz' })!); const g = gidisManifesti(d.proje, { kisi: 'Ayşe', karakterler: [], video: false }, yeni(), new Date().toISOString(), null); d.kapat();
  const b = Depo.olustur(bagli, 'Bölüm', 48000); b.uygula(gidisIslemi(b.proje, g).islem!); const s = sesMedyasi(20_000), m: Medya = { ...s, sha256: ozet(s.id) }, belge = belgeKur(m), o: Proje = uygula(b.proje, alimYerlestir(b.proje, { medya: m, belge, alim: alimKur(m, belge), replik: b.proje.replikler[0]!.id, konum: 1000 })!, 'ileri'); b.kapat();
  const { manifest } = donusHazirla(o, { kisi: 'Ayşe', hepsi: true }, yeni(), new Date().toISOString()), paket = { yol: path.join(k, 'd.resonapaket'), boy: 1, ani: 1, manifest, girisler: new Map() }, ac = (y: string): Oturum => Oturum.oku(y, { mainKlasor: '', yedek: null, yay: () => {}, miks: () => {} });
  const a = ac(bagli); for (const acik of [a, null]) { const h = await hedefBul(manifest, acik, () => [kaynak, bagli]); expect(h).toMatchObject({ hedef: 'baska', klasor: kaynak, engel: null, kopya: true }); expect(paketMetni(onizle(paket, h, yeni()), 'Bölüm')).toMatchObject({ dugme: 'Kayıtları ekle', odakVazgecte: true, satirlar: [{ yazi: expect.stringContaining('sen hazırladın'), uyari: true }, {}] }); }
  expect(await hedefBul(manifest, a, () => [bagli])).toMatchObject({ hedef: 'yok', engel: expect.stringContaining('sen hazırladın') }); await a.kapat();
  const y = ac(kaynak), h = await hedefBul(manifest, y, () => [kaynak, bagli]); expect(h).toMatchObject({ hedef: 'acik', engel: null }); expect('kopya' in h).toBe(false); await y.kapat();
});
test('paketteki video projede zaten etkinse güncellenecek video sayılmaz', () => {
  const video = { yol: 'video/v.mp4', boy: 10, sha256: ozet('v'), ad: 'v.mp4', bas: 0, ilkKare: 0 }, manifest = gidisManifesti(bosProje('Bölüm', 48000), { kisi: 'Ayşe', karakterler: [], video: true }, yeni(), new Date().toISOString(), video), paket = { yol: 'a.resonapaket', boy: 1, ani: 1, manifest, girisler: new Map() };
  const b0 = bosProje('Bölüm', 48000), bos = uygula(b0, gidisIslemi(b0, manifest).islem!, 'ileri'), videolu = (sha256: string): Proje => uygula(bos, videoEkle(bos, { id: yeni(), ad: 'v.mp4', konum: { tur: 'proje', yol: 'medya/video/v.mp4' }, boy: 10, sha256, tur: 'video' }, 48000)!, 'ileri'), bak = (proje: Proje | null) => { const o = onizle(paket, { hedef: proje ? 'acik' : 'yeni', klasor: null, proje, engel: null }, yeni()); return [o.gidis!.video, paketMetni(o).dugme]; };
  expect(bak(videolu(ozet('v')))).toEqual([false, null]); expect(bak(videolu(ozet('başka')))).toEqual([true, 'Projemi güncelle']); expect(bak(bos)).toEqual([true, 'Projemi güncelle']); expect(bak(null)).toEqual([true, 'Projeyi kur']);
  const p = videolu(ozet('v')); expect(bak({ ...p, videolar: p.videolar.map(v => ({ ...v, goster: false })) })).toEqual([true, 'Projemi güncelle']);
});
test('gidiş paketi önce oyuncu projesine gider; yalnız kaynağı bulunursa ayrı proje önerilir, açık olsa da', async () => {
  const kaynak = path.join(k, 'kaynak'), bagli = path.join(k, 'bagli'), d = Depo.olustur(kaynak, 'Bölüm', 48000), manifest = gidisManifesti(d.proje, { kisi: 'Ayşe', karakterler: [], video: false }, yeni(), new Date().toISOString(), null); d.kapat();
  const b = Depo.olustur(bagli, 'Bölüm', 48000); b.uygula(gidisIslemi(b.proje, manifest).islem!); b.kapat();
  const paket = { yol: path.join(k, 'a.resonapaket'), boy: 1, ani: 1, manifest, girisler: new Map() }, ac = (y: string): Oturum => Oturum.oku(y, { mainKlasor: '', yedek: null, yay: () => {}, miks: () => {} });
  const yeniMi = async (o: Oturum | null, l: string[]): Promise<void> => { const h = await hedefBul(manifest, o, () => l); expect(h).toEqual({ hedef: 'yeni', klasor: null, proje: null, engel: null, kopya: true }); expect(onizle(paket, h, yeni())).toMatchObject({ hedef: 'yeni', engel: null, kopya: true }); };
  await yeniMi(null, [kaynak]);
  expect(await hedefBul(manifest, null, () => [kaynak, bagli])).toMatchObject({ hedef: 'baska', klasor: bagli, engel: null });
  const o = ac(kaynak); await yeniMi(o, [kaynak]); expect(await hedefBul(manifest, o, () => [kaynak, bagli])).toMatchObject({ hedef: 'baska', klasor: bagli, engel: null }); await o.kapat();
  const a = ac(bagli); expect(await hedefBul(manifest, a, () => [kaynak, bagli])).toMatchObject({ hedef: 'acik', klasor: bagli, engel: null }); await a.kapat();
  const h = await hedefBul(manifest, null, () => []); expect(h).toEqual({ hedef: 'yeni', klasor: null, proje: null, engel: null }); expect('kopya' in onizle(paket, h, yeni())).toBe(false);
});
test('videonun üst bilgisindeki klasör yolu bulunur, görüntü verisi ve bağlantılar yanıltmaz', async () => {
  const kutu = (ad: string, ...b: Buffer[]): Buffer => { const v = Buffer.concat(b), h = Buffer.alloc(8); h.writeUInt32BE(v.length + 8); h.write(ad, 4, 'latin1'); return Buffer.concat([h, v]); }, y = path.join(k, 'v.mp4');
  const dene = async (...l: Buffer[]): Promise<boolean> => { fs.writeFileSync(y, Buffer.concat([kutu('ftyp', Buffer.from('isom')), ...l])); return klasorYoluVar(y); }, yol = 'D:\\Dublaj\\Ayşe Gül\\kurgu.prproj';
  for (const b of [Buffer.from(yol), Buffer.from(`\0${yol}`, 'utf16le'), Buffer.concat([Buffer.alloc(1), Buffer.from(yol, 'utf16le')]), Buffer.from('\\\\?\\E:\\Filmler\\Ayşe\\film.aep'), Buffer.from('file:///E:/Filmler/Ayse/film.mp4'), Buffer.from('"E:\\\\Filmler\\\\Ayse"'), Buffer.concat([Buffer.alloc(1024 * 1024 - 20), Buffer.from(yol)])]) expect(await dene(kutu('mdat', Buffer.alloc(50)), kutu('moov', kutu('udta', Buffer.alloc(4), b))), b.subarray(-40).toString()).toBe(true);
  expect(await dene(kutu('uuid', Buffer.alloc(16, 0xbe), Buffer.from(yol)))).toBe(true);
  const gurultu = Buffer.alloc(4e6); let t = 7; for (let i = 0; i < gurultu.length; i++) gurultu[i] = (t = Math.imul(t, 1103515245) + 12345 | 0) >>> 16;
  for (const l of [[kutu('mdat', Buffer.alloc(4), Buffer.from(yol))], [kutu('moov', Buffer.from('http://ns.adobe.com/xap/1.0/ https://ornek.com/a/b/c'))], [kutu('moov', gurultu)], [kutu('moov', Buffer.from('Saat 12:/ C: sürücü'))], [Buffer.alloc(9)]]) expect(await dene(...l)).toBe(false);
  expect(await klasorYoluVar(path.join(k, 'yok.mp4')).catch(() => 'hata')).toBe(false);
});
