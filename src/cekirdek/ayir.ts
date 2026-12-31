import type { Iz, Kimlik, Klip, Medya, Proje } from '../ortak/proje.ts';
import type { AyirDosyasi, MiksGoruntusu } from '../ortak/sozlesme.ts';
import { ozgunSes } from './islemler.ts';
import { miksGoruntusu } from './miks.ts';
import { dosyaAdi } from './yol.ts';

const AD_BOY = 40;
export const SINIRSIZ_IZ = 'Sınırlayıcı izlere girmez. Üst üste koyunca miksten yüksek çıkabilir.';
const kisalt = (ad: string, n: number): string => ad.length <= n ? ad : ad.slice(0, n).replace(/[\ud800-\udbff]$/, '').replace(/[. ]+$/, '');

export function izDosyaAdi(p: Proje, iz: Iz): string {
  const no = String(p.izler.indexOf(iz) + 1).padStart(Math.max(2, String(p.izler.length).length), '0');
  return `${no} ${kisalt(dosyaAdi(`x${iz.ad}`).slice(1).trim(), AD_BOY) || 'İz'}.wav`;
}
export function ayirKlasorAdi(p: Proje, var_: (ad: string) => boolean): string {
  const taban = `${kisalt(dosyaAdi(p.ad), AD_BOY)} - izler`;
  for (let n = 1; ; n++) { const ad = n === 1 ? taban : `${taban} ${n}`; if (!var_(ad)) return ad; }
}

const calinir = (k: Klip): boolean => !k.sustur && k.uzunluk > 0;
export interface IzDurumu { iz: Iz; klip: number; sustu: boolean; sec: boolean }
export function izDurumlari(p: Proje): IzDurumu[] {
  const say = new Map<Kimlik, number>(), ozgun = new Set(ozgunSes(p)?.izler), buslar = new Map(p.buslar.map(b => [b.id, b]));
  for (const k of p.klipler) if (calinir(k)) say.set(k.iz, (say.get(k.iz) ?? 0) + 1);
  const l = p.izler.map(iz => {
    let sustu = iz.sustur || iz.kazanc === '-inf';
    for (let b = buslar.get(iz.cikis), n = 0; b && n < 32; b = buslar.get(b.cikis), n++) sustu ||= b.sustur;
    const klip = say.get(iz.id) ?? 0;
    return { iz, klip, sustu, sec: klip > 0 && !sustu && !ozgun.has(iz) };
  });
  return l.some(d => d.sec) ? l : l.map(d => ({ ...d, sec: d.klip > 0 && !d.sustu }));
}

export function ayirGoruntusu(p: Proje, islenmis: boolean, yolCoz: (m: Medya) => string | null): MiksGoruntusu {
  const acik = <T extends { sustur: boolean }>(x: T): T => ({ ...x, sustur: false });
  const g = miksGoruntusu({ ...p, izler: p.izler.map(z => ({ ...z, sustur: false, solo: false, soloKoru: false })), buslar: p.buslar.map(acik), master: acik(p.master) }, 0, yolCoz, { ham: !islenmis });
  return islenmis ? { ...g, anaZincir: [] } : { ...g, anaZincir: [], anaKazanc: 1, izler: g.izler.map(z => ({ ...z, kazanc: 1, pan: 0, mono: 1, zincir: [] })), klipler: g.klipler.map(k => ({ ...k, kazanc: 1, girisFade: 0, cikisFade: 0 })) };
}

export function ayirDosyalari(p: Proje, g: MiksGoruntusu, izler: readonly Kimlik[], islenmis: boolean): AyirDosyasi[] {
  const istenen = new Set(izler), kanal = new Map(g.kaynaklar.map(k => [k.id, k.kanal]));
  return p.izler.flatMap((z, iz) => {
    if (!istenen.has(z.id)) return [];
    let en = islenmis ? 2 : 1;
    if (!islenmis) for (const k of g.klipler) if (k.iz === iz) en = Math.max(en, kanal.get(k.kaynak) ?? 1);
    return [{ iz, ad: izDosyaAdi(p, z), kanal: en }];
  });
}
export const ayirBoyu = (d: readonly AyirDosyasi[], kare: number, bit: 24 | 32): number => d.reduce((t, x) => t + 128 + kare * x.kanal * bit / 8, 0);
