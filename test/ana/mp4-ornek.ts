import type { Oku } from '../../src/ana/mp4.ts';
import { kutu, type SesAkisi } from '../../src/ana/mp4-yaz.ts';

export const u32 = (...v: number[]): Uint8Array => { const b = new Uint8Array(v.length * 4), d = new DataView(b.buffer); v.forEach((x, i) => d.setUint32(i * 4, x >>> 0)); return b; };
export const u64 = (...v: number[]): Uint8Array => { const b = new Uint8Array(v.length * 8), d = new DataView(b.buffer); v.forEach((x, i) => d.setBigInt64(i * 8, BigInt(x))); return b; };
export const yazi = (s: string): Uint8Array => Uint8Array.from(s, c => c.charCodeAt(0));
export const birles = (...l: Uint8Array[]): Uint8Array => Uint8Array.from(l.flatMap(x => [...x]));
export const KARE = 100, FILM = 1000, ZAMAN = 25;

interface Ayar { boy: number; ek?: Uint8Array[]; elst?: Uint8Array; ctts?: number[]; dref?: number; kod?: string; izEk?: Uint8Array[] }
export function kaynak(a: Ayar): { oku: Oku; boy: number; bas: Uint8Array } {
  const kur = (ilk: number): Uint8Array => {
    const stsd = kutu('stsd', u32(0, 1), kutu(a.kod ?? 'avc1', new Uint8Array(70), new Uint8Array(8)));
    const stbl = kutu('stbl', stsd, kutu('stts', u32(0, 1, KARE, 1)), kutu('ctts', u32(0, (a.ctts?.length ?? 4) / 2, ...a.ctts ?? [1, 2, KARE - 1, 1])), kutu('stss', u32(0, 2, 1, 51)), kutu('stsc', u32(0, 1, 1, 10, 1)), kutu('stsz', u32(0, a.boy, KARE)), kutu('co64', u32(0, KARE / 10), u64(...Array.from({ length: KARE / 10 }, (_, i) => ilk + i * 10 * a.boy))));
    const trak = kutu('trak', kutu('tkhd', u32(3, 0, 0, 1, 0, 4000), new Uint8Array(60)), ...(a.elst ? [kutu('edts', a.elst)] : []), ...(a.izEk ?? []),
      kutu('mdia', kutu('mdhd', u32(0, 0, 0, ZAMAN, KARE, 0)), kutu('hdlr', u32(0, 0), yazi('vide'), new Uint8Array(13)), kutu('minf', kutu('vmhd', u32(1, 0, 0)), kutu('dinf', kutu('dref', u32(0, 1), kutu('url ', u32(a.dref ?? 1)))), stbl)));
    return birles(kutu('ftyp', yazi('isom'), u32(512), yazi('isom')), kutu('moov', kutu('mvhd', u32(0, 0, 0, FILM, 4000), new Uint8Array(76), u32(2)), trak, ...(a.ek ?? [])), u32(1), yazi('mdat'), u64(16 + KARE * a.boy));
  };
  const n = kur(0).length, bas = kur(n), boy = n + KARE * a.boy;
  return { bas, boy, oku: async (yer, adet) => { const t = new Uint8Array(Math.max(0, Math.min(adet, boy - yer))); if (yer < n) t.set(bas.subarray(yer, yer + t.length)); for (let y = Math.max(0, Math.ceil((yer - n) / 4096)) * 4096; y + n - yer < t.length; y += 4096) t[y + n - yer] = y / 4096 & 255; return t; } };
}
export const sesli = (sn: number): { s: SesAkisi; veri: Uint8Array } => { const kare = Math.round(sn * 48000), n = Math.ceil((kare + 1024) / 1024) + 1; return { s: { oran: 48000, kanal: 2, tanim: Uint8Array.of(0x11, 0x90), bit: 192000, atla: 1024, kare, boylar: Array.from({ length: n }, (_, i) => 500 + i % 7) }, veri: Uint8Array.from({ length: n * 507 }, (_, i) => i) }; };
