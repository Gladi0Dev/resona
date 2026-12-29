import type { AsioBilgisi, AygitBilgisi } from '../../ortak/sozlesme.ts';

export interface KanalSecenegi { deger: string; ad: string; kanallar: number[] }
const EN_COK_KANAL = 32;

export function kanalSecenekleri(sayi: number, adlar: readonly string[], secili: readonly number[]): KanalSecenegi[] {
  const n = Math.min(Math.max(1, sayi), EN_COK_KANAL), l: KanalSecenegi[] = [], koy = (kanallar: number[], ad: string): void => { l.push({ deger: kanallar.join(), ad, kanallar }); };
  if (n === 1) { koy([0], 'Tek (mono)'); koy([0, 0], 'Stereo, iki yanda aynı ses'); }
  else {
    for (let i = 0; i < n; i++) koy([i], `${i + 1}. kanal (mono)${adlar[i] ? `: ${adlar[i]}` : ''}`);
    for (let i = 0; i + 1 < n; i += 2) koy([i, i + 1], `${i + 1} ve ${i + 2} (stereo)`);
  }
  if (!l.some(k => k.deger === secili.join())) koy([...secili], secili.map(k => k + 1).join(' ve '));
  return l;
}

const SOZCUK_DISI = new Set(['asio', 'driver', 'surucu', 'mikrofon', 'microphone', 'float', 'audio', 'usb', 'gen', 'the', 'ses']);
const sozcukler = (ad: string): string[] => ad.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(s => s.length > 1 && !SOZCUK_DISI.has(s));
export function windowsKarsiligi(ad: string, girisler: readonly AygitBilgisi[]): AygitBilgisi | null {
  const ara = new Set(sozcukler(ad)), puan = (g: AygitBilgisi): number => new Set(sozcukler(g.ad).filter(s => ara.has(s))).size, l = girisler.filter(g => g.kip !== 'asio');
  const en = l.reduce<AygitBilgisi | null>((a, g) => puan(g) > (a ? puan(a) : 0) ? g : a, null);
  return en ?? l.find(g => g.varsayilan) ?? l[0] ?? null;
}

export function bicimYaz(bicim: string): string {
  const m = /^(Int|Float)(\d+)LSB(\d*)$/.exec(bicim);
  return m ? `${m[3] || m[2]} bit${m[1] === 'Float' ? ' float' : ''}` : bicim;
}
const ms = (kare: number, oran: number): string => (kare * 1000 / oran).toFixed(1).replace('.', ',');
export const asioOzeti = (a: AsioBilgisi): string => `Arabellek ${a.arabellek} örnek (${ms(a.arabellek, a.aygitOrani)} ms), sürücünün bildirdiği gecikme ${ms(a.gecikmeKare, a.aygitOrani)} ms.`;
