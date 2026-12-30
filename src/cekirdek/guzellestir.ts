import type { Json, Kimlik, Klip, Medya, Proje, SesBelgesi, Varlik } from '../ortak/proje.ts';
import { DERTLER, type Degisiklik, type GuzelAyar, type Islem, type KlipGuzeli } from '../ortak/sozlesme.ts';
import { islemKur } from './islemler.ts';

export const GUZEL_EKI = 'resona.guzellestir';
export const GUZEL_VARSAYILAN: GuzelAyar = { dertler: [], guc: 50, duzey: false };
const EN_COK_DERT = 32, DERT = /^[a-z0-9-]{1,40}$/;
const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

export function guzelAyarOku(x: unknown): GuzelAyar | null {
  if (!nesneMi(x)) return null;
  const { dertler, guc, duzey } = x;
  if (!Array.isArray(dertler) || dertler.length > EN_COK_DERT || !dertler.every(d => typeof d === 'string' && DERT.test(d))) return null;
  if (typeof guc !== 'number' || !(guc >= 0 && guc <= 100) || typeof duzey !== 'boolean') return null;
  const mikrofon = new Set<string>(DERTLER.filter(d => d.mikrofon).map(d => d.kimlik)), sonMikrofon = dertler.findLast(d => mikrofon.has(d));
  return { dertler: [...new Set<string>(dertler)].filter(d => !mikrofon.has(d) || d === sonMikrofon), guc, duzey };
}
export const guzelAyar = (v: Varlik): GuzelAyar | null => guzelAyarOku(v.ekler?.[GUZEL_EKI]);
export function klipGuzeli(k: Klip): KlipGuzeli | null {
  const e = k.ekler?.[GUZEL_EKI], a = guzelAyarOku(e), belge = nesneMi(e) ? e['belge'] : null;
  return a && { ...a, belge: typeof belge === 'string' ? belge : null };
}
export function islenmisBelge(k: Klip, belgeler: ReadonlyMap<Kimlik, SesBelgesi>): SesBelgesi | null {
  if (k.kaynak.tur !== 'belge') return null;
  const id = klipGuzeli(k)?.belge, b = id ? belgeler.get(id) : undefined, ham = belgeler.get(k.kaynak.belge);
  return b && ham && b.onceki === ham.id && b.oran === ham.oran && b.kanallar.length === ham.kanallar.length ? b : null;
}

export function hamSes(p: Proje, k: Klip): { belge: SesBelgesi; medya: Medya } | null {
  const { kaynak } = k, belge = kaynak.tur === 'belge' ? p.belgeler.find(b => b.id === kaynak.belge) : undefined, id = belge?.kanallar[0]?.[0]?.medya, medya = id ? p.medya.find(m => m.id === id) : undefined;
  return belge && medya?.ses && medya.ses.oran === belge.oran && medya.ses.kanal === belge.kanallar.length && belge.kanallar.every((l, i) => l.length === 1 && l[0]!.medya === id && l[0]!.kaynakKanal === i) ? { belge, medya } : null;
}

function ekKoy(tablo: 'klipler' | 'izler', v: Varlik, ek: GuzelAyar | KlipGuzeli | null): Degisiklik[] {
  const { [GUZEL_EKI]: eski, ...ekler } = v.ekler ?? {};
  if (ek === null) return eski === undefined ? [] : [{ tablo, id: v.id, alan: 'ekler', deger: Object.keys(ekler).length ? ekler : null }];
  return JSON.stringify(eski) === JSON.stringify(ek) ? [] : [{ tablo, id: v.id, alan: 'ekler', deger: { ...ekler, [GUZEL_EKI]: ek as unknown as Json } }];
}
export function izGuzelAyari(p: Proje, iz: Kimlik, ayar: GuzelAyar | null): Islem | null {
  const z = p.izler.find(x => x.id === iz), l = z ? ekKoy('izler', z, ayar) : [];
  return l.length ? islemKur(p, 'Sesi güzelleştir', l) : null;
}
export function hamaDon(p: Proje, klipler: readonly Kimlik[]): Islem | null {
  const s = new Set(klipler), l = p.klipler.filter(k => s.has(k.id)).flatMap(k => ekKoy('klipler', k, null));
  return l.length ? islemKur(p, 'Ham hâline dön', l) : null;
}

export function islenmisBelgeKur(ham: SesBelgesi, medya: Medya): SesBelgesi {
  return { id: crypto.randomUUID(), onceki: ham.id, oran: ham.oran, kanallar: ham.kanallar.map(l => l.map(x => ({ ...x, medya: medya.id }))), isaretler: [] };
}
export interface GuzelNotu { metin: string; iz: Kimlik; kayit: Kimlik }
const EN_COK_NOT = 12, EN_COK_AD = 3;
export function notYazilari(notlar: readonly GuzelNotu[], kayitlar: readonly Omit<GuzelNotu, 'metin'>[], izler: readonly { id: Kimlik; ad: string }[]): string[] {
  const topla = (l: readonly Omit<GuzelNotu, 'metin'>[]): Map<Kimlik, Set<Kimlik>> => { const m = new Map<Kimlik, Set<Kimlik>>(); for (const x of l) m.set(x.iz, (m.get(x.iz) ?? new Set()).add(x.kayit)); return m; };
  const toplam = topla([...kayitlar, ...notlar]), metinler = [...new Set(notlar.map(x => x.metin))];
  return metinler.map(metin => {
    const m = topla(notlar.filter(x => x.metin === metin)), l = izler.flatMap(z => { const n = m.get(z.id)?.size, hepsi = toplam.get(z.id)?.size; return n ? [n === hepsi ? z.ad : `${z.ad} (${hepsi} kayıttan ${n})`] : []; });
    if (toplam.size === 1 && m.size === 1 && [...m.values()][0]!.size === [...toplam.values()][0]!.size) return metin;
    return `${l.slice(0, EN_COK_AD).join(', ')}${l.length > EN_COK_AD ? ` ve ${l.length - EN_COK_AD} ses daha` : ''}: ${metin}`;
  }).slice(0, EN_COK_NOT);
}

export function islenecekKlipler(once: Proje, simdi: Proje, istenen: ReadonlySet<Kimlik>): Kimlik[] {
  const imza = (k: Klip): string => JSON.stringify([k.kaynak, k.ekler?.[GUZEL_EKI]]), eski = new Map(once.klipler.map(k => [k.id, imza(k)])), soylar = new Map<string, Klip[]>();
  for (const k of once.klipler) { const a = eski.get(k.id)!, l = soylar.get(a); if (l) l.push(k); else soylar.set(a, [k]); }
  const parcasi = (k: Klip): boolean => {
    const l = soylar.get(imza(k)) ?? [], ortak = l.filter(x => x.icerikBas < k.icerikBas + k.uzunluk && k.icerikBas < x.icerikBas + x.uzunluk), soy = ortak.length ? ortak : l;
    return soy.length > 0 && (soy.every(x => istenen.has(x.id)) || soy.some(x => istenen.has(x.id) && x.iz === k.iz));
  };
  return simdi.klipler.filter(k => eski.has(k.id) ? istenen.has(k.id) && eski.get(k.id) === imza(k) : parcasi(k)).map(k => k.id);
}

export interface IslenmisSes { hamBelge: Kimlik; medya: Medya; belge: SesBelgesi }
function ayniBoy(p: Proje, x: IslenmisSes): boolean {
  const ham = p.belgeler.find(b => b.id === x.hamBelge), a = p.medya.find(m => m.id === ham?.kanallar[0]?.[0]?.medya)?.ses, b = x.medya.ses;
  return !!a && !!b && x.medya.tur === 'islenmis' && x.belge.onceki === x.hamBelge && a.oran === b.oran && a.kanal === b.kanal && a.ornekSayisi === b.ornekSayisi;
}
export function islenmisKoy(p: Proje, klipler: readonly Kimlik[], sesler: readonly IslenmisSes[], ayar: GuzelAyar, bos: readonly Kimlik[] = []): Islem | null {
  if (!sesler.every(x => ayniBoy(p, x))) return null;
  const s = new Set(klipler), hamKalan = new Set(bos), medyalar = new Set(p.medya.map(m => m.id)), belgeler = new Set(p.belgeler.map(b => b.id)), yer = new Map(sesler.map(x => [x.hamBelge, x])), kalici: Degisiklik[] = [], ileri: Degisiklik[] = [];
  for (const k of p.klipler) {
    if (!s.has(k.id) || k.kaynak.tur !== 'belge') continue;
    const x = yer.get(k.kaynak.belge);
    if (x || hamKalan.has(k.kaynak.belge) || (!sesler.length && !bos.length)) ileri.push(...ekKoy('klipler', k, { ...ayar, belge: x?.belge.id ?? null }));
  }
  if (!ileri.length) return null;
  for (const { medya, belge } of sesler) {
    if (!medyalar.has(medya.id)) { medyalar.add(medya.id); kalici.push({ tablo: 'medya', id: medya.id, deger: medya }); }
    if (!belgeler.has(belge.id)) kalici.push({ tablo: 'belgeler', id: belge.id, deger: belge });
  }
  return islemKur(p, 'Sesi güzelleştir', ileri, kalici);
}
