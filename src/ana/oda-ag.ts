import { net, session } from 'electron';
import { ODA_PROTOKOL, ODA_SINIR, YOKLAMA, YOKLAMA_YANITI, type DosyaKimligi, type OdaHatasi, type OdaKimligi } from '../ortak/oda.ts';
import { hataOku, sunucuAdresi, yanitCoz, YANIT_SINIRI, type OdaYaniti } from '../cekirdek/oda.ts';
import type { Oku } from '../cekirdek/sema.ts';

export interface OdaSoketi { send(s: string): void; close(): void; addEventListener(ad: 'open' | 'message' | 'close' | 'error', f: (e: { data?: unknown; code?: number }) => void): void }
export interface OdaTasiyici { fetch(adres: string, init: RequestInit): Promise<Response>; soket(adres: string, basliklar: Record<string, string>): OdaSoketi }

const izinli = new Map<string, number>();
export function odaOturumu(surum: string): OdaTasiyici {
  const o = session.fromPartition('oda', { cache: false }), ua = `Resona/${surum}`;
  o.setUserAgent(ua, '*');
  o.setPermissionRequestHandler((_w, _i, cb) => cb(false));
  o.setPermissionCheckHandler(() => false);
  o.webRequest.onBeforeRequest((d, cb) => { let k = ''; try { k = new URL(d.url).origin; } catch { } cb({ cancel: !izinli.has(k) }); });
  return {
    fetch: (adres, init) => o.fetch(adres, init),
    soket: (adres, basliklar) => new net.WebSocket(adres, { session: o, headers: { ...basliklar, 'User-Agent': ua, 'Accept-Language': '*' } }) as unknown as OdaSoketi,
  };
}
export function sunucuIzni(sunucu: string): () => void {
  const k = sunucuAdresi(sunucu).http;
  let acik = true;
  izinli.set(k, (izinli.get(k) ?? 0) + 1);
  return () => { if (!acik) return; acik = false; const n = izinli.get(k)! - 1; if (n) izinli.set(k, n); else izinli.delete(k); };
}

export class Durduruldu extends Error { override name = 'Durduruldu'; }
const JSON_MS = 30_000, PARCA_MS = 600_000;
async function govdeOku(y: Response, enCok: number): Promise<Uint8Array | null> {
  if (!y.body || Number(y.headers.get('content-length') ?? 0) > enCok) { await y.body?.cancel().catch(() => {}); return y.body ? null : new Uint8Array(0); }
  const l: Uint8Array[] = [], o = y.body.getReader();
  for (let n = 0; ;) {
    const { done, value } = await o.read();
    if (done) return l.length === 1 ? l[0]! : Buffer.concat(l);
    n += value.length;
    if (n > enCok) { await o.cancel().catch(() => {}); return null; }
    l.push(value);
  }
}
interface HamYanit { durum: number; protokol: string | null; govde: Uint8Array }
export type ParcaYaniti = { tamam: true; veri: Uint8Array } | { tamam: false; hata: OdaHatasi | null };

export class OdaAgi {
  private readonly t: OdaTasiyici; private readonly kok: { http: string; ws: string }; private readonly yetki: string;
  constructor(t: OdaTasiyici, sunucu: string, oda: OdaKimligi, yetki: string) { const a = sunucuAdresi(sunucu); this.t = t; this.yetki = yetki; this.kok = { http: `${a.http}/v1/oda/${oda}`, ws: `${a.ws}/v1/oda/${oda}/bag` }; }

  private async ham(yontem: string, yol: string, govde: Uint8Array | object | null, iptal: AbortSignal, enCok: number, sure: number, yetki: string | null): Promise<HamYanit | null> {
    const ikili = govde instanceof Uint8Array, dur = AbortSignal.any([iptal, AbortSignal.timeout(sure)]);
    try {
      const y = await this.t.fetch(`${this.kok.http}${yol}`, { method: yontem, credentials: 'omit', redirect: 'error', signal: dur, headers: { 'Resona-Protokol': String(ODA_PROTOKOL), ...(yetki === null ? {} : { Authorization: yetki }), ...(govde === null ? {} : { 'Content-Type': ikili ? 'application/octet-stream' : 'application/json' }) }, ...(govde === null ? {} : { body: ikili ? govde as Uint8Array<ArrayBuffer> : JSON.stringify(govde) }) });
      const protokol = y.headers.get('resona-protokol'), b = await govdeOku(y, y.status === 200 ? enCok : ODA_SINIR.json);
      return b && { durum: y.status, protokol, govde: b };
    } catch { if (iptal.aborted) throw new Durduruldu(); return null; }
  }
  async iste<Tip>(yontem: 'GET' | 'POST' | 'PUT' | 'DELETE', yol: string, oku: Oku<Tip>, govde: object | null, iptal: AbortSignal, yetki: string | null = this.yetki): Promise<OdaYaniti<Tip>> {
    const y = await this.ham(yontem, yol, govde, iptal, YANIT_SINIRI, JSON_MS, yetki);
    return y ? yanitCoz(y.durum, y.protokol, y.govde, oku) : { tamam: false, hata: null };
  }
  async parcaKoy<Tip>(dosya: DosyaKimligi, no: number, veri: Uint8Array, oku: Oku<Tip>, iptal: AbortSignal): Promise<OdaYaniti<Tip>> {
    const y = await this.ham('PUT', `/dosya/${dosya}/parca/${no}`, veri, iptal, ODA_SINIR.json, PARCA_MS, this.yetki);
    return y ? yanitCoz(y.durum, y.protokol, y.govde, oku) : { tamam: false, hata: null };
  }
  async parcaAl(dosya: DosyaKimligi, no: number, boy: number, iptal: AbortSignal): Promise<ParcaYaniti> {
    const y = await this.ham('GET', `/dosya/${dosya}/parca/${no}`, null, iptal, boy, PARCA_MS, this.yetki);
    return !y ? { tamam: false, hata: null } : y.durum !== 200 ? { tamam: false, hata: hataOku(y.durum, y.protokol, y.govde) } : y.protokol && y.govde.length === boy ? { tamam: true, veri: y.govde } : { tamam: false, hata: null };
  }
  bag(s: { yokla: number; sessiz: number }, f: { acildi(): void; ileti(metin: string): void; kapandi(kod: number, sustu: boolean): void }): Bag { return new Bag(this.t.soket(this.kok.ws, { 'Resona-Protokol': String(ODA_PROTOKOL), Authorization: this.yetki }), s, f); }
}

export class Bag {
  private readonly s: OdaSoketi; private readonly z: NodeJS.Timeout; private bitti = false; private acik = false; private son = performance.now(); private readonly kapandi: (kod: number, sustu: boolean) => void;
  constructor(s: OdaSoketi, { yokla, sessiz }: { yokla: number; sessiz: number }, f: { acildi(): void; ileti(metin: string): void; kapandi(kod: number, sustu: boolean): void }) {
    this.s = s; this.kapandi = f.kapandi;
    let sorulan = performance.now();
    this.z = setInterval(() => {
      const t = performance.now();
      if (t - this.son > sessiz) return this.bit(1006, true);
      if (this.acik && t - sorulan >= yokla) { sorulan = t; this.gonder(YOKLAMA); }
    }, Math.max(20, Math.min(1000, yokla / 4)));
    s.addEventListener('open', () => { if (this.bitti) return; this.acik = true; this.son = performance.now(); f.acildi(); });
    s.addEventListener('message', e => { if (this.bitti) return; this.son = performance.now(); if (typeof e.data === 'string' && e.data !== YOKLAMA_YANITI) f.ileti(e.data); });
    s.addEventListener('close', e => this.bit(e.code ?? 1006, false));
    s.addEventListener('error', () => {});
  }
  gonder(metin: string): boolean { if (!this.acik || this.bitti) return false; try { this.s.send(metin); return true; } catch { return false; } }
  private bit(kod: number, sustu: boolean): void { if (this.bitti) return; this.bitti = true; clearInterval(this.z); try { this.s.close(); } catch { } this.kapandi(kod, sustu); }
  kapat(): void { this.bit(1000, false); }
}
