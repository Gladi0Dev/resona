import type { Db, Efekt, Kimlik, Klip, Medya, Proje, SesBelgesi } from '../ortak/proje.ts';
import type { Islem, Karsilastirma, MiksGoruntusu, MiksIzi, MiksKaynagi, MiksKlibi, ZincirDugumu } from '../ortak/sozlesme.ts';
import { islenmisBelge } from './guzellestir.ts';
import { islemKur } from './islemler.ts';

export const dbDogrusal = (d: Db): number => d === '-inf' ? 0 : 10 ** (d / 20);

export function panYasasi(pan: number, yasa: Proje['panYasasi']): { denge: number; mono: number } {
  if (yasa === 0) return { denge: pan, mono: 1 };
  const aci = (pan + 1) * Math.PI / 4, us = yasa / -3;
  const sol = pan >= 1 ? 0 : Math.cos(aci) ** us, sag = pan <= -1 ? 0 : Math.sin(aci) ** us;
  return pan >= 0 ? { denge: pan === 0 ? 0 : 1 - sol / sag, mono: sag } : { denge: sag / sol - 1, mono: sol };
}

export function zincirKur(efektler: readonly Efekt[]): ZincirDugumu[] {
  const l = efektler.filter(e => e.konum === 'faderOnce');
  return l.some(e => e.acik) ? l.map(e => ({ kimlik: e.tur, etkin: e.acik, karisim: e.karisim, ayar: Object.fromEntries(Object.entries(e.param).flatMap(([ad, d]) => typeof d === 'number' ? [[ad, d]] : typeof d === 'boolean' ? [[ad, d ? 1 : 0]] : [])) })) : [];
}

const IKI_KANALLI: ReadonlySet<string> = new Set(['yanki']);
export const zincirKanali = (zincir: readonly ZincirDugumu[], tekKanal: boolean): 1 | 2 => tekKanal && !zincir.some(d => IKI_KANALLI.has(d.kimlik)) ? 1 : 2;

const YANKILI: ReadonlySet<string> = new Set(['yanki', 'eko']);
export const yankiliMi = (zincir: readonly ZincirDugumu[]): boolean => zincir.some(d => d.etkin && d.karisim > 0 && YANKILI.has(d.kimlik));

export const SINIRLAYICI = 'limiter';
export const anaSinirlayici = (p: Proje): Efekt | null => p.master.efektler.find(e => e.tur === SINIRLAYICI && e.konum === 'faderOnce') ?? null;
export function anaSinirlayiciKoy(p: Proje, acik: boolean): Islem | null {
  const e = anaSinirlayici(p);
  if ((e?.acik ?? false) === acik) return null;
  const yeni: Efekt = e ? { ...e, acik } : { id: crypto.randomUUID(), tur: SINIRLAYICI, surum: 1, acik, karisim: 1, konum: 'faderOnce', param: { esik: -1, tavan: -1, diz: 0, 'on-bakis': 5, birakma: 100 } };
  return islemKur(p, acik ? 'Sınırlayıcıyı aç' : 'Sınırlayıcıyı kapat', [{ tablo: 'master', id: p.master.id, alan: 'efektler', deger: e ? p.master.efektler.map(x => x === e ? yeni : x) : [...p.master.efektler, yeni] }]);
}

export type AralikOlcusu = (medya: Kimlik, bas: number, son: number) => number | null | undefined;
export interface MiksSecenegi { ham?: boolean; karsilastirma?: Karsilastirma | null; olcu?: AralikOlcusu | undefined }
const kaynakYeri = (k: Klip, bas: number, oran: number, projeOrani: number): number => (k.icerikBas * oran + bas * projeOrani) / projeOrani;
export interface Kiyas { ham: Medya; yeni: Medya; bas: number; son: number }
export function kiyasAraligi(p: Proje, k: Klip, belgeler: ReadonlyMap<Kimlik, SesBelgesi>, medyalar: ReadonlyMap<Kimlik, Medya>): Kiyas | null {
  const yeniBelge = islenmisBelge(k, belgeler), hamBelge = k.kaynak.tur === 'belge' ? belgeler.get(k.kaynak.belge) : undefined, y = yeniBelge && belgeParcasi(yeniBelge), h = hamBelge && belgeParcasi(hamBelge), yeni = y && medyalar.get(y.medya), ham = h && medyalar.get(h.medya);
  if (!y || !h || !yeni?.ses || !ham?.ses || y.bas !== h.bas) return null;
  const { oran, ornekSayisi } = yeni.ses, bas = Math.round(kaynakYeri(k, y.bas, oran, p.oran)), son = bas + Math.round(k.uzunluk * oran / p.oran);
  return { ham, yeni, bas: Math.min(ornekSayisi, Math.max(0, bas)), son: Math.max(0, Math.min(ornekSayisi, son)) };
}
export const butunMu = (x: Kiyas): boolean => x.bas === 0 && x.son === x.yeni.ses!.ornekSayisi;
export function miksGoruntusu(p: Proje, surum: number, yolCoz: (medya: Medya) => string | null, secenek: MiksSecenegi = {}): MiksGoruntusu {
  const kaynaklar: MiksKaynagi[] = [], klipler: MiksKlibi[] = [], kaynakVar = new Map<Kimlik, MiksKaynagi | null>();
  const medyalar = new Map(p.medya.map(m => [m.id, m])), belgeler = new Map(p.belgeler.map(b => [b.id, b])), buslar = new Map(p.buslar.map(b => [b.id, b]));
  const kaynak = (id: Kimlik): MiksKaynagi | null => {
    let k = kaynakVar.get(id);
    if (k === undefined) {
      const m = medyalar.get(id), yol = m?.ses ? yolCoz(m) : null;
      k = m?.ses && yol !== null ? { id, yol, oran: m.ses.oran, kanal: m.ses.kanal, kare: m.ses.ornekSayisi } : null;
      kaynakVar.set(id, k);
      if (k) kaynaklar.push(k);
    }
    return k;
  };
  const soloVar = p.izler.some(i => i.solo), pan = p.izler.map(i => panYasasi(i.pan, p.panYasasi)), izYeri = new Map(p.izler.map((z, i) => [z.id, i]));
  const izler = p.izler.map((z, i): MiksIzi => {
    let kazanc = dbDogrusal(z.kazanc) * (z.fazTers ? -1 : 1), sustur = z.sustur;
    for (let b = buslar.get(z.cikis), n = 0; b && n < 32; b = buslar.get(b.cikis), n++) { kazanc *= dbDogrusal(b.kazanc) * (b.fazTers ? -1 : 1); sustur ||= b.sustur; }
    return { id: z.id, kazanc, pan: pan[i]!.denge, mono: pan[i]!.mono, sustur: sustur || (soloVar && !z.solo && !z.soloKoru), solo: z.solo || (soloVar && z.soloKoru), zincir: zincirKur(z.efektler) };
  });
  const karsi = new Set(secenek.karsilastirma?.klipler), once = secenek.karsilastirma?.taraf === 'once';
  const sesi = (k: Klip): { s: MiksKaynagi; bas: number; esit: number } | null => {
    const bak = (b: SesBelgesi | null | undefined): { s: MiksKaynagi; bas: number } | null => { const x = b ? belgeParcasi(b) : null, s = x && kaynak(x.medya); return s && s.oran === x.oran ? { s, bas: x.bas } : null; };
    const ham = k.kaynak.tur === 'belge' ? belgeler.get(k.kaynak.belge) : undefined, yeni = secenek.ham ? null : islenmisBelge(k, belgeler), secili = karsi.has(k.id);
    const islenmis = yeni && !(secili && once) ? bak(yeni) : null, c = islenmis ?? bak(ham);
    return c && { ...c, esit: yeni && secili ? esitKazanc(kiyasAraligi(p, k, belgeler, medyalar), islenmis === null, secenek.olcu) : 1 };
  };

  let uzunluk = 0;
  for (const v of p.videolar) if (v.goster) uzunluk = Math.max(uzunluk, v.bas + v.uzunluk);
  for (const k of p.klipler) {
    uzunluk = Math.max(uzunluk, k.bas + k.uzunluk);
    const iz = izYeri.get(k.iz), c = k.sustur || iz === undefined ? null : sesi(k);
    if (iz === undefined || !c) continue;
    const { s, bas } = c;
    klipler.push({ kaynak: s.id, iz, bas: k.bas, uzunluk: k.uzunluk, kaynakBas: kaynakYeri(k, bas, s.oran, p.oran),
      kazanc: dbDogrusal(k.kazanc) * (k.fazTers ? -1 : 1) * c.esit, girisFade: k.girisFade?.uzunluk ?? 0, cikisFade: k.cikisFade?.uzunluk ?? 0, girisCapraz: k.girisFade?.capraz === true, cikisCapraz: k.cikisFade?.capraz === true, kat: k.kat });
  }
  return { surum, oran: p.oran, kaynaklar, izler, klipler, anaZincir: zincirKur(p.master.efektler), anaKazanc: p.master.sustur ? 0 : dbDogrusal(p.master.kazanc) * (p.master.fazTers ? -1 : 1), uzunluk };
}

function esitKazanc(x: Kiyas | null, once: boolean, olcu: AralikOlcusu | undefined): number {
  if (!x) return 1;
  let ham = butunMu(x) ? undefined : olcu?.(x.ham.id, x.bas, x.son), yeni = butunMu(x) ? undefined : olcu?.(x.yeni.id, x.bas, x.son);
  if (typeof ham !== 'number' || typeof yeni !== 'number') { const u = x.yeni.uretim?.param; ham = u?.['lufsHam'] as number | undefined; yeni = u?.['lufs'] as number | undefined; }
  return typeof ham === 'number' && typeof yeni === 'number' ? 10 ** (Math.min(0, once ? yeni - ham : ham - yeni) / 20) : 1;
}

export function belgeParcasi(b: SesBelgesi): { medya: Kimlik; bas: number; oran: number } | null {
  const ilk = b.kanallar[0]?.[0];
  if (!ilk || ilk.medya === null || !b.kanallar.every((l, i) => l.length === 1 && l[0]!.medya === ilk.medya && l[0]!.bas === ilk.bas && l[0]!.kaynakKanal === i)) return null;
  return { medya: ilk.medya, bas: ilk.bas, oran: b.oran };
}

export function miksEksikleri(p: Proje): string[] {
  const c: string[] = [], belgeler = new Map(p.belgeler.map(b => [b.id, b])), say = (n: number, s: string): void => { if (n) c.push(`${n} ${s}`); };
  say(p.klipler.filter(k => { const b = k.kaynak.tur === 'belge' ? belgeler.get(k.kaynak.belge) : undefined; return !b || !belgeParcasi(b); }).length, 'klip çalınamıyor (kurgulanmış ya da eksik ses).');
  say(p.klipler.filter(k => k.efektler.some(e => e.acik)).length + p.buslar.filter(s => s.efektler.some(e => e.acik)).length + [...p.izler, p.master].filter(s => s.efektler.some(e => e.acik && e.konum === 'faderSonra')).length, 'yerde bu sürümün uygulamadığı efekt var.');
  say(p.klipler.filter(k => k.pan !== 0 || k.zarflar.some(z => z.acik && z.noktalar.length)).length, 'klipte pan ya da zarf var; bu sürüm uygulamıyor.');
  say(p.klipler.filter(k => [k.girisFade, k.cikisFade].some(f => f && (f.egri !== 'kosinus' || f.bukum !== 0))).length, 'klipte farklı yumuşatma eğrisi var; standart eğriyle çalınıyor.');
  say(p.otomasyon.filter(o => o.acik && o.noktalar.length).length, 'otomasyon var; bu sürüm uygulamıyor.');
  say([...p.izler, ...p.buslar].filter(s => s.gonderimler.some(g => g.acik)).length + [...p.buslar, p.master].filter(b => b.pan !== 0).length, 'kanalda gönderim ya da grup panı var; bu sürüm uygulamıyor.');
  return c;
}
