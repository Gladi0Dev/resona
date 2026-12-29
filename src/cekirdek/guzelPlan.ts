import type { Kimlik, Proje } from '../ortak/proje.ts';
import { DERTLER, type Dert, type GuzelAyar, type IslemAdimi, type SesCozumu, type SesOnerisi, type ZincirDugumu } from '../ortak/sozlesme.ts';

export const HAZIR_DERTLER: readonly Dert[] = ['iyi', 'idare', 'ufleme', 'roket', 'fisilti'];
export const PLAN_SURUMU = 2;
export const DUZEY_HEDEFI = -23;
const EN_COK_KAZANC = 30, SESSIZ_EN_AZ_SN = 0.3, TEMIZ_FARK = 55, KAPI_FARK = 60, KISMA_BUTCESI = 18, SESLI_EN_AZ = 0.35, FISILTI_AZALTMA = 6, KALIN_CARPAN = 0.75, KALIN_EN_AZ = 50, HAFIF_DENGE = 1.2, TASMA_PAYI = 6;

type Cift = readonly [elli: number, yuz: number];
interface Tarif { kes?: Cift; patlama?: Cift; tik?: true; gurultu?: Cift; kapi?: Cift; denge?: Cift; oran?: Cift; esik?: number; oranEnCok?: number }
const TARIFLER: Partial<Record<Dert, Tarif>> = {
  iyi: { kes: [60, 75], oran: [1.5, 2], esik: -24 },
  idare: { kes: [70, 80], tik: true, gurultu: [5, 9], oran: [1.7, 2.5], esik: -26 },
  ufleme: { patlama: [12, 24], kes: [60, 75] },
  roket: { kes: [80, 100], gurultu: [9, 15], kapi: [3, 6], oranEnCok: 1.5 },
  fisilti: { gurultu: [6, 9], denge: [1.6, 2.4], oran: [2, 3], esik: -26 },
};
const ara = (c: Cift | undefined, g: number, sifir = 0): number => !c ? sifir : g <= 0.5 ? sifir + (c[0] - sifir) * g * 2 : c[0] + (c[1] - c[0]) * (g - 0.5) * 2;

export interface PlanGrubu { lufs: number | null; duzeyDb: number; ornek: { kaynak: Kimlik; cozum: SesCozumu } | null; panYasasi?: Proje['panYasasi'] }
export interface GuzelTarifi { isci: IslemAdimi[]; canli: ZincirDugumu[]; ornek: Kimlik | null; notlar: string[] }
const sessizSn = (c: SesCozumu): number => c.sessizlikler.reduce((n, x) => n + x.son - x.bas, 0) / c.oran;
export const ornekOlur = (c: SesCozumu): boolean => sessizSn(c) >= SESSIZ_EN_AZ_SN;
const farki = (c: SesCozumu): number | null => c.konusmaDb === null || c.gurultuDb === null ? null : c.konusmaDb - c.gurultuDb;
const dugum = (kimlik: string, ayar: Record<string, number>): ZincirDugumu => ({ kimlik, etkin: true, karisim: 1, ayar });
const yuvarla = (x: number): number => Math.round(x * 1000) / 1000;

export function guzelTarifi(ayar: GuzelAyar, c: SesCozumu, grup: PlanGrubu): GuzelTarifi {
  if (c.tepeDb === null) return { isci: [], canli: [], ornek: null, notlar: ['Kayıt boş, içinde hiç ses yok.'] };
  const s: GuzelTarifi = { isci: [], canli: [], ornek: null, notlar: [] }, g = ayar.guc / 100, secili = new Set(ayar.dertler), l = g > 0 ? DERTLER.flatMap(d => { const t = secili.has(d.kimlik) ? TARIFLER[d.kimlik] : undefined; return t ? [t] : []; }) : [];
  const enCok = (ad: 'patlama' | 'gurultu' | 'kapi'): number => Math.max(0, ...l.map(t => ara(t[ad], g))), carpan = (ad: 'oran' | 'denge'): number => Math.max(1, ...l.map(t => ara(t[ad], g, 1)));
  const fark = farki(c), sesli = c.sesli >= SESLI_EN_AZ, kazanc = yuvarla(ayar.duzey ? grup.duzeyDb : 0), seviye = grup.lufs === null ? null : grup.lufs + kazanc - DUZEY_HEDEFI, temiz = fark !== null && fark > TEMIZ_FARK;
  const tavanOran = temiz ? Infinity : Math.min(...l.map(t => t.oranEnCok ?? Infinity)), tavan = ayar.duzey ? c.kanal === 1 ? Math.min(-1, TAVAN - (grup.panYasasi ?? 0)) : TAVAN : -1;
  const patlama = enCok('patlama');
  if (patlama && c.patlama) s.isci.push({ efekt: 'patlama-gider', ayar: { azaltma: yuvarla(patlama) }, karisim: 1 });
  else if (patlama) s.notlar.push('Patlama bulunamadı, o adım atlandı.');
  if (l.some(t => t.tik)) s.isci.push({ efekt: 'citirti-temizle', ayar: { esik: 400, genislik: Math.min(40, Math.round(20 * c.oran / 48000)) }, karisim: 1 });
  let gurultu = Math.min(enCok('gurultu'), sesli ? 48 : FISILTI_AZALTMA);
  if (gurultu && temiz) { gurultu = 0; s.notlar.push('Ses zaten temiz, gürültü azaltma atlandı.'); }
  if (gurultu) {
    const yer = ornekOlur(c) ? c : grup.ornek?.cozum;
    if (yer) {
      const tam = Math.ceil(gurultu), karisim = (1 - 10 ** (-gurultu / 20)) / (1 - 10 ** (-tam / 20));
      s.isci.push({ efekt: 'gurultu-azalt', ayar: { azaltma: tam }, karisim, ogren: yer.sessizlikler });
      if (yer !== c) s.ornek = grup.ornek!.kaynak;
    } else { gurultu = 0; s.notlar.push('Kayıtta sessiz yer yok, gürültü azaltılamadı.'); }
  }
  let kes = Math.max(0, ...l.map(t => t.kes ? ara(t.kes, g, 20) : 0));
  if (kes && c.temelHz !== null) kes = Math.min(kes, Math.max(KALIN_EN_AZ, KALIN_CARPAN * c.temelHz));
  if (kes) s.canli.push(dugum('klasik-suzgec', { tur: 0, yon: 1, derece: 2, frekans: yuvarla(kes) }));
  const kapi = Math.min(enCok('kapi'), KISMA_BUTCESI - gurultu);
  if (kapi > 0 && sesli && fark !== null && fark <= KAPI_FARK && c.gurultuDb !== null) s.canli.push(dugum('gurultu-kapisi', { esik: yuvarla(Math.max(-96, Math.min(-6, c.gurultuDb + 6))), azaltma: yuvarla(-kapi), atak: 10, tutma: 150, birakma: 150 }));
  if (kazanc) s.canli.push(dugum('kazanc', { kazanc }));
  if (seviye === null) { if (l.length || ayar.duzey) s.notlar.push('Ses çok kısık, düzeyi ayarlanamadı.'); } else {
    const istenen = { denge: carpan('denge'), oran: carpan('oran') }, denge = tavanOran < Infinity ? Math.min(istenen.denge, HAFIF_DENGE) : istenen.denge, oran = Math.min(istenen.oran, tavanOran);
    if (denge < istenen.denge || oran < istenen.oran) s.notlar.push('Fan sesi yükselmesin diye düzey dengeleme hafif tutuldu.');
    if (denge > 1) s.canli.push(dugum('kompresor', { esik: esikle(-40 + seviye), makyaj: yuvarla(DENGE_MAKYAJ * (1 - 1 / denge)), diz: 12, oran: yuvarla(denge), 'on-bakis': 100, atak: 100, birakma: 600 }));
    if (oran > 1) s.canli.push(dugum('kompresor', { esik: esikle(Math.min(...l.map(t => t.esik ?? 0)) + seviye), makyaj: yuvarla(MAKYAJ * (1 - 1 / oran)), diz: 6, oran: yuvarla(oran), 'on-bakis': 0, atak: 10, birakma: 120 }));
  }
  if (s.canli.some(d => d.kimlik === 'kompresor') || (s.isci.length + s.canli.length > 0 && (c.tepeDb ?? -99) + kazanc > tavan - TASMA_PAYI)) s.canli.push(dugum('limiter', { esik: tavan, tavan, diz: 0, 'on-bakis': 5, birakma: 100 }));
  return s;
}
const MAKYAJ = 5, DENGE_MAKYAJ = 14, TAVAN = -3;
const esikle = (x: number): number => yuvarla(Math.max(-60, Math.min(0, x)));

export function guzelPlani(ayar: GuzelAyar, c: SesCozumu, grup: PlanGrubu): { adimlar: IslemAdimi[]; ornek: Kimlik | null; notlar: string[] } {
  const t = guzelTarifi(ayar, c, grup);
  return { adimlar: [...t.isci, ...t.canli.map(d => ({ efekt: d.kimlik, ayar: d.ayar, karisim: d.karisim }))], ornek: t.ornek, notlar: t.notlar };
}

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

const CUMLE: Partial<Record<Dert, readonly [string, string]>> = { roket: ['Arkada sürekli bir gürültü var.', 'Arkada hafif bir gürültü olabilir.'], ufleme: ['P ve B harflerinde patlama var.', 'Yer yer hafif patlama olabilir.'] };
const KONUSMA_EN_AZ_SN = 3, KISIK = -40;
export function sesOnerisi(l: readonly SesCozumu[]): SesOnerisi {
  const sn = l.reduce((n, c) => n + c.konusmaSn, 0), olculen = l.filter(c => c.konusmaDb !== null && c.gurultuDb !== null);
  if (sn < KONUSMA_EN_AZ_SN || !olculen.length) return { dertler: [], emin: false, ileti: 'Yeterince konuşma duyamadım. Daha uzun bir kayıtla yeniden dene.' };
  const konusmaDb = 10 * Math.log10(olculen.reduce((a, c) => a + c.konusmaSn * 10 ** (c.konusmaDb! / 10), 0) / olculen.reduce((a, c) => a + c.konusmaSn, 0));
  const sirali = olculen.filter(ornekOlur).sort((a, b) => farki(a)! - farki(b)!), toplam = sirali.reduce((a, c) => a + c.konusmaSn, 0);
  let farkDb: number | null = null, birikim = 0;
  for (const c of sirali) { farkDb = farki(c); birikim += c.konusmaSn; if (birikim * 2 >= toplam) break; }
  const sure = l.reduce((n, c) => n + c.kare / c.oran, 0), patlama = l.reduce((n, c) => n + c.patlama, 0), siklik = patlama / sure * 10, patlamaDb = Math.max(-99, ...l.map(c => c.patlamaDb ?? -99)), kirpik = l.reduce((n, c) => n + c.kirpik, 0), tepeDb = Math.max(-99, ...l.map(c => c.tepeDb ?? -99));
  const olcum = { konusmaDb, farkDb, tepeDb, kirpik, patlama }, fisilti = olculen.reduce((n, c) => n + c.sesli * c.konusmaSn, 0) / sn < SESLI_EN_AZ, kesin: Dert[] = [], belki: Dert[] = [], ek: string[] = [];
  if (farkDb !== null && farkDb < 45) (farkDb < 40 && !fisilti ? kesin : belki).push('roket');
  if (siklik >= 1.3 && patlamaDb >= 0) kesin.push('ufleme'); else if (patlamaDb >= 0 || (siklik >= 1.3 && patlamaDb >= -3)) belki.push('ufleme');
  if (kirpik) ek.push('Ses yer yer kırpılmış, bu düzelmez. Mikrofonu kısıp yeniden kaydet.');
  if (konusmaDb < KISIK) ek.push('Kayıt çok kısık. Bir dahaki sefere mikrofonu biraz aç.');
  const yaz = (l: Dert[], hafif: boolean): string[] => l.map(d => CUMLE[d]![hafif ? 1 : 0]);
  if (kesin.length) return { dertler: kesin, emin: true, olcum, ileti: [...yaz(kesin, false), ...yaz(belki, true), ...ek].join(' ') };
  if (belki.length) return { dertler: belki, emin: false, olcum, ileti: ['Emin değilim.', ...yaz(belki, true), ...ek].join(' ') };
  return { dertler: [], emin: farkDb !== null, olcum, ileti: [...ek, ...(farkDb === null ? ['Sessiz bir yer bulamadım, arkadaki gürültüyü ölçemedim.'] : ek.length ? [] : ['Belirgin bir sorun bulamadım.'])].join(' ') };
}
