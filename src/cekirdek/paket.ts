import type { Alim, Iz, Json, Karakter, Kimlik, Klip, Medya, Ornek, Proje, Replik } from '../ortak/proje.ts';
import { PAKET_BAGI, PAKET_BICIMI, PAKET_SURUMU, YENIDEN_ISTEGI, type DonusAyari, type DonusManifesti, type GidisAyari, type GidisManifesti, type PaketAlimi, type PaketBagi, type PaketDosyasi, type PaketKarakteri, type PaketKlibi, type PaketManifesti, type PaketOnizleme, type PaketRepligi, type PaketTuru } from '../ortak/paket.ts';
import type { Degisiklik, Islem } from '../ortak/sozlesme.ts';
import { RENKLER } from './bosProje.ts';
import { alanlar, alimKlibi, alimKur, belgeKur, bosKlip, bosReplik, ekle, fadeSigdir, islemOlustur, katla, kayitIzi, kayitYeri, metinsizMi, ozgunSes, repligeKoy, replikAdi, replikKlipleri, replikYeri, uygula, ustKat, yerEki, yerindeKalanlar } from './islemler.ts';
import { OKUYUCU as O, semaOku, SINIR, type Oku } from './sema.ts';
import { dosyaAdi } from './yol.ts';

export class PaketHatasi extends Error { override name = 'PaketHatasi'; readonly kod: 'bozuk' | 'yeniSurum'; constructor(kod: 'bozuk' | 'yeniSurum', ileti: string) { super(ileti); this.kod = kod; } }
export const PAKET_ICERIGI = 'paket.json';
export const METIN_DEGISTI = 'Metin değişti';
const PAKET_ZAMANI = 'resona.paketZamani', EN_COK_ALIM = 15_000, EN_COK_ORNEK = 1e10, EN_COK_BOY = 2 ** 46;
const YONETMENIN_SECTIGI: ReadonlySet<Replik['durum']> = new Set(['secildi', 'onaylandi', 'mikste', 'bitti']);
const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const bozuk = (neden: string): never => { throw new PaketHatasi('bozuk', neden); };
const ms = (s: unknown): number => { const t = typeof s === 'string' ? Date.parse(s) : NaN; return Number.isFinite(t) ? t : 0; };

const yer = O.tam(-EN_COK_ORNEK, EN_COK_ORNEK), sure = O.tam(0, EN_COK_ORNEK);
const ozet: Oku<string> = (x, _b, _y) => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x) ? x : bozuk('özet geçersiz');
const dosyaAlani = { yol: O.metin(1024), boy: O.tam(0, EN_COK_BOY), sha256: ozet };
const surum: Oku<[number, number]> = (x, _b, _y) => Array.isArray(x) && x.length === 2 && x.every(n => Number.isSafeInteger(n) && n >= 0) ? [x[0] as number, x[1] as number] : bozuk('sürüm geçersiz');
const karakter = O.nesne<PaketKarakteri>({ id: O.kimlik, ad: O.metin(1024), renk: O.renk });
const replik = O.nesne<PaketRepligi>({ id: O.kimlik, no: O.tam(0, 1e9), karakter: O.kimlik, giris: yer, cikis: yer, surum: O.tam(0, 1e9), metin: O.metin(4096), ozgunMetin: O.metin(4096), not: O.metin(4096),
  tur: O.secenek('normal', 'tepki', 'nefes', 'kalabalik', 'sarki'), gorunurluk: O.secenek('ekranda', 'disinda', 'yari'), yeniden: O.nul(O.nesne<NonNullable<PaketRepligi['yeniden']>>({ istek: O.kimlik, neden: O.metin(4096) })), gerekmez: O.mantik });
const klip = O.nesne<PaketKlibi>({ bas: yer, uzunluk: O.tam(1, EN_COK_ORNEK), icerikBas: yer, girisFade: O.nul(O.fade), cikisFade: O.nul(O.fade) });
const alim = O.nesne<PaketAlimi>({ id: O.kimlik, replik: O.kimlik, metin: O.metin(4096), eskiMetin: O.mantik, kullanilan: O.mantik, zaman: O.nul(O.metin(64)), dosya: O.nesne<PaketDosyasi>(dosyaAlani), klipler: O.dizi(klip, 10_000),
  dosyaBas: sure, dosyaBoy: sure, gecikme: yer, ankraj: yer, puan: O.secenek(0, 1, 2, 3, 4, 5), kisa: O.mantik, kirpma: O.mantik, tepe: O.db, gurultu: O.db });
const ortak = { bicim: O.secenek(PAKET_BICIMI), surum, id: O.kimlik, yazildi: O.metin(64), kisi: O.metin(200),
  proje: O.nesne<PaketManifesti['proje']>({ id: O.kimlik, ad: O.metin(1024), oran: O.oran, zamanCizgisi: O.zamanCizgisi, zamanKodu: O.zamanKodu }), karakterler: O.varliklar(karakter, SINIR.karakter), replikler: O.varliklar(replik, SINIR.replik) };
const gidis = O.nesne<GidisManifesti>({ ...ortak, tur: O.secenek('gidis'), secilen: O.dizi(O.kimlik, SINIR.karakter), video: O.nul(O.nesne<NonNullable<GidisManifesti['video']>>({ ...dosyaAlani, ad: O.metin(1024), bas: yer, ilkKare: O.tam(0, EN_COK_ORNEK) })) });
const donus = O.nesne<DonusManifesti>({ ...ortak, tur: O.secenek('donus'), gonderen: O.kimlik, alimlar: O.varliklar(alim, EN_COK_ALIM) });

export function paketOku(x: unknown): PaketManifesti {
  if (!nesneMi(x) || x['bicim'] !== PAKET_BICIMI) return bozuk('paket değil');
  const s = semaOku(surum, x['surum']);
  if (s[0] > PAKET_SURUMU[0]) throw new PaketHatasi('yeniSurum', 'Bu paket daha yeni bir Resona ile hazırlanmış. Önce Resona’yı güncelle, sonra yeniden aç.');
  const m: PaketManifesti = x['tur'] === 'donus' ? semaOku(donus, x) : semaOku(gidis, x), karakterler = new Set(m.karakterler.map(k => k.id)), replikler = new Set(m.replikler.map(r => r.id));
  if (m.replikler.some(r => !(r.cikis > r.giris) || !karakterler.has(r.karakter))) bozuk('replik tutarsız');
  if (m.tur === 'gidis') { if (m.secilen.some(k => !karakterler.has(k))) bozuk('seçim tutarsız'); return m; }
  if (m.alimlar.some(a => !replikler.has(a.replik)) || new Set(m.alimlar.map(a => a.dosya.yol.toLowerCase())).size !== m.alimlar.length) bozuk('kayıt tutarsız');
  if (m.alimlar.reduce((n, a) => n + a.klipler.length, 0) > SINIR.klip) bozuk('çok fazla klip');
  return m;
}

export function paketBagi(p: Proje): PaketBagi | null {
  const b = p.ekler?.[PAKET_BAGI];
  if (!nesneMi(b)) return null;
  const { proje, ad, kisi, paket } = b;
  return typeof proje === 'string' && typeof ad === 'string' && typeof kisi === 'string' && typeof paket === 'string' ? { proje, ad, kisi, paket } : null;
}
interface ReplikBagi { metin: string; surum: number; gerekmez: boolean }
function replikBagi(r: Replik): ReplikBagi | null {
  const b = r.ekler?.[PAKET_BAGI];
  return nesneMi(b) && typeof b['metin'] === 'string' ? { metin: b['metin'], surum: typeof b['surum'] === 'number' ? b['surum'] : 0, gerekmez: b['gerekmez'] === true } : null;
}
const istegi = (r: Replik): Kimlik | null => { const i = r.ekler?.[YENIDEN_ISTEGI]; return typeof i === 'string' ? i : null; };
const paketRepligi = (r: Replik, onun: boolean): PaketRepligi => ({ id: r.id, no: r.no, karakter: r.karakter, giris: r.giris, cikis: r.cikis, surum: r.surum, metin: r.metin, ozgunMetin: r.ozgunMetin, not: r.not, tur: r.tur, gorunurluk: r.gorunurluk,
  yeniden: onun && r.durum === 'yeniden' ? { istek: istegi(r) ?? r.id, neden: r.yenidenNedeni ?? '' } : null, gerekmez: r.durum === 'gereksiz' });
const paketKarakteri = (k: Karakter): PaketKarakteri => ({ id: k.id, ad: k.ad, renk: k.renk });
const temizAd = (ad: string): string => dosyaAdi(ad.toWellFormed()).toWellFormed().replaceAll('\ufffd', '').trim() || 'Ses';
export const paketDosyaAdi = (tur: PaketTuru, proje: string, kisi: string): string => `${temizAd(proje)} - ${temizAd(kisi)} ${tur === 'gidis' ? 'için' : 'kayıtları'}`;

export function gidisManifesti(p: Proje, a: GidisAyari, id: Kimlik, yazildi: string, video: GidisManifesti['video']): GidisManifesti {
  const var_ = new Set(p.karakterler.map(k => k.id)), secilen = [...new Set(a.karakterler)].filter(k => var_.has(k)), onun = new Set(secilen);
  return { bicim: PAKET_BICIMI, tur: 'gidis', surum: PAKET_SURUMU, id, yazildi, kisi: a.kisi.trim(), proje: { id: p.id, ad: p.ad, oran: p.oran, zamanCizgisi: p.zamanCizgisi, zamanKodu: p.zamanKodu }, secilen, video,
    karakterler: p.karakterler.map(paketKarakteri), replikler: p.replikler.filter(r => r.metin.trim()).map(r => paketRepligi(r, !onun.size || onun.has(r.karakter))) };
}
export const paketVideoAdi = (ad: string, uzanti: 'mp4' | 'mov'): string => `video/${temizAd(ad)}.${uzanti}`;

export interface GidisSonucu { islem: Islem | null; yeni: number; degisen: number; yeniden: number; kalkan: number; kalanKayit: number }
export function gidisIslemi(p: Proje, m: GidisManifesti): GidisSonucu {
  const d: Degisiklik[] = [], bag = paketBagi(p), secili = new Set(m.secilen), sayi = { yeni: 0, degisen: 0, yeniden: 0, kalkan: 0, kalanKayit: 0 };
  const karakterler = new Map(p.karakterler.map(k => [k.id, k])), replikler = new Map(p.replikler.map(r => [r.id, r])), alimlari = new Map<Kimlik, Alim[]>(), calan = new Set(p.klipler.map(k => k.kaynak.tur === 'belge' ? k.kaynak.belge : null));
  for (const a of p.alimlar) if (a.replik !== null) { const l = alimlari.get(a.replik); if (l) l.push(a); else alimlari.set(a.replik, [a]); }
  const klipli = new Set(p.klipler.flatMap(k => k.kaynak.tur === 'comp' ? [k.kaynak.replik] : [])), kaydi = (id: Kimlik): boolean => klipli.has(id) || (alimlari.get(id) ?? []).some(a => !a.copte || calan.has(a.belge));
  for (const k of m.karakterler) {
    const e = karakterler.get(k.id);
    if (!e) d.push(ekle('karakterler', { ...k, tarif: '', oyuncu: null, ekler: { [PAKET_BAGI]: true } }));
    else d.push(...alanlar('karakterler', e, { ad: k.ad, renk: k.renk }), ...p.izler.filter(z => z.karakter === e.id && z.ad === e.ad).flatMap(z => alanlar('izler', z, { ad: k.ad })));
  }
  const l = [...p.replikler], koy = (r: Replik): void => { const y = replikYeri(l, r.giris); l.splice(y, 0, r); d.push(ekle('replikler', r, y)); };
  for (const q of m.replikler) {
    const gerekli = !q.gerekmez && (!secili.size || secili.has(q.karakter)), r = replikler.get(q.id), alan = { no: q.no, karakter: q.karakter, giris: q.giris, cikis: q.cikis, ozgunMetin: q.ozgunMetin, not: q.not, tur: q.tur, gorunurluk: q.gorunurluk }, neden = q.yeniden?.neden.slice(0, 500) ?? '';
    if (!r) {
      sayi.yeni++;
      if (q.yeniden) sayi.yeniden++;
      koy({ ...bosReplik(q.no, q.karakter, q.giris, q.cikis, q.metin), ...alan, id: q.id, surum: q.surum, durum: q.yeniden ? 'yeniden' : gerekli ? 'bos' : 'gereksiz', ...(q.yeniden ? { yenidenNedeni: neden } : {}),
        ekler: { [PAKET_BAGI]: { metin: q.metin, surum: 0, ...(gerekli ? {} : { gerekmez: true }) }, ...(q.yeniden ? { [YENIDEN_ISTEGI]: q.yeniden.istek } : {}) } });
      continue;
    }
    const b = replikBagi(r), metin = q.metin !== (b?.metin ?? r.metin) ? q.metin : r.metin, metinDegisti = metin !== r.metin, tasindi = q.giris !== r.giris, surumu = metinDegisti || tasindi || q.cikis !== r.cikis ? Math.max(r.surum + 1, q.surum) : r.surum;
    const kayitli = kaydi(r.id), yeniIstek = q.yeniden !== null && q.yeniden.istek !== istegi(r), vazgecildi = r.durum === 'yeniden' && !q.yeniden && istegi(r) !== null && r.yenidenNedeni !== METIN_DEGISTI;
    let gerekmez = b?.gerekmez ?? false, durum = r.durum, yenidenNedeni = r.yenidenNedeni;
    if (yeniIstek) { durum = 'yeniden'; yenidenNedeni = neden || (metinDegisti ? METIN_DEGISTI : ''); gerekmez = false; }
    else if (metinDegisti && kayitli) { durum = 'yeniden'; yenidenNedeni = METIN_DEGISTI; gerekmez = false; }
    else {
      if (vazgecildi) { durum = kayitli ? 'kaydedildi' : 'bos'; yenidenNedeni = ''; }
      if (!gerekli && !kayitli && durum !== 'gereksiz') { durum = 'gereksiz'; gerekmez = true; } else if (gerekli && gerekmez) { gerekmez = false; if (durum === 'gereksiz') durum = kayitli ? 'kaydedildi' : 'bos'; }
    }
    const yeniEkler: Record<string, Json> = { ...r.ekler, [PAKET_BAGI]: { metin: q.metin, surum: metinDegisti ? surumu : b?.surum ?? 0, ...(gerekmez ? { gerekmez: true } : {}) }, ...(yeniIstek ? { [YENIDEN_ISTEGI]: q.yeniden!.istek } : {}) };
    const fark = alanlar('replikler', r, { ...alan, metin }), degisti = fark.length > 0 || (durum !== r.durum && durum !== 'yeniden');
    if (degisti) sayi.degisen++;
    if (durum === 'yeniden' && (yeniIstek || (metinDegisti && kayitli))) sayi.yeniden++;
    const hepsi: Partial<Replik> = { ...alan, metin, surum: surumu, durum, ...(yenidenNedeni === undefined ? {} : { yenidenNedeni }), ekler: yeniEkler };
    if (!tasindi) { d.push(...alanlar('replikler', r, hepsi)); continue; }
    const kay = q.giris - r.giris;
    for (const a of alimlari.get(r.id) ?? []) {
      const { giris, iz } = kayitYeri(a);
      d.push(...alanlar('alimlar', a, { ankraj: a.ankraj - kay, ...yerEki(a, giris ?? r.giris, iz) }));
      if (calan.has(a.belge) && (giris ?? r.giris) !== q.giris) sayi.kalanKayit++;
    }
    l.splice(l.indexOf(r), 1); d.push({ tablo: 'replikler', id: r.id, deger: null });
    koy({ ...r, ...hepsi, comp: r.comp.map(c => ({ ...c, bas: c.bas - kay, son: c.son - kay })) });
  }
  const gelen = new Set(m.replikler.map(r => r.id)), kalkan = new Set(p.replikler.filter(r => !gelen.has(r.id) && replikBagi(r) !== null && !kaydi(r.id) && !alimlari.has(r.id)).map(r => r.id));
  sayi.kalkan = kalkan.size;
  for (const id of kalkan) d.push({ tablo: 'replikler', id, deger: null });
  const kalanlar = new Set([...m.karakterler.map(k => k.id), ...p.izler.map(z => z.karakter), ...p.replikler.filter(r => !kalkan.has(r.id) && !gelen.has(r.id)).map(r => r.karakter)]);
  for (const k of p.karakterler) if (k.ekler?.[PAKET_BAGI] === true && !kalanlar.has(k.id)) d.push({ tablo: 'karakterler', id: k.id, deger: null });
  const yeniBag: PaketBagi = { proje: m.proje.id, ad: m.proje.ad, kisi: m.kisi, paket: m.id };
  d.push(...alanlar('proje', p, { ...(bag?.ad === p.ad ? { ad: m.proje.ad } : {}), zamanCizgisi: m.proje.zamanCizgisi, zamanKodu: m.proje.zamanKodu, ekler: { ...p.ekler, [PAKET_BAGI]: { ...yeniBag }, [PAKET_ZAMANI]: bag?.paket === m.id ? p.ekler?.[PAKET_ZAMANI] ?? m.yazildi : m.yazildi } }));
  return { islem: islemOlustur(p, bag ? 'Paketle güncelle' : 'Paketi aç', d), ...sayi };
}
export const dahaYenisiAcilmis = (p: Proje, m: GidisManifesti): boolean => paketBagi(p) !== null && ms(p.ekler?.[PAKET_ZAMANI]) > ms(m.yazildi);

const klipSirasi = (p: Proje): (a: Klip, b: Klip) => number => { const n = new Map(p.klipler.map((k, i) => [k.id, i])); return (a, b) => a.kat - b.kat || (n.get(a.id) ?? 0) - (n.get(b.id) ?? 0); };
const duzBelge = (p: Proje, a: Alim): Medya | null => {
  const b = p.belgeler.find(x => x.id === a.belge), m = p.medya.find(x => x.id === a.hamMedya);
  return b && m?.ses && m.ses.oran === b.oran && m.ses.kanal === b.kanallar.length && b.kanallar.every((l, i) => l.length === 1 && l[0]!.medya === m.id && l[0]!.kaynakKanal === i && l[0]!.bas === 0) ? m : null;
};
export interface DonusHazirligi { manifest: DonusManifesti; dosyalar: { yol: string; medya: Medya }[]; eksik: number; sahipsiz: number; disSes: number }
export function donusHazirla(p: Proje, a: DonusAyari, id: Kimlik, yazildi: string, varMi: (m: Medya) => boolean = () => true): DonusHazirligi {
  const bag = paketBagi(p);
  if (!bag) throw new PaketHatasi('bozuk', 'Bu proje bir ekip paketinden açılmadı. Yönetmenin gönderdiği paketi aç, kayıtlarını orada yap.');
  const replikler = new Map(p.replikler.map(r => [r.id, r])), karakterler = new Map(p.karakterler.map(k => [k.id, k])), belgeleri = new Map<Kimlik, Klip[]>(), kalan = yerindeKalanlar(p), sira = klipSirasi(p), sayac = new Map<Kimlik, number>(), adlar = new Set<string>();
  for (const k of p.klipler) if (k.kaynak.tur === 'belge') { const l = belgeleri.get(k.kaynak.belge); if (l) l.push(k); else belgeleri.set(k.kaynak.belge, [k]); }
  const alimlar: PaketAlimi[] = [], dosyalar: DonusHazirligi['dosyalar'] = [], giden = new Set<Kimlik>(), n = { eksik: 0, sahipsiz: 0, disSes: 0 };
  const adBul = (r: Replik, no: number): string => {
    const taban = `kayitlar/${metinsizMi(r) ? `Kayıt ${r.no}` : `${r.no} - ${temizAd(karakterler.get(r.karakter)?.ad ?? '')}`} - tekrar ${no}`;
    for (let i = 1; ; i++) { const ad = `${taban}${i > 1 ? ` (${i})` : ''}.wav`; if (!adlar.has(ad.toLowerCase())) { adlar.add(ad.toLowerCase()); return ad; } }
  };
  for (const x of p.alimlar) {
    if (x.copte) continue;
    const r = x.replik === null ? undefined : replikler.get(x.replik), l = belgeleri.get(x.belge) ?? [], duyulan = l.filter(k => !k.sustur);
    if (!r) { if (a.hepsi || duyulan.length) n.sahipsiz++; continue; }
    const no = (sayac.get(r.id) ?? 0) + 1;
    sayac.set(r.id, no);
    if (!a.hepsi && !duyulan.length) continue;
    const m = duzBelge(p, x);
    if (!m || !varMi(m)) { n.eksik++; continue; }
    const kendi = new Set(replikKlipleri(p, r.id).map(k => k.id)), secili = duyulan.filter(k => kendi.has(k.id)).sort(sira), kayit = kayitYeri(x).giris, taban = kayit !== null && (!l.length || kalan.has(x.id)) ? kayit : r.giris, b = replikBagi(r), eski = b !== null && x.replikSurum < b.surum;
    const klipler = (secili.length ? secili : (x.sonKlipler ?? []).filter(k => k.kaynak.tur === 'belge' && k.kaynak.belge === x.belge && !k.sustur)).map((k): PaketKlibi => ({ bas: k.bas - taban, uzunluk: k.uzunluk, icerikBas: k.icerikBas, girisFade: k.girisFade, cikisFade: k.cikisFade }));
    const yol = adBul(r, no);
    alimlar.push({ id: x.id, replik: r.id, metin: metinsizMi(r) || eski ? '' : b?.metin ?? r.metin, eskiMetin: eski, kullanilan: secili.length > 0, zaman: m.kayit?.zaman ?? null, dosya: { yol, boy: m.boy, sha256: m.sha256 ?? '0'.repeat(64) }, klipler,
      dosyaBas: x.dosyaBas, dosyaBoy: x.dosyaBoy, gecikme: x.gecikme, ankraj: x.ankraj + r.giris - taban, puan: x.puan, kisa: x.kisa, kirpma: x.kirpma, tepe: x.tepe, gurultu: x.gurultu });
    dosyalar.push({ yol, medya: m }); giden.add(r.id);
  }
  const kayitlar = new Set(p.alimlar.map(x => x.belge)), ozgun = new Set(ozgunSes(p)?.klipler.map(k => k.id));
  n.disSes = p.klipler.filter(k => k.kaynak.tur === 'belge' && !kayitlar.has(k.kaynak.belge) && !ozgun.has(k.id) && !k.sustur).length;
  const gidenler = p.replikler.filter(r => giden.has(r.id)), kullanilan = new Set(gidenler.map(r => r.karakter));
  return { dosyalar, ...n, manifest: { bicim: PAKET_BICIMI, tur: 'donus', surum: PAKET_SURUMU, id, yazildi, kisi: a.kisi.trim(), gonderen: p.id, proje: { id: bag.proje, ad: bag.ad, oran: p.oran, zamanCizgisi: p.zamanCizgisi, zamanKodu: p.zamanKodu },
    karakterler: p.karakterler.filter(k => kullanilan.has(k.id)).map(paketKarakteri), replikler: gidenler.map(r => ({ ...paketRepligi(r, false), gerekmez: false })), alimlar } };
}

type Yazgi = 'ayni' | 'kullan' | 'tekrar' | 'sahipsiz';
export interface DonusAdimi { a: PaketAlimi; q: PaketRepligi; ne: Yazgi; kopya: boolean; eski: boolean }
interface AlimBagi { alim: Kimlik; yazildi: number }
const alimBagi = (a: Alim): AlimBagi | null => { const b = a.ekler?.[PAKET_BAGI]; return nesneMi(b) && typeof b['alim'] === 'string' ? { alim: b['alim'], yazildi: ms(b['yazildi']) } : null; };
export function donusPlani(p: Proje, m: DonusManifesti): DonusAdimi[] {
  const alimlar = new Map(p.alimlar.map(a => [a.id, a])), ozetler = new Map(p.medya.map(x => [x.id, x.sha256])), replikler = new Map(p.replikler.map(r => [r.id, r])), sahibi = new Map(p.alimlar.map(a => [a.belge, a]));
  const kopyalar = new Set(p.alimlar.flatMap(a => { const b = alimBagi(a); return b ? [`${b.alim}|${ozetler.get(a.hamMedya)}`] : []; })), gruplar = new Map<Kimlik, PaketAlimi[]>(), c: DonusAdimi[] = [];
  for (const a of m.alimlar) { const l = gruplar.get(a.replik); if (l) l.push(a); else gruplar.set(a.replik, [a]); }
  const varMi = (a: PaketAlimi): boolean => { const e = alimlar.get(a.id); return (e !== undefined && ozetler.get(e.hamMedya) === a.dosya.sha256) || kopyalar.has(`${a.id}|${a.dosya.sha256}`); };
  const konur = (r: Replik, a: PaketAlimi): boolean => {
    const l = replikKlipleri(p, r.id);
    if (r.kilitli || l.some(k => k.kilit === 'tam')) return false;
    if (!l.length || r.durum === 'yeniden') return true;
    return a.kullanilan && !YONETMENIN_SECTIGI.has(r.durum) && l.every(k => { const e = k.kaynak.tur === 'belge' ? sahibi.get(k.kaynak.belge) : undefined; return e !== undefined && e.paket !== null && e.oyuncu === m.gonderen && (alimBagi(e)?.yazildi ?? 0) <= ms(m.yazildi); });
  };
  for (const q of m.replikler) {
    const l = gruplar.get(q.id);
    if (!l) continue;
    const r = replikler.get(q.id), serbest = !q.metin.trim(), yeniler = l.filter(a => !varMi(a)), sonuncu = [...yeniler].sort((x, y) => ms(x.zaman) - ms(y.zaman)).at(-1), secilen = yeniler.findLast(a => a.kullanilan) ?? (!r || !l.some(a => a.kullanilan) ? sonuncu : undefined);
    const aday = r ? secilen && konur(r, secilen) ? secilen : undefined : serbest ? secilen : undefined;
    for (const a of l) c.push({ a, q, kopya: alimlar.has(a.id), eski: !!r && (a.eskiMetin || (a.metin.trim() !== '' && a.metin.trim() !== r.metin.trim())), ne: !yeniler.includes(a) ? 'ayni' : !r && !serbest ? 'sahipsiz' : a === aday ? 'kullan' : 'tekrar' });
  }
  return c;
}
export function donusSayilari(p: Proje, m: DonusManifesti): NonNullable<PaketOnizleme['donus']> {
  const l = donusPlani(p, m), say = (ne: Yazgi): number => l.filter(x => x.ne === ne).length, var_ = new Set(p.replikler.map(r => r.id));
  return { kayit: l.length, ayni: say('ayni'), kullanilacak: say('kullan'), tekrara: say('tekrar'), sahipsiz: say('sahipsiz'), eskiMetin: l.filter(x => x.ne !== 'ayni' && x.eski).length, yeniReplik: new Set(l.filter(x => x.ne === 'kullan' && !var_.has(x.q.id)).map(x => x.q.id)).size };
}

function izYeri(p: Proje, k: Kimlik): number {
  const sira = new Map(p.karakterler.map((x, i) => [x.id, i])), n = sira.get(k) ?? -1, i = p.izler.findIndex(z => z.karakter !== null && z.rol !== 'kilavuz' && (sira.get(z.karakter) ?? -1) > n);
  return i < 0 ? p.izler.length : i;
}
function kisiKarakteri(p: Proje, kisi: string): { id: Kimlik; ekler: Degisiklik[] } {
  const ad = kisi.trim() || 'Oyuncu', var_ = p.karakterler.find(k => katla(k.ad) === katla(ad));
  if (var_) return { id: var_.id, ekler: [] };
  const n = [...katla(ad)].reduce((t, c) => (t * 31 + c.codePointAt(0)!) >>> 0, 7), k: Karakter = { id: crypto.randomUUID(), ad, renk: RENKLER[n % RENKLER.length]!, tarif: '', oyuncu: null, ekler: { [PAKET_BAGI]: true } };
  const yeri = p.karakterler.findIndex(x => x.ekler?.[PAKET_BAGI] === true && katla(x.ad) > katla(ad));
  return { id: k.id, ekler: [ekle('karakterler', k, yeri < 0 ? p.karakterler.length : yeri)] };
}
const sifiraSigdir = (k: Klip): Klip[] => {
  const at = Math.max(0, -k.bas), uzunluk = k.uzunluk - at;
  if (!at) return [k];
  const cikisFade = fadeSigdir(k.cikisFade, uzunluk);
  return uzunluk > 0 ? [{ ...k, bas: 0, icerikBas: k.icerikBas + at, uzunluk, cikisFade, girisFade: fadeSigdir(k.girisFade, uzunluk - (cikisFade?.uzunluk ?? 0)) }] : [];
};
export interface DonusSonucu { islem: Islem | null; kullanilan: number; tekrar: number; sahipsiz: number; ayni: number; eskiMetin: number; yeniReplik: number }
export function donusIslemi(p: Proje, ham: DonusManifesti, sesler: ReadonlyMap<Kimlik, Medya>): DonusSonucu {
  const ayni = new Set(donusPlani(p, ham).filter(x => x.ne === 'ayni').map(x => x.a.id)), m = { ...ham, alimlar: ham.alimlar.filter(a => ayni.has(a.id) || sesler.get(a.id)?.ses) };
  const plan = donusPlani(p, m), kisi = m.kisi.trim() || 'Oyuncu', gruplar = new Map<Kimlik, DonusAdimi[]>(), kalici: Degisiklik[] = [], ileri: Degisiklik[] = [], sayi = { kullanilan: 0, tekrar: 0, sahipsiz: 0, ayni: ayni.size, eskiMetin: 0, yeniReplik: 0 };
  let y = p;
  const yap = (l: Degisiklik[]): void => { if (l.length) { y = uygula(y, { ad: '', geri: [], ileri: l }, 'ileri'); ileri.push(...l); } };
  for (const x of plan) if (x.ne !== 'ayni') { const l = gruplar.get(x.q.id); if (l) l.push(x); else gruplar.set(x.q.id, [x]); }
  const sirali = [...gruplar.values()].sort((a, b) => a[0]!.q.giris - b[0]!.q.giris || a[0]!.q.no - b[0]!.q.no || (a[0]!.q.id < b[0]!.q.id ? -1 : 1)), yerler = new Map<Kimlik, { replik: Kimlik | null; yeni: boolean; iz: Iz | null }>();
  for (const l of sirali) {
    const { q } = l[0]!, var_ = y.replikler.some(r => r.id === q.id), serbest = !var_ && !q.metin.trim();
    if (serbest) {
      const k = kisiKarakteri(y, kisi);
      yap(k.ekler);
      const adlar = new Map(y.karakterler.map(x => [x.id, katla(x.ad)])), r: Replik = { ...bosReplik(q.no, k.id, q.giris, q.cikis, ''), id: q.id, not: q.not, tur: q.tur, gorunurluk: q.gorunurluk };
      let i = replikYeri(y.replikler, r.giris);
      for (let o = y.replikler[i - 1]; o && o.giris === r.giris && metinsizMi(o) && o.ekler?.[PAKET_BAGI] !== undefined && adlar.get(o.karakter)! > katla(kisi); o = y.replikler[i - 1]) i--;
      yap([ekle('replikler', { ...r, ekler: { [PAKET_BAGI]: true } }, i)]);
      sayi.yeniReplik++;
    }
    if (!var_ && !serbest) { yerler.set(q.id, { replik: null, yeni: false, iz: null }); continue; }
    const iz = kayitIzi(y, q.id);
    if (iz.yeni && l.some(x => x.ne === 'kullan')) yap([ekle('izler', iz.iz, izYeri(y, iz.iz.karakter!))]);
    yerler.set(q.id, { replik: q.id, yeni: serbest, iz: iz.iz });
  }
  const eklenen = new Map<Kimlik, Alim>(), sonra: Degisiklik[] = [], replikler = new Map(y.replikler.map(r => [r.id, r]));
  for (const l of sirali) for (const x of l) {
    const { a, q } = x, g = yerler.get(q.id)!, r = g.replik === null ? undefined : replikler.get(g.replik), giris = r?.giris ?? q.giris, ses = sesler.get(a.id)!, medya: Medya = { ...ses, ad: `${r ? replikAdi(y, r) : `Replik ${q.no}`} (${kisi})` }, belge = belgeKur(medya);
    const klipler = !r || !g.iz ? [] : a.klipler.flatMap(k => sifiraSigdir({ ...bosKlip({ iz: g.iz!.id, ad: replikAdi(y, r), kaynak: { tur: 'belge', belge: belge.id }, bas: r.giris + k.bas, uzunluk: k.uzunluk, icerikBas: k.icerikBas, kat: 0 }), girisFade: k.girisFade, cikisFade: k.cikisFade }));
    const ekler = { [PAKET_BAGI]: { alim: a.id, yazildi: m.yazildi } }, tam: Alim = { ...alimKur(medya, belge), ...(x.kopya ? {} : { id: a.id }), replik: r?.id ?? null, replikSurum: r ? x.eski ? Math.max(0, r.surum - 1) : r.surum : 0, dosyaBas: a.dosyaBas, dosyaBoy: a.dosyaBoy, gecikme: a.gecikme, ankraj: r ? a.ankraj : giris + a.ankraj,
      puan: a.puan, kisa: a.kisa, kirpma: a.kirpma, tepe: a.tepe, gurultu: a.gurultu, etiket: x.eski ? `${kisi} · eski metin` : kisi, oyuncu: m.gonderen, paket: m.id, ...yerEki({ ekler }, r?.giris ?? null, g.iz?.id ?? null), ...(klipler.length ? { sonKlipler: klipler } : {}) };
    const ilk: Alim = g.yeni ? { ...tam, replik: null, replikSurum: 0, ankraj: giris + a.ankraj, ...yerEki({ ekler }, null, g.iz?.id ?? null) } : tam;
    kalici.push(ekle('medya', medya), ekle('belgeler', belge), ekle('alimlar', ilk));
    if (g.yeni) sonra.push(...alanlar('alimlar', ilk, { replik: tam.replik, replikSurum: tam.replikSurum, ankraj: tam.ankraj, ekler: tam.ekler! }));
    eklenen.set(a.id, tam);
    if (x.eski) sayi.eskiMetin++;
  }
  y = uygula(y, { ad: '', geri: [], ileri: kalici }, 'ileri');
  yap(sonra);
  for (const l of sirali) {
    const x = l.find(e => e.ne === 'kullan'), g = yerler.get(l[0]!.q.id)!;
    for (const e of l) if (e !== x) sayi[e.ne === 'sahipsiz' ? 'sahipsiz' : 'tekrar']++;
    if (!x || !g.iz) continue;
    const r = y.replikler.find(e => e.id === g.replik)!, a = eklenen.get(x.a.id)!, belge = y.belgeler.find(b => b.id === a.belge)!, eskiler = new Set(replikKlipleri(y, r.id).map(k => k.id));
    const hazir = (a.sonKlipler ?? []).map(k => ({ ...k, kat: ustKat(y, k.iz, k.bas, k.bas + k.uzunluk, eskiler) }));
    const d = hazir.length ? repligeKoy(y, r, a, hazir, 'kaydedildi', null) : alimKlibi(y, r, a, belge, r.giris + a.ankraj, 'kaydedildi', { iz: g.iz, yeni: false });
    if (!d.length) { sayi.tekrar++; continue; }
    yap([...d, ...(a.sonKlipler ? [{ tablo: 'alimlar' as const, id: a.id, alan: 'sonKlipler', deger: null }] : [])]);
    sayi.kullanilan++;
  }
  return { islem: islemOlustur(p, `${kisi} kayıtlarını ekle`, ileri, kalici), ...sayi };
}
export const sesinAraligi = (a: PaketAlimi, kare: Ornek): boolean => a.dosyaBoy > 0 && a.dosyaBas + a.dosyaBoy <= kare;
