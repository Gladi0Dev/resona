import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, expect, test, vi } from 'vitest';
import type { Medya } from '../../src/ortak/proje.ts';
import { Depo, DepoHatasi } from '../../src/cekirdek/depo.ts';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import * as I from '../../src/cekirdek/islemler.ts';
import { crcSatiri, dosyaOzeti, muhurle } from '../../src/cekirdek/wavDosya.ts';
import { gidisIslemi, gidisManifesti, paketBagi } from '../../src/cekirdek/paket.ts';
import { gecici, ozet, rast, rastgeleIslem, sec, temizle, wavYap, yeni } from './uretec.ts';

const kok = gecici('depo');
afterAll(() => temizle(kok));
const yer = (ad: string): string => path.join(kok, ad);
const nesiller = (k: string): string[] => fs.readdirSync(path.join(k, 'nesil')).filter(a => a.endsWith('.json')).sort();

test('SARTLAR 28 ve 33: 10.000 rastgele işlem, sık kapat/aç; ham dosyaların SHA-256\'sı değişmez, geri alma sürer', async () => {
  const k = yer('uzun'), r = rast(77);
  let d = Depo.olustur(k, 'Bölüm 3', 48000);
  const hamlar: { yol: string; sha: string; m: Medya }[] = [];
  for (let i = 0; i < 12; i++) {
    const id = yeni(), oran = sec(r, [44100, 48000]), b = wavYap(Float32Array.from({ length: 20_000 }, () => r() - 0.5), oran, 1, 'f32'), yol = path.join(k, 'medya', 'kayit', `${id}.wav`);
    fs.writeFileSync(yol, b, { flag: 'wx' }); muhurle(yol);
    hamlar.push({ yol, sha: ozet(b), m: { id, ad: 'k', konum: { tur: 'proje', yol: `medya/kayit/${id}.wav` }, boy: b.length, sha256: ozet(b), tur: 'kayit', ses: { oran, kanal: 1, ornekSayisi: 20_000, depo: 'f32' } } });
  }
  let sira = 0, islem = 0, acilis = 0;
  for (; islem < 10_000;) {
    const z = r();
    if (z < 0.12) d.geriAl(); else if (z < 0.2) d.yinele(); else {
      const i = rastgeleIslem(r, d.proje, () => hamlar[sira]?.m ?? { ...sec(r, hamlar).m, id: yeni() });
      if (!i) continue;
      d.uygula(i); if (sira < hamlar.length && d.proje.medya.some(m => m.id === hamlar[sira]!.m.id)) sira++;
    }
    islem++;
    if (islem % 1000 === 0) {
      const once = d.proje, ad = [d.geriAd, d.yineleAd]; d.kapat(); d = Depo.ac(k); acilis++;
      expect(d.proje).toEqual(once); expect([d.geriAd, d.yineleAd]).toEqual(ad); expect(d.rapor.uyarilar.filter(u => !u.includes('klip'))).toEqual([]);
    }
  }
  expect(acilis).toBe(10); expect(sira).toBe(12);
  const son = JSON.stringify(d.proje); let g = 0;
  while (d.geriAl()) g++;
  expect(g).toBeGreaterThan(300); expect(JSON.stringify(d.proje)).not.toBe(son);
  d.kapat(); d = Depo.ac(k);
  for (let i = 0; i < g; i++) expect(d.yinele()).toBe(true);
  const kume = (p: { medya: unknown[] }): object => ({ ...p, medya: p.medya.length, belgeler: 0, alimlar: 0 });
  expect(kume(d.proje)).toEqual(kume(JSON.parse(son)));
  d.kapat();
  for (const h of hamlar) expect((await dosyaOzeti(h.yol)).sha256).toBe(h.sha);
  expect(nesiller(k).length).toBeGreaterThanOrEqual(20);
});
test('kapatınca soru yok: kapatmadan ölen süreçte de her işlem durur', () => {
  const k = yer('olen'), d = Depo.olustur(k, 'x', 48000); d.kapat();
  const betik = `import { Depo } from ${JSON.stringify(new URL('../../src/cekirdek/depo.ts', import.meta.url).href)}; import * as I from ${JSON.stringify(new URL('../../src/cekirdek/islemler.ts', import.meta.url).href)};
    const d = Depo.ac(process.argv[1]); for (let i = 0; i < 40; i++) d.uygula(I.izEkle(d.proje, 'İz ' + i)); d.geriAl(); process.kill(process.pid, 'SIGKILL');`;
  spawnSync(process.execPath, ['--input-type=module', '-e', betik, k]);
  const e = Depo.ac(k); expect(e.proje.izler).toHaveLength(40); expect(e.rapor.islem).toBe(41); expect(e.rapor.uyarilar).toEqual([]); expect(e.yineleAd).toBe('İz ekle');
  expect(e.yinele()).toBe(true); expect(e.proje.izler.at(-1)!.ad).toBe('İz 39'); e.kapat();
});
test('kilit: ikinci açılış reddedilir, bakmak serbest, ölünce kalkar', () => {
  const k = yer('kilit'), d = Depo.olustur(k, 'x', 48000);
  expect(() => Depo.ac(k)).toThrow('başka bir pencerede açık');
  const s = Depo.ac(k, { salt: true }); expect(s.salt).toBeTruthy(); expect(() => s.uygula(I.izEkle(s.proje, 'a')!)).toThrow(DepoHatasi); s.kapat();
  const once = nesiller(k); d.kapat(); expect(nesiller(k)).toEqual(once);
  Depo.ac(k).kapat(); expect(() => Depo.olustur(k, 'y', 48000)).toThrow('zaten'); expect(() => Depo.ac(yer('yok'))).toThrow('yok');
  expect(() => d.uygula(I.izEkle(d.proje, 'a')!)).toThrow('kapalı');
});
test('adlı nokta: 1.000 işlem sonra aynısına dönülür, dönüş geri alınır, nesli silinmez', () => {
  const k = yer('nokta'), r = rast(4); let d = Depo.olustur(k, 'x', 48000);
  const yap = (n: number): void => { for (let i = 0; i < n;) { const x = rastgeleIslem(r, d.proje); if (x) { d.uygula(x); i++; } } };
  yap(100); d.nokta('Teslim 1'); const teslim = structuredClone(d.proje), dosya = d.noktalar()[0]!.dosya;
  for (let i = 0; i < 25; i++) { yap(40); d.nokta(`ara ${i}`); d.kapat(); d = Depo.ac(k); }
  expect(d.noktalar()).toHaveLength(26); expect(d.noktalar()[0]).toMatchObject({ ad: 'Teslim 1', dosya }); expect(nesiller(k)).toContain(`${dosya}.json`);
  const simdi = d.proje; expect(d.noktayaDon(dosya)).toBe(true);
  expect({ ...d.proje, medya: 0, belgeler: 0, alimlar: 0 }).toEqual({ ...teslim, medya: 0, belgeler: 0, alimlar: 0 });
  expect(d.geriAl()).toBe(true); expect(d.proje).toEqual(simdi);
  yap(5); expect(d.acilisaDon()).toBe(true); expect(d.proje.klipler).toEqual(simdi.klipler); d.kapat();
});
test('en az 20 nesil kalır, eskisi silinir, günlükler durur, geçmiş silinen nesilden de okunur', () => {
  const k = yer('buda'); let d = Depo.olustur(k, 'x', 48000);
  for (let i = 0; i < 30; i++) { d.uygula(I.izEkle(d.proje, `${i}`)!); d.kapat(); d = Depo.ac(k); }
  expect([21, 22]).toContain(nesiller(k).length);
  expect(fs.readdirSync(path.join(k, 'islem'))).toHaveLength(31);
  for (let i = 0; i < 30; i++) expect(d.geriAl()).toBe(true);
  expect(d.geriAl()).toBe(false); expect(d.proje.izler).toHaveLength(1); d.kapat();
});
test('yazılamayınca iş kaybolmaz: bellekte bekler, sonra yazılır; kapatmak hata söyler', () => {
  const k = yer('disk'), d = Depo.olustur(k, 'x', 48000), ic = d as unknown as { fd: number };
  const fd = ic.fd; ic.fd = 99_999;
  d.uygula(I.izEkle(d.proje, 'a')!); d.uygula(I.izEkle(d.proje, 'b')!);
  expect(d.diskte).toBe(false); expect(d.yazmaHatasi).toBeTruthy(); expect(d.proje.izler).toHaveLength(3);
  fs.renameSync(path.join(k, 'nesil'), path.join(k, 'nesil-')); expect(() => d.kapat()).toThrow('açık kaldı'); fs.renameSync(path.join(k, 'nesil-'), path.join(k, 'nesil'));
  ic.fd = fd; expect(d.bosalt()).toBe(true); d.kapat();
  const e = Depo.ac(k); expect(e.proje.izler.map(z => z.ad)).toEqual(['Özgün ses', 'a', 'b']); expect(e.rapor.uyarilar).toEqual([]); e.kapat();
});
test('bilinmeyen alanlar düzenleme ve yeniden açmadan sonra da dosyada', () => {
  const k = yer('artik'); let d = Depo.olustur(k, 'x', 48000); d.uygula(I.izEkle(d.proje, 'a')!); d.kapat();
  const ad = nesiller(k).at(-1)!, j = JSON.parse(fs.readFileSync(path.join(k, 'nesil', ad), 'utf8')); j.surum = [1, 4]; j.proje.izler[1].yeniOzellik = { a: [1] };
  const b = Buffer.from(JSON.stringify(j)); fs.writeFileSync(path.join(k, 'nesil', `000009-${ozet(b).slice(0, 32)}.json`), b);
  d = Depo.ac(k); expect(d.proje.izler[1]).not.toHaveProperty('yeniOzellik'); d.uygula(I.izEkle(d.proje, 'c')!); d.kapat();
  const s = JSON.parse(fs.readFileSync(path.join(k, 'nesil', nesiller(k).at(-1)!), 'utf8')); expect(s.proje.izler[1].yeniOzellik).toEqual({ a: [1] }); expect(s.surum).toEqual([1, 4]);
});
test('dışarıdan değişen .resona ve başka yerde yazılan nesil fark edilir, ikisi de kalır', () => {
  const k = yer('dis'); let d = Depo.olustur(k, 'Bölüm: 1', 48000);
  expect(fs.readdirSync(k)).toContain('Bölüm 1.resona'); d.kapat();
  fs.appendFileSync(path.join(k, 'Bölüm 1.resona'), ' '); d = Depo.ac(k); expect(d.rapor.disaridanDegismis).toBe(true);
  d.uygula(I.izEkle(d.proje, 'bizim')!);
  const j = JSON.parse(fs.readFileSync(path.join(k, 'nesil', nesiller(k).at(-1)!), 'utf8')); j.proje.ad = 'onların'; const b = Buffer.from(JSON.stringify(j)), onlar = `000002-${ozet(b).slice(0, 32)}`;
  fs.writeFileSync(path.join(k, 'nesil', `${onlar}.json`), b); d.kapat();
  expect(d.rapor.uyarilar.join()).toContain('İki sürüm de saklandı'); d = Depo.ac(k); expect(d.proje.izler.at(-1)!.ad).toBe('bizim'); expect(d.noktalar()[0]!.dosya).toBe(onlar); d.kapat();
});
test('yolCoz: olmayan, dışarı çıkan ve bağ üstünden geçen dosya null', () => {
  const k = yer('yol'), d = Depo.olustur(k, 'x', 48000), m = (yol: string) => ({ konum: { tur: 'proje', yol } }) as Medya;
  fs.writeFileSync(path.join(k, 'medya/kayit/a.wav'), 'x'); fs.mkdirSync(yer('gizli')); fs.writeFileSync(path.join(yer('gizli'), 'b.wav'), 'x'); fs.symlinkSync(yer('gizli'), path.join(k, 'medya', 'bag'), 'junction');
  expect(d.yolCoz(m('medya/kayit/a.wav'))).toBe(path.join(k, 'medya', 'kayit', 'a.wav'));
  for (const y of ['medya/kayit/yok.wav', 'medya/bag/b.wav', 'medya/../../gizli/b.wav', 'medya/kayit']) expect(d.yolCoz(m(y)), y).toBeNull();
  expect(d.yolCoz({ konum: { tur: 'dis', ad: 'x', ipucu: path.join(k, 'medya/kayit/a.wav') } } as Medya)).toBeNull();
  d.kapat(); fs.rmdirSync(path.join(k, 'medya', 'bag'));
});
test('B08: binlerce günlüklük zincir hızlı açılır', () => {
  const k = yer('zincir'), d = Depo.olustur(k, 'x', 48000); d.kapat();
  let onceki = nesiller(k)[0]!.slice(0, -5);
  for (let i = 2; i <= 2001; i++) { const kok = `${String(i).padStart(6, '0')}-${ozet(String(i)).slice(0, 32)}`; fs.writeFileSync(path.join(k, 'islem', `${kok}.gunluk`), crcSatiri({ tur: 'bas', bicim: 1, nesil: kok, onceki, n: 0 })); onceki = kok; }
  const t = performance.now(), s = Depo.ac(k, { salt: true }); expect(s.proje.izler).toHaveLength(1); s.kapat(); expect(performance.now() - t).toBeLessThan(4000);
});
test('B33: projenin klasörü dışarı bağlıysa salt okunur açılır ve nedeni söylenir; eksik klasör yeniden kurulur', () => {
  const k = yer('bagli'), dis = yer('dis-disk'); Depo.olustur(k, 'x', 48000).kapat(); fs.mkdirSync(dis);
  const kayit = path.join(k, 'medya', 'kayit'); fs.rmdirSync(kayit); let d = Depo.ac(k); expect(d.salt).toBeNull(); expect(fs.existsSync(kayit)).toBe(true); d.kapat();
  fs.rmdirSync(kayit); fs.symlinkSync(dis, kayit, 'junction');
  d = Depo.ac(k); expect(d.salt).toContain('“medya/kayit”'); expect(() => d.uygula(I.izEkle(d.proje, 'a')!)).toThrow(DepoHatasi); d.kapat(); expect(fs.readdirSync(dis)).toEqual([]);
  fs.rmdirSync(kayit); fs.mkdirSync(kayit); d = Depo.ac(k); expect(d.salt).toBeNull(); d.kapat();
});
test('B33: hazır bırakılmış sabit bağlar üzerinden proje dışındaki dosya değişmez', () => {
  const k = yer('sabit'), kurban = (ad: string): string => { const y = yer(`kurban-${ad}`); return y; };
  let d = Depo.olustur(k, 'x', 48000); d.nokta('bir'); d.kapat();
  const yeniAd = fs.readdirSync(k).find(a => a.endsWith('.resona'))! + '.yeni', gunluk = path.join(k, 'islem', fs.readdirSync(path.join(k, 'islem')).at(-1)!), nokta = path.join(k, 'nesil', 'noktalar.jsonl');
  fs.writeFileSync(kurban('a'), 'dokunma'); fs.linkSync(kurban('a'), path.join(k, yeniAd)); fs.linkSync(gunluk, kurban('b')); fs.linkSync(nokta, kurban('c'));
  const once = ['a', 'b', 'c'].map(a => fs.readFileSync(kurban(a), 'utf8'));
  d = Depo.ac(k); d.uygula(I.izEkle(d.proje, 'z')!); d.nokta('iki'); d.kapat();
  expect(['a', 'b', 'c'].map(a => fs.readFileSync(kurban(a), 'utf8'))).toEqual(once);
  d = Depo.ac(k); expect(d.proje.izler).toHaveLength(2); expect(d.noktalar().map(x => x.ad)).toEqual(['bir', 'iki']); d.kapat();
});
test('değişiklik yokken yeni dönüş noktası konmaz, değişince konur; kapatıp açmak değişiklik sayılmaz', () => {
  const k = yer('noktaTek'); let d = Depo.olustur(k, 'x', 48000);
  expect(d.nokta('bir')).toBe(true); expect(d.nokta('bir')).toBe(false); expect(d.noktalar()).toHaveLength(1); d.kapat();
  d = Depo.ac(k); expect(d.nokta('bir')).toBe(false); d.uygula(I.izEkle(d.proje, 'z')!); expect(d.nokta('iki')).toBe(true); expect(d.nokta('iki')).toBe(false);
  d.geriAl(); expect(d.nokta('üç')).toBe(true); expect(d.noktalar().map(x => x.ad)).toEqual(['bir', 'iki', 'üç']); d.kapat();
});
test('proje kurulamayınca sistemin hata kodu kaybolmaz', () => {
  const kur = vi.spyOn(fs, 'mkdirSync').mockImplementationOnce(() => { throw Object.assign(new Error('EPERM: operation not permitted'), { code: 'EPERM' }); });
  try { let h: unknown; try { Depo.olustur(yer('kurulmaz'), 'x', 48000); } catch (e) { h = e; } expect(h).toMatchObject({ code: 'EPERM' }); expect(h).not.toBeInstanceOf(DepoHatasi); } finally { kur.mockRestore(); }
});
test('B70: yazma izni olmayan klasör salt okunur açılır', () => {
  const k = yer('izinsiz'); Depo.olustur(k, 'x', 48000).kapat();
  const ac_ = vi.spyOn(fs, 'openSync');
  try {
    for (const kod of ['EPERM', 'EACCES', 'EROFS']) {
      const asil = ac_.getMockImplementation(); ac_.mockImplementationOnce(() => { throw Object.assign(new Error(kod), { code: kod }); }); expect(asil).toBeUndefined();
      const d = Depo.ac(k); expect(d.salt).toBe('Bu klasöre yazılamıyor. Dinleyebilirsin, değiştiremezsin.'); expect(d.proje.izler).toHaveLength(1); expect(() => d.uygula(I.izEkle(d.proje, 'a')!)).toThrow('yazılamıyor'); d.kapat();
    }
  } finally { ac_.mockRestore(); }
});
test('B08: özet için açarken süre sınırı klip × işlem maliyetini de keser; süre yetince proje aynıdır', () => {
  const k = yer('agir'), d = Depo.olustur(k, 'agir', 48000), r = rast(5);
  for (let i = 0; i < 40; i++) d.uygula(I.izEkle(d.proje, `iz ${i}`)!);
  const ilk = d.proje.izler.at(-1)!.id; for (let i = 0; i < 300; i++) d.uygula(I.izDegistir(d.proje, ilk, { kazanc: -(r() * 20) }, 'k')!);
  const p = d.proje, once = fs.readdirSync(path.join(k, 'nesil')).length;
  expect(Depo.ac(k, { salt: true, sure: 60_000 }).proje).toEqual(p); expect(Depo.ac(k, { salt: true }).proje).toEqual(p);
  let h: unknown; try { Depo.ac(k, { salt: true, sure: -1 }); } catch (e) { h = e; }
  expect(h).toBeInstanceOf(DepoHatasi); expect((h as DepoHatasi).kod).toBe('uzun'); expect(fs.readdirSync(path.join(k, 'nesil')).length).toBe(once); d.kapat();
});

test('eski demo adıyla kaydedilmiş proje açılır, düzenlenir ve kapanıp yeniden açılınca aynı kalır', () => {
  const k = yer('eski-ad'); let d = Depo.olustur(k, 'Eski proje', 48000);
  const kayitli = (): void => { const m: Medya = { id: yeni(), ad: 'k', konum: { tur: 'proje', yol: `medya/kayit/${yeni()}.wav` }, boy: 48044, sha256: '0'.repeat(64), tur: 'kayit', ses: { oran: 48000, kanal: 1, ornekSayisi: 12000, depo: 'f32' } }; const b = I.belgeKur(m); d.uygula(I.alimYerlestir(d.proje, { medya: m, belge: b, alim: I.alimKur(m, b), replik: null, konum: 48000 })!); };
  kayitli(); d.kapat(); d = Depo.ac(k); kayitli(); const once = d.proje; d.kapat();
  const eski = (s: string): string => s.replace(/"resona(-proje|\.(?:kayit|srtMetni|ayri))"/g, '"dublor$1"'), [n] = nesiller(k), kokAd = n!.slice(0, -5);
  const ham = eski(fs.readFileSync(path.join(k, 'nesil', n!), 'utf8')), yeniKok = `${kokAd.slice(0, 7)}${ozet(Buffer.from(ham)).slice(0, 32)}`;
  const gunluk = fs.readFileSync(path.join(k, 'islem', `${kokAd}.gunluk`), 'utf8').trim().split('\n').map(s => crcSatiri(JSON.parse(eski(s.slice(9)).replaceAll(kokAd, yeniKok)))).join('');
  expect(gunluk).toContain('"dublor.kayit"'); expect(ham).toContain('"dublor-proje"');
  fs.rmSync(path.join(k, 'nesil', n!)); fs.rmSync(path.join(k, 'islem', `${kokAd}.gunluk`)); fs.rmSync(path.join(k, 'resona.kilit'), { force: true });
  fs.rmSync(path.join(k, fs.readdirSync(k).find(a => a.endsWith('.resona'))!));
  fs.writeFileSync(path.join(k, 'nesil', `${yeniKok}.json`), ham); fs.writeFileSync(path.join(k, 'islem', `${yeniKok}.gunluk`), gunluk); fs.writeFileSync(path.join(k, 'Eski proje.dublor'), ham); fs.writeFileSync(path.join(k, 'dublor.kilit'), '');
  d = Depo.ac(k); expect(d.rapor.uyarilar).toEqual([]); expect(d.salt).toBe(null); expect(d.proje).toEqual(once);
  kayitli(); const son = d.proje; d.kapat(); d = Depo.ac(k); expect(d.proje).toEqual(son); d.kapat();
  expect(fs.readdirSync(k).filter(a => /\.(resona|dublor|kilit)$/.test(a)).sort()).toEqual(['Eski proje.dublor', 'dublor.kilit']);
});
test('paketin kurduğu proje geri alınamaz, sonrası ve güncelleme alınır; yineledikten ve kapatıp açtıktan sonra da', () => {
  let y = bosProje('Bölüm', 48000); y = I.uygula(y, I.replikEkle(y, { giris: 0, cikis: 48000, metin: 'söz' })!, 'ileri');
  const paket = (): ReturnType<typeof gidisManifesti> => gidisManifesti(y, { kisi: 'Ayşe', karakterler: [], video: false }, yeni(), new Date().toISOString(), null), k = yer('bag');
  let d = Depo.olustur(k, 'Bölüm', 48000); d.uygula(gidisIslemi(d.proje, paket()).islem!);
  const taban = d.proje, durur = (): void => { const { surum } = d; expect(d.geriAd).toBeNull(); expect(d.geriAl()).toBe(false); expect(d.surum).toBe(surum); expect(d.proje).toEqual(taban); expect(paketBagi(d.proje)).not.toBeNull(); };
  durur(); d.uygula(I.izEkle(d.proje, 'z')!); expect(d.geriAl()).toBe(true); durur(); expect(d.yinele()).toBe(true); expect(d.geriAl()).toBe(true); durur();
  d.kapat(); d = Depo.ac(k); durur(); expect(d.yinele()).toBe(true); expect(d.geriAl()).toBe(true); durur();
  y = I.uygula(y, I.replikDegistir(y, y.replikler[0]!.id, { metin: 'yeni söz' })!, 'ileri'); d.uygula(gidisIslemi(d.proje, paket()).islem!);
  expect(d.geriAd).toBe('Paketle güncelle'); d.kapat(); d = Depo.ac(k); expect(d.geriAl()).toBe(true); durur(); d.kapat();
});
