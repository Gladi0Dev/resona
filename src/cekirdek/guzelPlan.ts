import type { Kimlik, Proje } from '../ortak/proje.ts';
import { DERTLER, type Dert, type GuzelAyar, type IslemAdimi, type SesCozumu, type SesOnerisi } from '../ortak/sozlesme.ts';

export const HAZIR_DERTLER: readonly Dert[] = DERTLER.map(d => d.kimlik);
export const PLAN_SURUMU = 4;
export const DUZEY_HEDEFI = -23;
const EN_COK_KAZANC = 30, SESSIZ_EN_AZ_SN = 0.3, TEMIZ_FARK = 55, KAPI_FARK = 60, KISMA_BUTCESI = 18, SESLI_EN_AZ = 0.35, SESLI_AZ = 0.55, NEFESLI_GUC = 0.5, BASTAN_SONA = 100, FISILTI_AZALTMA = 6, KALIN_CARPAN = 0.75, KALIN_EN_AZ = 50, TASMA_PAYI = 6;
const YANKI_GURULTU = 9, YANKI_ORAN = 1.5, YANKI_EN_AZ = 0.25, YANKI_AGIR = 0.8, SONUM_EN_AZ = 4, SONUM_KISA_EN_AZ = 3, SONUM_YETER = 12, SONUM_CARPAN = 1.3, FAN_DENGE = 2, TINI_EN_KISIK = -95, S_ESIGI = -10, S_EN_AZ = 2, TIZ_EN_COK_KISMA = 2;
const OKTAV_HZ = [125, 250, 500, 1000, 2000, 4000, 8000] as const, KONUSMA_RENGI = [-6.5, -7.3, -4.8, -11.1, -14.4, -18.8, -21.9] as const, RENK_FARK = 12, RENK_OLU = 2, RENK_EN_AZ_BANT = 4;

type Cift = readonly [elli: number, yuz: number];
interface Tarif { kirpik?: Cift; patlama?: Cift; kes?: Cift; tik?: true; tini?: Cift; gurultu?: Cift; yanki?: Cift; yankiKat?: Cift; kapi?: Cift; denge?: Cift; dengeSinir?: Cift; renk?: Cift; renkSinir?: Cift; s?: Cift; sEsik?: Cift; oran?: Cift; esik?: number; oranEnCok?: number }
const TARIFLER: Record<Dert, Tarif> = {
  teneke: { kes: [80, 100], tik: true, tini: [12, 24], gurultu: [8, 12], denge: [0.5, 0.8], dengeSinir: [5, 8], renk: [0.5, 0.8], renkSinir: [4, 8], s: [4, 6], oran: [2, 3], esik: -26 },
  idare: { kes: [70, 80], tik: true, tini: [8, 16], gurultu: [5, 9], denge: [0.3, 0.5], dengeSinir: [3, 5], renk: [0.3, 0.5], renkSinir: [3, 5], s: [3, 5], oran: [1.7, 2.5], esik: -26 },
  iyi: { kes: [60, 75], s: [2, 4], oran: [1.5, 2], esik: -24 },
  banyo: { kes: [80, 100], yanki: [9, 12], yankiKat: [0.2, 0.5], kapi: [3, 6] },
  ufleme: { patlama: [12, 24], kes: [60, 75] },
  roket: { kes: [80, 100], tini: [12, 24], gurultu: [9, 15], kapi: [3, 6], oranEnCok: 1.5 },
  vizilti: { kes: [60, 75], tini: [15, 30] },
  yilan: { s: [5, 10], sEsik: [0, 3] },
  fisilti: { tini: [8, 16], gurultu: [6, 9], denge: [0.5, 0.85], dengeSinir: [6, 12], oran: [2, 3], esik: -26 },
  kirmizi: { kirpik: [6, 12], oranEnCok: 2 },
};
const ara = (c: Cift | undefined, g: number, sifir = 0): number => !c ? sifir : g <= 0.5 ? sifir + (c[0] - sifir) * g * 2 : c[0] + (c[1] - c[0]) * (g - 0.5) * 2;

export interface GrupOzeti { sonum: number[]; sonumKisa: number[]; renk: number[]; renkFark: number[]; temelHz: number | null; tini: SesCozumu | null }
export interface PlanGrubu extends Partial<GrupOzeti> { lufs: number | null; duzeyDb: number; ornek: { kaynak: Kimlik; cozum: SesCozumu } | null; panYasasi?: Proje['panYasasi'] }
export interface GuzelPlani { adimlar: IslemAdimi[]; ornek: Kimlik | null; notlar: string[] }
const sessizSn = (c: SesCozumu): number => c.sessizlikler.reduce((n, x) => n + x.son - x.bas, 0) / c.oran;
export const ornekOlur = (c: SesCozumu): boolean => sessizSn(c) >= SESSIZ_EN_AZ_SN;
const yuvarla = (x: number): number => Math.round(x * 1000) / 1000;
const sirali = (l: readonly number[]): number[] => [...l].sort((a, b) => a - b);
const dortte = (l: readonly number[]): number => sirali(l)[Math.round(0.25 * (l.length - 1))] ?? 0;
const ortalama = (l: readonly { c: SesCozumu; deger: number[] }[]): number[] => {
  const sn = l.reduce((n, x) => n + x.c.konusmaSn, 0);
  return sn ? OKTAV_HZ.map((_, i) => l.reduce((n, x) => n + x.deger[i]! * x.c.konusmaSn, 0) / sn) : [];
};
export function grupOzeti(l: readonly SesCozumu[]): GrupOzeti {
  const dolu = l.filter(c => c.renk.length), sesli = l.filter(c => c.temelHz !== null), sn = sesli.reduce((n, c) => n + c.konusmaSn, 0);
  return { sonum: l.flatMap(c => c.sonum), sonumKisa: l.flatMap(c => c.sonumKisa), renk: ortalama(dolu.map(c => ({ c, deger: c.renk }))), renkFark: ortalama(dolu.map(c => ({ c, deger: c.renkFark }))), temelHz: sn ? sesli.reduce((n, c) => n + c.temelHz! * c.konusmaSn, 0) / sn : null, tini: l.reduce<SesCozumu | null>((a, c) => c.tiniPencere > (a?.tiniPencere ?? 0) ? c : a, null) };
}
const sonumSec = (o: Pick<GrupOzeti, 'sonum' | 'sonumKisa'>): number[] => { const l = o.sonum.length >= SONUM_EN_AZ ? o.sonum : [...o.sonum, ...o.sonumKisa]; return l.length >= SONUM_KISA_EN_AZ ? l : []; };
function renkFarki(renk: readonly number[], fark: readonly number[], temelHz: number | null, enAzFark: number): { bant: boolean[]; fark: number[] } | null {
  const bant = OKTAV_HZ.map((f, i) => renk.length > 0 && f * 1.2 > (temelHz ?? 120) && (fark[i] ?? 0) > enAzFark), d = OKTAV_HZ.map((_, i) => KONUSMA_RENGI[i]! - (renk[i] ?? 0)), l = sirali(d.filter((_, i) => bant[i]));
  return l.length < RENK_EN_AZ_BANT ? null : { bant, fark: d.map(v => v - l[l.length >> 1]!) };
}
export function renkEgrisi(renk: readonly number[], fark: readonly number[], temelHz: number | null, guc: number, sinir: number): number[] | null {
  const r = renkFarki(renk, fark, temelHz, RENK_FARK);
  return r && r.fark.map((v, i) => r.bant[i] ? yuvarla(Math.max(-sinir, Math.min(sinir, fark[i]! - RENK_FARK, Math.sign(v) * Math.max(0, Math.abs(v) - RENK_OLU) * guc))) + 0 : 0);
}

const DUYMA = [-1, -0.3, 0, 0.7, 3, 4, 4] as const;
const duyulanFark = (renk: readonly number[], egri: readonly number[]): number => { const t = (ek: readonly number[]): number => 10 * Math.log10(renk.reduce((n, v, i) => n + 10 ** ((v + DUYMA[i]! + (ek[i] ?? 0)) / 10), 0)); return t(egri) - t([]); };
export function guzelPlani(ayar: GuzelAyar, c: SesCozumu, grup: PlanGrubu): GuzelPlani {
  if (c.tepeDb === null) return { adimlar: [], ornek: null, notlar: ['Kayıt boş, içinde hiç ses yok.'] };
  const s: GuzelPlani = { adimlar: [], ornek: null, notlar: [] }, g = ayar.guc / 100, secili = new Set(ayar.dertler), l = g > 0 ? DERTLER.filter(d => secili.has(d.kimlik)).map(d => TARIFLER[d.kimlik]) : [];
  const nefesli = c.sesli < SESLI_AZ, gd = nefesli ? Math.min(g, NEFESLI_GUC) : g, enCok = (ad: 'kirpik' | 'patlama' | 'tini' | 'gurultu' | 'yanki' | 'yankiKat' | 'kapi' | 'denge' | 'dengeSinir' | 'renk' | 'renkSinir' | 's' | 'sEsik'): number => Math.max(0, ...l.map(t => ara(t[ad], ad === 'denge' || ad === 'dengeSinir' ? gd : g)));
  const adim = (efekt: string, ayar: Record<string, number>, ek: Partial<IslemAdimi> = {}): void => { s.adimlar.push({ efekt, ayar: Object.fromEntries(Object.entries(ayar).map(([k, v]) => [k, yuvarla(v)])), karisim: 1, ...ek }); };
  const fark = c.farkDb, sesli = c.sesli >= SESLI_EN_AZ, kazanc = yuvarla(ayar.duzey ? grup.duzeyDb : 0), seviye = grup.lufs === null ? null : grup.lufs + kazanc - DUZEY_HEDEFI, temiz = fark !== null && fark > TEMIZ_FARK;
  const tavan = ayar.duzey ? c.kanal === 1 ? Math.min(-1, TAVAN - (grup.panYasasi ?? 0)) : TAVAN : -1, sonumler = c.sonum.length >= SONUM_YETER ? c.sonum : sonumSec(grup.sonum ? { sonum: grup.sonum, sonumKisa: grup.sonumKisa ?? [] } : c), sonum = dortte(sonumler), yankiSecili = g > 0 && secili.has('banyo');

  const kirpik = enCok('kirpik');
  if (kirpik && !c.kirpik) s.notlar.push('Patlamış yer bulunamadı, o adım atlandı.');
  if (kirpik && c.kirpik) { adim('kirpik-onar', { buyume: kirpik }); if (c.kirpik > BASTAN_SONA * c.konusmaSn) s.notlar.push('Ses neredeyse baştan sona patlamış, tam düzelmez. En iyisi yeniden kaydet.'); else if (c.kirpikAsan) s.notlar.push('Bazı yerler çok uzun patlamış, onlar düzelmez. En iyisi yeniden kaydet.'); }
  const patlama = enCok('patlama');
  if (patlama && c.patlama) adim('patlama-gider', { azaltma: patlama }); else if (patlama) s.notlar.push('Patlama bulunamadı, o adım atlandı.');
  if (l.some(t => t.tik)) adim('citirti-temizle', { esik: 400, genislik: Math.min(40, Math.round(20 * c.oran / 48000)) });
  let kes = Math.max(0, ...l.map(t => t.kes ? ara(t.kes, g, 20) : 0));
  if (kes && c.temelHz !== null) kes = Math.min(kes, Math.max(KALIN_EN_AZ, KALIN_CARPAN * c.temelHz));
  if (kes) adim('klasik-suzgec', { tur: 0, yon: 1, derece: 2, frekans: kes });
  const derinlik = enCok('tini'), kaynak = c.tiniPencere ? c : grup.tini, tinilar = kaynak?.tinilar.filter(t => t.duzeyDb > TINI_EN_KISIK) ?? [];
  if (derinlik && tinilar.length) adim('tini-centik', { derinlik }, { tinilar }); else if (derinlik && secili.has('vizilti')) s.notlar.push(kaynak ? 'Sürekli öten bir ses bulunamadı, o adım atlandı.' : 'Kayıtta sessiz yer yok, vızıltı aranamadı.');

  const yanki = sonum >= YANKI_EN_AZ ? enCok('yanki') : 0;
  let gurultu = Math.min(enCok('gurultu'), sesli ? 48 : FISILTI_AZALTMA, yanki ? YANKI_GURULTU : Infinity);
  if (gurultu && temiz) { gurultu = 0; s.notlar.push('Ses zaten temiz, gürültü azaltma atlandı.'); }
  if (gurultu) {
    const yer = ornekOlur(c) ? c : grup.ornek?.cozum;
    if (yer) {
      const tam = Math.ceil(gurultu), karisim = (1 - 10 ** (-gurultu / 20)) / (1 - 10 ** (-tam / 20));
      adim('gurultu-azalt', { azaltma: tam }, { karisim, ogren: yer.sessizlikler });
      if (yer !== c) s.ornek = grup.ornek!.kaynak;
    } else { gurultu = 0; s.notlar.push('Kayıtta sessiz yer yok, gürültü azaltılamadı.'); }
  }
  if (yanki) {
    const t60 = Math.min(1.5, sonum * SONUM_CARPAN);
    adim('yanki-azalt', { azaltma: yanki, kat: enCok('yankiKat'), sonum: t60, esitle: ayar.duzey ? 1 : 0 });
    if (t60 >= YANKI_AGIR) s.notlar.push('Yankı çok ağır, yalnız azalır. Halı ve perdeli bir odada yeniden kaydet.');
  } else if (enCok('yanki')) s.notlar.push(sonumler.length ? 'Belirgin bir yankı bulunamadı, o adım atlandı.' : 'Yankı ölçülemedi, o adım atlandı. Daha uzun bir kayıt gerekiyor.');
  const kapi = Math.min(enCok('kapi'), KISMA_BUTCESI - gurultu);
  if (kapi > 0 && sesli && fark !== null && fark <= KAPI_FARK && c.gurultuDb !== null) adim('gurultu-kapisi', { esik: Math.max(-96, Math.min(-6, c.gurultuDb + 6)), azaltma: -kapi, atak: 10, tutma: 150, birakma: 150 });

  if (kazanc) adim('kazanc', { kazanc });
  const fan = !temiz && secili.has('roket') && g > 0, denge = enCok('denge');
  if (denge && (yanki || (yankiSecili && !sonumler.length))) s.notlar.push('Yankı yükselmesin diye alçak ve yüksek yerler eşitlenmedi.');
  else if (denge) {
    const istenen = enCok('dengeSinir'), sinir = Math.min(istenen, fan ? FAN_DENGE : Infinity, Math.max(FAN_DENGE, ((fark ?? 0) - 20) / 4));
    adim('dengele', { oran: denge, enCok: sinir });
    if (sinir < istenen - 1) s.notlar.push('Arkadaki gürültü yükselmesin diye düzey dengeleme hafif tutuldu.');
  }
  const egri = enCok('renk') ? renkEgrisi(grup.renk ?? c.renk, grup.renkFark ?? c.renkFark, grup.temelHz ?? c.temelHz, enCok('renk'), enCok('renkSinir')) : null;
  let yumusat = enCok('s');
  if (egri && yumusat) { for (const i of [5, 6]) egri[i] = Math.max(-TIZ_EN_COK_KISMA, egri[i]!); yumusat = Math.max(S_EN_AZ, yumusat + Math.min(0, egri[6]!)); }
  if (egri?.some(v => v)) {
    const kayma = duyulanFark(grup.renk ?? c.renk, egri), nokta = [[OKTAV_HZ[0] / 2, -kayma], ...OKTAV_HZ.map((f, i) => [f, egri[i]! - kayma]), [2 * OKTAV_HZ[6], -kayma]].filter(x => x[0]! < c.oran / 2);
    adim('egri-eq', { hazir: 0, dogrusal: 0, nokta: nokta.length, ...Object.fromEntries(nokta.flatMap(([f, d], i) => [[`f${i + 1}`, f!], [`d${i + 1}`, d!]])) });
  }
  if (secili.has('teneke') && g > 0 && c.bantHz > 0 && c.bantHz < DAR_BANT) s.notlar.push('Mikrofon ince sesleri hiç almamış, onlar geri gelmez.');
  if (yumusat) adim('s-yumusat', { azaltma: yumusat, esik: S_ESIGI - enCok('sEsik') });
  if (seviye === null) { if (l.length || ayar.duzey) s.notlar.push('Ses çok kısık, düzeyi ayarlanamadı.'); } else {
    const oran = Math.min(Math.max(1, ...l.map(t => ara(t.oran, gd, 1))), yanki ? YANKI_ORAN : Infinity, ...l.map(t => (temiz && t === TARIFLER.roket ? undefined : t.oranEnCok) ?? Infinity));
    if (oran > 1) adim('kompresor', { esik: Math.max(-60, Math.min(0, Math.min(...l.map(t => t.esik ?? 0)) + seviye)), makyaj: MAKYAJ * (1 - 1 / oran), diz: 6, oran, 'on-bakis': 0, atak: 10, birakma: 120 });
  }
  if (gd < g && c.konusmaSn >= 1 && l.some(t => t.denge ?? t.oran)) s.notlar.push('Fısıltı ve nefes çok. Öne çıkmasınlar diye dengeleme orta güçte bırakıldı.');
  if (!ayar.duzey && s.adimlar.some(x => x.efekt === 'kirpik-onar')) adim('tepe-indir', { tavan });
  const buyuyen = s.adimlar.some(x => ['kompresor', 'dengele', 'egri-eq'].includes(x.efekt)), tepe = c.tepeDb + kazanc + (s.adimlar.some(x => x.efekt === 'kirpik-onar') ? kirpik : 0);
  if (buyuyen || (s.adimlar.length > 0 && tepe > tavan - TASMA_PAYI)) adim('limiter', { esik: tavan, tavan, diz: 0, 'on-bakis': 5, birakma: 100 });
  return s;
}
const MAKYAJ = 5, TAVAN = -3, DAR_BANT = 8000;

const DILIM = 0.1, ALT = -70;
export function grupYuksekligi(cozumler: readonly SesCozumu[], panYasasi: Proje['panYasasi'] = 0): number | null {
  const m = new Map<number, number>();
  for (const c of cozumler) for (const [i, n] of c.dagilim) { const j = i + (c.kanal === 1 ? Math.round(panYasasi / DILIM) : 0); m.set(j, (m.get(j) ?? 0) + n); }
  const ort = (l: [number, number][]): number => 10 * Math.log10(l.reduce((a, [i, n]) => a + n * 10 ** ((ALT + (i + 0.5) * DILIM) / 10), 0) / l.reduce((a, [, n]) => a + n, 0));
  const l = [...m];
  if (!l.length) return null;
  const kapi = ort(l) - 10;
  return ort(l.filter(([i]) => ALT + (i + 0.5) * DILIM > kapi));
}
export const duzeyKazanci = (lufs: number | null): number => lufs === null ? 0 : yuvarla(Math.min(EN_COK_KAZANC, DUZEY_HEDEFI - lufs));

const CUMLE: Partial<Record<Dert, readonly [string, string]>> = {
  teneke: ['Mikrofonun sesi epey bozuyor.', ''],
  idare: ['', 'Mikrofon sesi biraz bozuyor olabilir.'],
  banyo: ['Odada yankı var.', 'Odada yankı olabilir.'],
  roket: ['Arkada sürekli bir gürültü var.', 'Arkada hafif bir gürültü olabilir.'],
  ufleme: ['P ve B harflerinde patlama var.', 'Yer yer hafif patlama olabilir.'],
  vizilti: ['Arkada hep aynı tonda öten bir ses var.', 'Arkada hafif bir ötme olabilir.'],
  yilan: ['S ve Ş harfleri çok keskin.', 'S ve Ş harfleri keskin olabilir.'],
  kirmizi: ['Ses yer yer patlamış.', 'Ses birkaç yerde patlamış olabilir.'],
};
const KONUSMA_EN_AZ_SN = 3, KISIK = -40, INCE_HZ = 200;
const sira = (d: Dert): number => DERTLER.findIndex(x => x.kimlik === d);
const payi = (l: readonly SesCozumu[], f: (c: SesCozumu) => boolean): number => l.reduce((n, c) => n + (f(c) ? c.konusmaSn : 0), 0) / Math.max(1e-9, l.reduce((n, c) => n + c.konusmaSn, 0));
const tinisi = (c: SesCozumu): number => Math.max(-99, ...c.tinilar.filter(t => t.hz > 45 && t.cikinti >= 12).map(t => t.duzeyDb - c.konusmaDb!));
const tinisizFark = (c: SesCozumu): number => c.farkDb! - (tinisi(c) >= -55 ? c.tinisizPay : 0);
export function renkSapmasi(o: Pick<GrupOzeti, 'renk' | 'renkFark' | 'temelHz'>, bant: number = OKTAV_HZ.length): number | null {
  const r = renkFarki(o.renk, o.renkFark.slice(0, bant), o.temelHz, 6), d = r?.fark.filter((_, i) => r.bant[i]);
  return d ? Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length) : null;
}
export function sesOnerisi(l: readonly SesCozumu[]): SesOnerisi {
  const sn = l.reduce((n, c) => n + c.konusmaSn, 0), olculen = l.filter(c => c.konusmaDb !== null && c.farkDb !== null);
  if (sn < KONUSMA_EN_AZ_SN || !olculen.length) return { dertler: [], emin: false, ileti: 'Yeterince konuşma duyamadım. Daha uzun bir kayıtla yeniden dene.' };
  const konusmaDb = 10 * Math.log10(olculen.reduce((a, c) => a + c.konusmaSn * 10 ** (c.konusmaDb! / 10), 0) / olculen.reduce((a, c) => a + c.konusmaSn, 0));
  const ortancaFark = (f: (c: SesCozumu) => number): number | null => {
    const s = olculen.filter(ornekOlur).sort((a, b) => f(a) - f(b)), toplam = s.reduce((a, c) => a + c.konusmaSn, 0);
    let v: number | null = null, birikim = 0;
    for (const c of s) { v = f(c); birikim += c.konusmaSn; if (birikim * 2 >= toplam) break; }
    return v;
  };
  const farkDb = ortancaFark(c => c.farkDb!), fanFark = ortancaFark(tinisizFark), sure = l.reduce((n, c) => n + c.kare / c.oran, 0), patlama = l.reduce((n, c) => n + c.patlama, 0), siklik = patlama / sure * 10, patlamaDb = Math.max(-99, ...l.map(c => c.patlamaDb ?? -99)), kirpik = l.reduce((n, c) => n + c.kirpik, 0), tepeDb = Math.max(-99, ...l.map(c => c.tepeDb ?? -99));
  const olcum = { konusmaDb, farkDb, tepeDb, kirpik, patlama }, fisilti = olculen.reduce((n, c) => n + c.sesli * c.konusmaSn, 0) / sn < SESLI_EN_AZ, ozet = grupOzeti(olculen), kesin: Dert[] = [], belki: Dert[] = [], ek: string[] = [];
  const koy = (d: Dert, k: boolean, b: boolean): void => { if (k) kesin.push(d); else if (b) belki.push(d); };
  const sonum = ozet.sonum.length ? dortte(ozet.sonum) : 0, cok = ozet.sonum.length >= SONUM_EN_AZ;
  koy('banyo', sonum >= 0.3 && cok, sonum >= (cok ? 0.22 : 0.3));
  koy('ufleme', siklik >= 1.3 && patlamaDb >= 0, patlamaDb >= 0 || (siklik >= 1.3 && patlamaDb >= -3));
  koy('roket', fanFark !== null && fanFark < 40 && !fisilti, fanFark !== null && fanFark < 45);
  const tinili = olculen.filter(c => c.tiniPencere > 0);
  koy('vizilti', tinili.length > 0 && payi(tinili, c => c.tiniPencere >= 3 && tinisi(c) >= -45) > 0.5, tinili.length > 0 && payi(tinili, c => tinisi(c) >= -52) > 0.5);
  const net = (c: SesCozumu): boolean => c.farkDb! >= 40 && c.sTepeDb !== null;
  koy('yilan', payi(olculen, c => net(c) && c.sTepeDb! >= -2.5 && c.sBaskin >= 0.08) > 0.5 && !fisilti, payi(olculen, c => net(c) && c.sTepeDb! >= -4) > 0.5 && !fisilti);
  const sapma = renkSapmasi(ozet, kesin.includes('yilan') ? 5 : undefined);
  if (sapma !== null && !fisilti) { const teneke = sapma >= 7 || payi(olculen, c => c.bantHz > 0 && c.bantHz < DAR_BANT) > 0.5; koy('teneke', teneke, false); if (!teneke) koy('idare', false, sapma >= 4.5 && (ozet.temelHz ?? 0) < INCE_HZ); }
  koy('kirmizi', kirpik / sure * 10 >= 3, kirpik > 0);
  if (l.some(c => c.kirpikAsan > 0)) ek.push('Bazı yerler çok patlak, orayı yeniden kaydet.');
  if (konusmaDb < KISIK) ek.push('Kayıt çok kısık. Bir dahaki sefere mikrofonu biraz aç.');
  for (const l of [kesin, belki]) l.sort((a, b) => sira(a) - sira(b));
  const yaz = (l: Dert[], hafif: boolean): string[] => l.map(d => CUMLE[d]![hafif ? 1 : 0]);
  if (kesin.length) return { dertler: kesin, emin: true, olcum, ileti: [...yaz(kesin, false), ...yaz(belki, true), ...ek].join(' ') };
  if (belki.length) return { dertler: belki, emin: false, olcum, ileti: ['Emin değilim.', ...yaz(belki, true), ...ek].join(' ') };
  return { dertler: [], emin: farkDb !== null, olcum, ileti: [...ek, ...(farkDb === null ? ['Sessiz bir yer bulamadım, arkadaki gürültüyü ölçemedim.'] : ek.length ? [] : ['Belirgin bir sorun bulamadım.'])].join(' ') };
}
