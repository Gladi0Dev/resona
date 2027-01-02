import type { AygitBilgisi } from './sozlesme.ts';

const SOZCUK_DISI = new Set(['asio', 'driver', 'surucu', 'mikrofon', 'microphone', 'float', 'audio', 'usb', 'gen', 'the', 'ses']);
const sozcukler = (ad: string): string[] => ad.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(s => s.length > 1 && !SOZCUK_DISI.has(s));
function puanla(ad: string, girisler: readonly AygitBilgisi[]): { g: AygitBilgisi; puan: number }[] {
  const ara = new Set(sozcukler(ad));
  return girisler.filter(g => g.kip !== 'asio').map(g => ({ g, puan: new Set(sozcukler(g.ad).filter(s => ara.has(s))).size }));
}
export function windowsKarsiligi(ad: string, girisler: readonly AygitBilgisi[]): AygitBilgisi | null {
  const l = puanla(ad, girisler), en = l.reduce<{ g: AygitBilgisi; puan: number } | null>((a, x) => x.puan > (a?.puan ?? 0) ? x : a, null);
  return en?.g ?? l.find(x => x.g.varsayilan)?.g ?? l[0]?.g ?? null;
}
export function kesinKarsilik(ad: string, girisler: readonly AygitBilgisi[]): AygitBilgisi | null {
  const l = puanla(ad, girisler), en = Math.max(0, ...l.map(x => x.puan)), es = l.filter(x => x.puan === en);
  return en > 0 && es.length === 1 ? es[0]!.g : null;
}

const FLOAT = /\(?\bfloat\b\)?/i, kokAd = (ad: string): string => ad.replace(FLOAT, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
export const floatMi = (a: AygitBilgisi): boolean => a.kip === 'asio' && FLOAT.test(a.ad);
export function floatKardesi(a: AygitBilgisi, girisler: readonly AygitBilgisi[]): AygitBilgisi | null {
  return a.kip !== 'asio' || floatMi(a) ? null : girisler.find(g => floatMi(g) && kokAd(g.ad) === kokAd(a.ad)) ?? null;
}
