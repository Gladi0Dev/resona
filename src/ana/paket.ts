import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Kimlik, Medya, Proje } from '../ortak/proje.ts';
import type { Islem } from '../ortak/sozlesme.ts';
import type { DonusManifesti, GidisAyari, GidisManifesti, DonusAyari, PaketManifesti, PaketOnizleme, PaketSonucu } from '../ortak/paket.ts';
import { bosProje } from '../cekirdek/bosProje.ts';
import { Depo } from '../cekirdek/depo.ts';
import { islemKur, uygula } from '../cekirdek/islemler.ts';
import { dahaYenisiAcilmis, donusHazirla, donusIslemi, donusPlani, donusSayilari, gidisIslemi, gidisManifesti, PAKET_ICERIGI, paketBagi, PaketHatasi, paketOku, paketVideoAdi, sesinAraligi } from '../cekirdek/paket.ts';
import { guvenliJson, SemaHatasi, semaOku, TABLOLAR } from '../cekirdek/sema.ts';
import { paketMi, projeDosyasiMi } from '../cekirdek/yol.ts';
import { ZipHatasi, zipOku, ZipYazici, type ZipGirisi } from '../cekirdek/zip.ts';
import { ondalik } from './aktarNotu.ts';
import { KullaniciHatasi } from './ipc.ts';
import { bayrakla, mp4Ac, muhurle, wavBilgisi } from './medya.ts';
import { projeKunyesi, type Oturum, type VideoHazirligi } from './oturum.ts';
import { ARA_LISTE, araSil, araSupur } from './temizlik.ts';
import { klasorYoluVar } from './video-yolu.ts';

const DILIM = 1024 * 1024, EN_COK_MANIFEST = 32 * 1024 * 1024, EN_COK_DIZIN = 16 * 1024 * 1024, PAY = 50e6, BOSALT = 32 * 1024 * 1024;
const kisa = (yol: string): string => { const ad = path.basename(yol); return ad.length > 80 ? `${ad.slice(0, 80)}…` : ad; };
const vazgec = (iptal: AbortSignal): void => { if (iptal.aborted) throw new KullaniciHatasi('vazgecildi', 'Vazgeçildi.'); };
const adet = (n: number, ad: string): string => `${n} ${ad}`;

async function* oku(d: fs.promises.FileHandle, bas: number, boy: number, iptal: AbortSignal): AsyncGenerator<Buffer> {
  const t = Buffer.allocUnsafe(Math.min(DILIM, Math.max(1, boy)));
  for (let n = 0; n < boy;) {
    vazgec(iptal);
    const { bytesRead } = await d.read(t, 0, Math.min(t.length, boy - n), bas + n);
    if (!bytesRead) return;
    n += bytesRead;
    yield t.subarray(0, bytesRead);
  }
}
async function tamYaz(d: fs.promises.FileHandle, v: Uint8Array, konum: number): Promise<void> { for (let o = 0; o < v.length;) o += (await d.write(v, o, v.length - o, konum + o)).bytesWritten; }
async function yerineKoy(gecici: string, hedef: string): Promise<void> {
  for (let i = 0; ; i++) try { return await fs.promises.rename(gecici, hedef); } catch (e) {
    if (i >= 4 || !['EPERM', 'EACCES', 'EBUSY'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e;
    await new Promise(c => setTimeout(c, 250));
  }
}

export interface PaketYazisi { manifest: PaketManifesti; dosyalar: { yol: string; kaynak: string; boy: number; beklenen: string | null; koy(sha256: string, boy: number): void }[]; notlar: string[] }
export const paketBoyu = (y: PaketYazisi): number => y.dosyalar.reduce((n, d) => n + d.boy, 0) + PAY;
export async function paketYaz(hedef: string, y: PaketYazisi, iptal: AbortSignal, ilerle: (oran: number) => void): Promise<{ degisen: number }> {
  const gecici = `${hedef}.${randomUUID()}.yarim`, d = await fs.promises.open(gecici, 'wx+'), toplam = Math.max(1, y.dosyalar.reduce((n, x) => n + x.boy, 0));
  let tamam = false, yazilan = 0, degisen = 0, son = 0;
  try {
    const z = new ZipYazici((b, k) => tamYaz(d, b, k), new Date());
    for (const x of y.dosyalar) {
      const g = await fs.promises.open(x.kaynak, 'r'), h = createHash('sha256');
      try {
        const { size } = await g.stat();
        await z.ekle(x.yol, size, (async function* () { for await (const b of oku(g, 0, size, iptal)) { h.update(b); yazilan += b.length; const t = performance.now(); if (t - son > 100) { son = t; ilerle(Math.min(0.99, yazilan / toplam)); } yield b; } })());
        const sha256 = h.digest('hex');
        if (x.beklenen !== null && x.beklenen !== sha256) degisen++;
        x.koy(sha256, size);
      } finally { await g.close(); }
      if (y.manifest.tur === 'gidis' && await klasorYoluVar(x.kaynak)) y.notlar.push('Videonun içinde bir klasör yolu yazılı, bilgisayarındaki kullanıcı adın görünebilir. Paylaşmak istemiyorsan paketi videosuz hazırla.');
    }
    const m = Buffer.from(JSON.stringify(y.manifest));
    if (m.length > EN_COK_MANIFEST) throw new KullaniciHatasi('buyuk', 'Bu proje bir pakete sığmıyor.');
    await z.ekle(PAKET_ICERIGI, m.length, [m]);
    await z.bitir();
    await d.sync();
    vazgec(iptal);
    const boy = (await d.stat()).size;
    if ((await zipOku((k, n) => araOku(d, k, n), boy)).length !== y.dosyalar.length + 1) throw new Error('Yazılan paket okunamadı.');
    await d.close();
    await yerineKoy(gecici, hedef);
    tamam = true;
    return { degisen };
  } finally { if (!tamam) { await d.close().catch(() => {}); await fs.promises.rm(gecici, { force: true }).catch(() => {}); } }
}
export async function paketHedefi(hedef: string, medyaKlasoru: string): Promise<void> {
  const gercek = (y: string): Promise<string> => fs.promises.realpath(y).catch(() => path.resolve(y)), g = path.relative(await gercek(medyaKlasoru), path.join(await gercek(path.dirname(hedef)), path.basename(hedef)));
  if (!g.startsWith('..') && !path.isAbsolute(g)) throw new KullaniciHatasi('hedef', 'Projenin medya klasörüne yazılamaz. Başka bir klasör seç.');
  if ((await fs.promises.stat(hedef).catch(() => null))?.isDirectory()) throw new KullaniciHatasi('hedef', 'Bu adda bir klasör var. Başka bir ad ver.');
}
async function araOku(d: fs.promises.FileHandle, konum: number, n: number): Promise<Uint8Array> {
  const t = new Uint8Array(n);
  let o = 0;
  while (o < n) { const { bytesRead } = await d.read(t, o, n - o, konum + o); if (!bytesRead) break; o += bytesRead; }
  return t.subarray(0, o);
}

export function gidisYazisi(o: Oturum, a: GidisAyari): PaketYazisi {
  const p = o.proje, var_ = new Set(p.karakterler.map(k => k.id)), notlar: string[] = [];
  if (!a.kisi.trim()) throw new KullaniciHatasi('kisi', 'Paketin kime gideceğini yaz.');
  if (a.karakterler.some(k => !var_.has(k))) throw new KullaniciHatasi('karakterYok', 'Seçtiğin kişilerden biri projede artık yok. Yeniden seç.');
  if (!p.replikler.some(r => r.metin.trim())) throw new KullaniciHatasi('bos', 'Projede henüz replik yok. Önce altyazıyı ekle.');
  const v = a.video ? p.videolar.find(x => x.goster) : undefined, m = v && p.medya.find(x => x.id === v.medya), kaynak = m && o.depo.yolCoz(m);
  if (a.video && !v) notlar.push('Projede video olmadığı için paket videosuz.');
  else if (a.video && !kaynak) throw new KullaniciHatasi('videoYok', 'Video dosyası projenin klasöründe bulunamadı.');
  const video = v && m && kaynak ? { yol: paketVideoAdi(m.ad, /\.mov$/i.test(kaynak) ? 'mov' : 'mp4'), boy: m.boy, sha256: '', ad: m.ad, bas: v.bas, ilkKare: v.ilkKare } : null;
  return { notlar, manifest: gidisManifesti(p, a, randomUUID(), new Date().toISOString(), video), dosyalar: video && kaynak && m ? [{ yol: video.yol, kaynak, boy: m.boy, beklenen: m.sha256, koy: (sha256, boy) => { video.sha256 = sha256; video.boy = boy; } }] : [] };
}
export function donusYazisi(o: Oturum, a: DonusAyari & { yalniz?: ReadonlySet<Kimlik> }): PaketYazisi {
  if (!a.kisi.trim()) throw new KullaniciHatasi('kisi', 'Kendi adını yaz.');
  let h: ReturnType<typeof donusHazirla>;
  try { h = donusHazirla(o.proje, a, randomUUID(), new Date().toISOString(), m => o.depo.yolCoz(m) !== null); } catch (e) { throw e instanceof PaketHatasi ? new KullaniciHatasi('bagYok', e.message) : e; }
  if (!h.dosyalar.length) throw new KullaniciHatasi('bos', h.eksik ? 'Kayıtların ses dosyaları projenin klasöründe bulunamadı.' : h.sahipsiz ? 'Kayıtların hiçbiri bir repliğe bağlı değil. Önce bağla, sonra gönder.' : 'Henüz kayıt yok.');
  const notlar = [h.eksik ? `${adet(h.eksik, 'kaydın')} ses dosyası bulunamadı, pakete girmedi.` : '', h.sahipsiz ? `${adet(h.sahipsiz, 'kayıt')} bir repliğe bağlı olmadığı için pakete girmedi.` : '', h.disSes ? 'Dışarıdan eklediğin sesler pakete girmez, yalnız kayıtların gider.' : ''].filter(Boolean);
  return { notlar, manifest: h.manifest, dosyalar: h.dosyalar.map((d, i) => ({ yol: d.yol, kaynak: o.depo.yolCoz(d.medya)!, boy: d.medya.boy, beklenen: d.medya.sha256, koy: (sha256, boy) => { const x = h.manifest.alimlar[i]!.dosya; x.sha256 = sha256; x.boy = boy; } })) };
}

export interface AcikPaket { yol: string; boy: number; ani: number; manifest: PaketManifesti; girisler: Map<string, ZipGirisi> }
export async function paketAc(yol: string): Promise<AcikPaket> {
  let s: fs.Stats;
  try { s = await fs.promises.stat(yol); } catch { throw new KullaniciHatasi('dosyaYok', `“${kisa(yol)}” bulunamadı ya da okunamıyor.`); }
  if (!s.isFile()) throw new KullaniciHatasi('dosyaDegil', `“${kisa(yol)}” bir paket dosyası değil.`);
  try {
    return await bayrakla(yol, async (al, boy) => {
      const girisler = new Map((await zipOku(al, boy)).map(g => [g.ad, g])), g = girisler.get(PAKET_ICERIGI);
      if (!g || g.boy > EN_COK_MANIFEST) throw new ZipHatasi('paket bilgisi yok');
      const b = await al(g.veri, g.boy);
      if (b.length !== g.boy) throw new ZipHatasi('paket bilgisi yarım');
      const manifest = paketOku(guvenliJson(b)), simdi = Date.now();
      if (Date.parse(manifest.yazildi) > simdi) { manifest.ham = manifest.yazildi; manifest.yazildi = new Date(simdi).toISOString(); }
      return { yol, boy, ani: s.mtimeMs, girisler, manifest };
    });
  } catch (e) {
    if (e instanceof PaketHatasi && e.kod === 'yeniSurum') throw new KullaniciHatasi('yeniSurum', e.message);
    if (!(e instanceof ZipHatasi || e instanceof SemaHatasi || e instanceof PaketHatasi)) throw e;
    console.warn('Paket reddedildi:', e.message);
    throw new KullaniciHatasi('paketBozuk', `“${kisa(yol)}” eksik ya da bozuk. Yeniden indir, olmazsa gönderenden yeniden iste.`);
  }
}
const gercekBoy = (p: AcikPaket, d: { yol: string; boy: number }): number => p.girisler.get(d.yol)?.boy === d.boy ? d.boy : 0;
async function cikar(p: AcikPaket, ad: string, boy: number, sha256: string, hedef: string, iptal: AbortSignal): Promise<boolean> {
  const g = p.girisler.get(ad);
  if (!g || g.boy !== boy) return false;
  const d = await fs.promises.open(p.yol, 'r');
  let c: fs.promises.FileHandle | null = null, tamam = false;
  try {
    c = await fs.promises.open(hedef, 'wx');
    const h = createHash('sha256');
    let n = 0, bosalan = 0;
    for await (const b of oku(d, g.veri, boy, iptal)) { h.update(b); await tamYaz(c, b, n); n += b.length; if (n - bosalan >= BOSALT) { await c.datasync(); bosalan = n; } }
    tamam = n === boy && h.digest('hex') === sha256;
    if (tamam) await c.sync();
    return tamam;
  } finally { await d.close(); if (c) { await c.close(); if (!tamam) await fs.promises.rm(hedef, { force: true }).catch(() => {}); } }
}

async function zipAdlari(yol: string): Promise<string[]> {
  return bayrakla(yol, async (al, boy) => {
    const b = await al(0, 4);
    if (b.length < 4 || b[0] !== 0x50 || b[1] !== 0x4b || b[2] !== 3 || b[3] !== 4) return [];
    try { return (await zipOku(al, boy)).map(g => g.ad); } catch (e) { if (!(e instanceof ZipHatasi)) throw e; }
    const n = Math.min(boy, 65557), s = Buffer.from(await al(boy - n, n)), k = s.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
    if (k < 0 || k + 22 > s.length) return [];
    const uz = s.readUInt32LE(k + 12), d = uz <= EN_COK_DIZIN ? Buffer.from(await al(s.readUInt32LE(k + 16), uz)) : Buffer.alloc(0), l: string[] = [];
    for (let i = 0; i + 46 <= d.length && d.readUInt32LE(i) === 0x02014b50 && l.length < 100_000;) { const a = d.readUInt16LE(i + 28); l.push(d.toString('utf8', i + 46, i + 46 + a)); i += 46 + a + d.readUInt16LE(i + 30) + d.readUInt16LE(i + 32); }
    return l;
  });
}
export async function paketTani(yol: string): Promise<'paket' | { ileti: string } | null> {
  if (/^\\\\[^?.\\]/.test(yol)) return paketMi(path.basename(yol)) ? { ileti: 'Ağdaki paket doğrudan açılmaz. Önce bu bilgisayara kopyala, oradan aç.' } : null;
  if (!path.isAbsolute(yol) || /^\\\\/.test(yol)) return null;
  try {
    if ((await fs.promises.stat(yol)).isDirectory()) {
      const l = await fs.promises.readdir(yol), ad = l.find(projeDosyasiMi) ?? l.find(paketMi);
      return ad ? { ileti: `Bu klasörün içindeki “${kisa(ad)}” dosyasını aç.` } : null;
    }
    if (paketMi(path.basename(yol))) return 'paket';
    const l = await zipAdlari(yol);
    if (l.includes(PAKET_ICERIGI)) return 'paket';
    const ad = l.find(a => projeDosyasiMi(a) || paketMi(a));
    return ad ? { ileti: `Önce zip’i klasöre çıkar, sonra içindeki “${kisa(ad)}” dosyasını aç.` } : null;
  } catch { return paketMi(path.basename(yol)) ? 'paket' : null; }
}

export interface PaketHedefi { hedef: PaketOnizleme['hedef']; klasor: string | null; proje: Proje | null; engel: string | null; kopya?: true }
const kHz = (oran: number): string => `${ondalik(oran / 1000).replace(/,0$/, '')} kHz`;
export async function hedefBul(m: PaketManifesti, acik: Oturum | null, klasorler: () => string[]): Promise<PaketHedefi> {
  type Yer = { klasor: string; id: Kimlik; bag: Kimlik | null; proje: Proje | null; son: number };
  const l: Yer[] = acik ? [{ klasor: acik.klasor, id: acik.proje.id, bag: paketBagi(acik.proje)?.proje ?? null, proje: acik.proje, son: Infinity }] : [], hedefId = m.proje.id;
  const uygun = (f: (y: Yer) => boolean): Yer | undefined => l.filter(f).sort((a, b) => b.son - a.son)[0], kendi = (y: Yer): boolean => y.id === hedefId, bagli = (y: Yer): boolean => y.bag === hedefId;
  if (!l.some(m.tur === 'gidis' ? bagli : kendi)) for (const klasor of klasorler()) {
    if (acik && path.resolve(klasor).toLowerCase() === path.resolve(acik.klasor).toLowerCase()) continue;
    const k = projeKunyesi(klasor);
    if (k) l.push({ klasor, ...k, proje: null });
    await new Promise(c => setImmediate(c));
  }
  const kur = (y: Yer | undefined, engel: (p: Proje) => string | null): PaketHedefi | null => {
    if (!y) return null;
    let p = y.proje, salt = p ? acik!.depo.salt : null;
    if (!p) try { const d = Depo.ac(y.klasor, { salt: true }); p = d.proje; d.kapat(); } catch (e) { console.error('Paketin projesi okunamadı:', e); return { hedef: 'baska', klasor: y.klasor, proje: null, engel: `“${kisa(y.klasor)}” projesi okunamadı. Önce onu açmayı dene.` }; }
    return { hedef: y.proje ? 'acik' : 'baska', klasor: y.klasor, proje: p, engel: engel(p) ?? salt };
  };
  const oranEngeli = (p: Proje): string | null => p.oran === m.proje.oran ? null : `Paket ${kHz(m.proje.oran)}, “${p.ad}” projesi ${kHz(p.oran)}. Ses kaymasın diye açılmıyor.`;
  if (m.tur === 'gidis') return kur(uygun(bagli), p => oranEngeli(p) ?? (dahaYenisiAcilmis(p, m) ? 'Bu paketin daha yenisini zaten açtın. Eskisi açılırsa yeni değişiklikler geri gider.' : null)) ?? { hedef: 'yeni', klasor: null, proje: null, engel: null, ...(l.some(kendi) ? { kopya: true } : {}) };
  const h = kur(uygun(kendi), oranEngeli), benden = l.some(y => y.id === m.gonderen);
  if (h) return benden && h.engel === null ? { ...h, kopya: true } : h;
  return { hedef: 'yok', klasor: null, proje: null, engel: benden ? 'Bu paketi sen hazırladın. Yönetmenine gönder; kayıtların onun projesine eklenir.' : `“${m.proje.ad}” projesi bu bilgisayarda yok. Bu paketi projeyi hazırlayan kişi açmalı.` };
}
const videoAyni = (p: Proje, v: NonNullable<GidisManifesti['video']>): boolean => { const etkin = p.videolar.find(x => x.goster); return p.medya.some(x => x.id === etkin?.medya && x.sha256 === v.sha256); };
export function onizle(p: AcikPaket, h: PaketHedefi, kimlik: Kimlik): PaketOnizleme {
  const m = p.manifest, o: PaketOnizleme = { kimlik, tur: m.tur, dosyaAdi: path.basename(p.yol), projeAdi: m.proje.ad, kisi: m.kisi, boy: p.boy, hedef: h.hedef, hedefAdi: h.proje?.ad ?? null, engel: h.engel, ...(h.kopya ? { kopya: true } : {}) };
  if (m.tur === 'donus') return { ...o, donus: h.proje ? donusSayilari(h.proje, m) : { kayit: m.alimlar.length, ayni: 0, kullanilacak: 0, tekrara: 0, eskiMetin: m.alimlar.filter(a => a.eskiMetin).length, sahipsiz: 0, yeniReplik: 0 } };
  const secili = new Set(m.secilen.length ? m.secilen : m.replikler.map(r => r.karakter)), onun = m.replikler.filter(r => secili.has(r.karakter) && !r.gerekmez), { yeni, degisen, yeniden, kalkan } = gidisIslemi(h.hedef === 'yeni' || !h.proje ? bosProje(m.proje.ad, m.proje.oran) : h.proje, m);
  return { ...o, gidis: { replik: m.replikler.length, onun: onun.length, karakterler: m.karakterler.filter(k => secili.has(k.id)).map(k => k.ad), video: m.video !== null && !(h.proje && videoAyni(h.proje, m.video)), yeni, degisen, yeniden, kalkan } };
}
export async function paketDurdu(p: AcikPaket): Promise<boolean> { const s = await fs.promises.stat(p.yol).catch(() => null); return !!s && s.size === p.boy && s.mtimeMs === p.ani; }

async function araKlasorde<T>(o: Oturum, f: (klasor: string) => Promise<T>): Promise<T> {
  await araSupur(o.depo);
  const klasor = path.join(o.klasor, 'medya', `.paket-${randomUUID()}`);
  await fs.promises.mkdir(klasor);
  try { return await f(klasor); } finally { await araSil(klasor); }
}
export interface CanliAyari { canli: true; iptal: AbortSignal; uygunMu(): boolean }
export const paketiIsle = (o: Oturum, p: AcikPaket, s?: CanliAyari): Promise<PaketSonucu> => o.eklerken(iptal => p.manifest.tur === 'gidis' ? gidisiIsle(o, p, p.manifest, iptal, s) : donusuIsle(o, p, p.manifest, iptal, s), s?.iptal);
const uygunOl = (s: CanliAyari | undefined, iptal: AbortSignal): void => { if (!s) return; vazgec(iptal); if (!s.uygunMu()) throw new KullaniciHatasi('bekle', 'Şimdi eklenemiyor, bekliyor.'); };

async function gidisiIsle(o: Oturum, pk: AcikPaket, m: PaketManifesti & { tur: 'gidis' }, iptal: AbortSignal, canli?: CanliAyari): Promise<PaketSonucu> {
  o.yazilabilir(); o.klasorDenetle('video');
  if (canli && (paketBagi(o.proje)?.proje !== m.proje.id || o.proje.oran !== m.proje.oran)) throw new KullaniciHatasi('baskaProje', 'Bu paket açık projeye ait değil.');
  if (canli && dahaYenisiAcilmis(o.proje, m)) return { ileti: 'Bu paketteki her şey zaten projede.', notlar: [] };
  const notlar: string[] = [], yeniMi = !o.proje.replikler.length, { video: mv } = m;
  let video: VideoHazirligi | null = null;
  if (mv && !videoAyni(o.proje, mv)) await araKlasorde(o, async ara => {
    await o.yerDenetle(gercekBoy(pk, mv));
    const yol = path.join(ara, `${randomUUID()}.${/\.mov$/i.test(mv.yol) ? 'mov' : 'mp4'}`);
    if (!await cikar(pk, mv.yol, mv.boy, mv.sha256, yol, iptal)) { notlar.push('Paketteki video bozuk geldi, eklenmedi. Paketi yeniden indirip bir daha açabilirsin.'); return; }
    try { video = await o.videoHazirla(yol, await bayrakla(yol, mp4Ac), mv); } catch (e) {
      vazgec(iptal);
      if (!(e instanceof KullaniciHatasi)) console.error('Paketteki video eklenemedi:', e);
      notlar.push(`Video eklenemedi. ${e instanceof KullaniciHatasi ? e.message : 'Dosya okunamadı.'}`);
    }
  });
  const h = video as VideoHazirligi | null, once = o.proje;
  let s: ReturnType<typeof gidisIslemi>, v: Islem | null;
  try {
    o.yazilabilir();
    s = gidisIslemi(once, m);
    if (!s.islem && (yeniMi || s.yeni + s.degisen + s.yeniden + s.kalkan > 0)) throw new KullaniciHatasi('eklenemedi', 'Paketteki replikler projeye eklenemedi. Hiçbir şey değişmedi.');
    v = h?.kur(s.islem ? uygula(once, s.islem, 'ileri') : once) ?? null;
    if (h && !v) { await h.birak(); notlar.push('Video projeye eklenemedi.'); }
    if (s.islem || v) {
      const soyle = v && h ? h.soyle(once) : null;
      if (!yeniMi && !canli) o.otoNokta('Paketi açmadan önce');
      uygunOl(canli, iptal);
      await o.islemUygula(islemKur(once, s.islem?.ad ?? 'Paketle güncelle', [...s.islem?.ileri ?? [], ...v?.ileri ?? []]), canli !== undefined);
      soyle?.();
    }
  } catch (e) { if (o.proje === once) await h?.birak(); throw e; }
  if (s.kalanKayit) o.uyar('uyari', `${adet(s.kalanKayit, 'kaydın')} repliği yer değiştirdi. Kayıtlar eski yerinde duruyor.`, { oneri: 'kayitlariTasi' });
  if (yeniMi) return { ileti: `“${m.proje.ad}” açıldı. ${adet(m.replikler.length, 'replik geldi.')}`, notlar };
  const l = [s.yeni ? adet(s.yeni, 'yeni replik') : '', s.degisen ? adet(s.degisen, 'değişen replik') : '', s.yeniden ? `${adet(s.yeniden, 'replik')} yeniden kaydedilecek` : '', s.kalkan ? adet(s.kalkan, 'kaldırılan replik') : '', v ? 'yeni video' : ''].filter(Boolean);
  return { ileti: l.length ? `Proje güncellendi: ${l.join(', ')}. Kayıtların olduğu gibi duruyor.` : 'Bu paketteki her şey zaten projede.', notlar };
}

async function donusuIsle(o: Oturum, pk: AcikPaket, m: DonusManifesti, iptal: AbortSignal, canli?: CanliAyari): Promise<PaketSonucu> {
  o.yazilabilir(); o.klasorDenetle('kayit');
  if (o.proje.id !== m.proje.id || o.proje.oran !== m.proje.oran) throw new KullaniciHatasi('baskaProje', 'Bu paket açık projeye ait değil.');
  const hepsi = donusPlani(o.proje, m), plan = hepsi.filter(x => x.ne !== 'ayni'), yerlesecek = hepsi.some(x => x.yerlesen);
  if (!plan.length && !yerlesecek) return { ileti: 'Bu paketteki kayıtlar zaten projede. Hiçbir şey değişmedi.', notlar: [] };
  await o.yerDenetle(plan.reduce((n, x) => n + gercekBoy(pk, x.a.dosya), 0));
  return araKlasorde(o, async ara => {
    const sesler = new Map<Kimlik, Medya>(), hazir: { gecici: string; hedef: string; medya: Kimlik }[] = [];
    for (const { a } of plan) {
      const id = randomUUID(), gecici = path.join(ara, `${id}.wav`), goreli = `medya/kayit/${id}.wav`;
      if (!await cikar(pk, a.dosya.yol, a.dosya.boy, a.dosya.sha256, gecici, iptal)) continue;
      const b = await wavBilgisi(gecici).catch(() => null);
      if (!b || !sesinAraligi(a, b.kare)) continue;
      const medya: Medya = { id, ad: 'Kayıt', konum: { tur: 'proje', yol: goreli }, boy: a.dosya.boy, sha256: a.dosya.sha256, tur: 'kayit', ses: { oran: b.oran, kanal: b.kanal, ornekSayisi: b.kare, depo: b.depo }, kayit: { zaman: a.zaman ?? m.yazildi, olculenOran: null, bosluklar: [], yarim: false } };
      try { sesler.set(a.id, semaOku(TABLOLAR.medya, medya)); hazir.push({ gecici, hedef: path.join(o.klasor, goreli), medya: id }); } catch (e) { if (!(e instanceof SemaHatasi)) throw e; }
    }
    const bozuk = plan.length - sesler.size, notlar: string[] = [];
    if (!sesler.size && !yerlesecek) throw new KullaniciHatasi('paketBozuk', 'Paketteki kayıtların hiçbiri okunamadı. Gönderenden yeniden iste; projende hiçbir şey değişmedi.');
    const konan: string[] = [], geriAl = async (l: string[]): Promise<void> => { for (const y of l) await fs.promises.chmod(y, 0o666).then(() => fs.promises.unlink(y)).catch(() => {}); };
    try {
      await fs.promises.writeFile(path.join(ara, ARA_LISTE), JSON.stringify(hazir.map(x => x.medya)), { flag: 'wx', flush: true });
      for (const x of hazir) { vazgec(iptal); await yerineKoy(x.gecici, x.hedef); konan.push(x.hedef); await muhurle(x.hedef); }
      o.yazilabilir();
      const s = donusIslemi(o.proje, m, sesler);
      if (!s.islem) throw new KullaniciHatasi('eklenemedi', 'Paketteki kayıtlar projeye eklenemedi. Hiçbir şey değişmedi.');
      const giren = new Set(s.islem.kalici?.filter(d => d.tablo === 'medya').map(d => d.id));
      if (!canli) o.otoNokta('Paketi açmadan önce');
      uygunOl(canli, iptal);
      await o.islemUygula(s.islem, canli !== undefined);
      await geriAl(hazir.filter(x => !giren.has(x.medya)).map(x => x.hedef));
      konan.length = 0;
      const kisi = m.kisi.trim() || 'Oyuncu', toplam = s.kullanilan + s.tekrar + s.sahipsiz;
      if (bozuk) notlar.push(`${adet(bozuk, 'kayıt')} pakette bozuk geldi, eklenmedi. ${kisi} paketi yeniden göndersin.`);
      if (s.eskiMetin) notlar.push(`${adet(s.eskiMetin, 'kayıt')} repliğin eski metniyle yapılmış.`);
      if (s.sahipsiz) notlar.push(`${adet(s.sahipsiz, 'kaydın')} repliği projede yok. Kayıtlar duruyor, istediğin repliğe bağlayabilirsin.`);
      if (s.kisalan) notlar.push(`${adet(s.kisalan, 'kayıt')} aynı izdeki sonraki kaydı örtmesin diye erken bitirildi. Kaydın tamamı duruyor; klibin sonunu çekince açılır.`);
      if (!toplam) return { ileti: `${kisi}: ${adet(s.yerlesen, 'kayıt')} çizelgeye kondu.`, notlar, bozuk };
      const zaten = s.ayni - s.yerlesen, ileti = [`${kisi}: ${adet(toplam, 'kayıt')} eklendi.`, s.kullanilan && `${s.kullanilan === toplam && toplam > 1 ? 'Hepsi' : s.kullanilan} çizelgede.`, s.tekrar && `${s.tekrar} tanesi Tekrarlar’da.`,
        s.yeniReplik && `${adet(s.yeniReplik, 'metinsiz kayıt')} ${kisi} adıyla eklendi.`, s.yerlesen && `${adet(s.yerlesen, 'kayıt')} zaten projedeydi, çizelgeye kondu.`, zaten > 0 && `${adet(zaten, 'kayıt')} zaten projedeydi.`];
      return { ileti: ileti.filter(Boolean).join(' '), notlar, bozuk };
    } catch (e) { const giren = new Set(o.proje.medya.map(x => x.id)); await geriAl(konan.filter(y => !giren.has(path.basename(y, '.wav')))); throw e; }
  });
}
