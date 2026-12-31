import fs from 'node:fs';
import path from 'node:path';
import type { OdaDurumu } from '../../src/ortak/oda.ts';
import type { GidisManifesti } from '../../src/ortak/paket.ts';
import type { Alim, Kimlik, Medya, Proje, Replik } from '../../src/ortak/proje.ts';
import type { KopruOlay } from '../../src/ortak/sozlesme.ts';
import * as I from '../../src/cekirdek/islemler.ts';
import { sunucuKoduYaz } from '../../src/cekirdek/oda.ts';
import { dahaYenisiAcilmis } from '../../src/cekirdek/paket.ts';
import type { OdaSoketi, OdaTasiyici } from '../../src/ana/oda-ag.ts';
import { Oda } from '../../src/ana/oda.ts';
import { Oturum } from '../../src/ana/oturum.ts';
import { hedefBul } from '../../src/ana/paket.ts';
import { ozet, wavYap, yeni } from '../cekirdek/uretec.ts';

export const KURMA = '20'.repeat(32), bekle = (ms: number): Promise<void> => new Promise(c => setTimeout(c, ms));
export const nodeTasiyici: OdaTasiyici = { fetch: (a, i) => fetch(a, i), soket: (a, b) => new WebSocket(a, { headers: { ...b, 'User-Agent': 'Resona/sinama' } } as unknown as string[]) as unknown as OdaSoketi };
export const sunucuKodu = (sunucu: string): string => sunucuKoduYaz({ kurma: Buffer.from(KURMA, 'hex'), sunucu });
export async function kadar<T>(ne: string, f: () => T | null | undefined | false, ms = 20_000): Promise<T> { for (const t = performance.now(); ;) { const v = f(); if (v) return v; if (performance.now() - t > ms) throw new Error(`olmadı: ${ne}`); await bekle(10); } }
export const klasorler = (kok: string): string[] => { try { return fs.readdirSync(kok).map(a => path.join(kok, a)); } catch { return []; } };
export const duyulan = (p: Proje, r: Kimlik): Alim[] => { const l = new Set(p.klipler.flatMap(k => k.kaynak.tur === 'belge' && !k.sustur ? [k.kaynak.belge] : [])); return p.alimlar.filter(a => a.replik === r && l.has(a.belge)); };

export class Kisi {
  readonly kok: string; readonly projeler: string; readonly oda: Oda; o: Oturum | null = null; durum: OdaDurumu | null = null; pano = ''; kayitta = false; caliyor = false; mesgul = false; kasa = true;
  readonly olaylar: KopruOlay[] = []; readonly sorular: string[] = []; yanit = 1;
  constructor(kok: string, { hiz = 0.02, tasiyici = nodeTasiyici }: { hiz?: number; tasiyici?: OdaTasiyici } = {}) {
    this.kok = kok; this.projeler = path.join(kok, 'projeler'); fs.mkdirSync(this.projeler, { recursive: true });
    const gizle = (s: string): string => Buffer.from(Buffer.from(s).map(x => x ^ 0x5a)).toString('base64'), ac = (s: string): string => Buffer.from(Buffer.from(s, 'base64').map(x => x ^ 0x5a)).toString();
    this.oda = new Oda({
      kok: path.join(kok, 'veri', 'oda'), tasiyici: () => tasiyici, yerel: true, hiz, yay: this.yay, oturum: () => this.o, engel: (o, kendi) => this.o !== o || this.kayitta || this.mesgul || o.depo.salt !== null || o.eklemeSayisi > kendi, caliyor: () => this.caliyor, kayitta: () => this.kayitta,
      kasa: { sifrele: async s => this.kasa ? gizle(s) : null, coz: async s => this.kasa ? ac(s) : null }, pano: { oku: async () => this.pano, yaz: async m => { this.pano = m; } },
      ayniKlasor: (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase(), hedefAc: m => this.hedefAc(m), bosuKaldir: async () => {},
    });
  }
  readonly yay = (o: KopruOlay): void => { if (o.t === 'oda') this.durum = o.oda; else if (o.t === 'durum') this.oda.degisti(); if (o.t !== 'durum') this.olaylar.push(o); };
  private readonly ayar = { mainKlasor: '', yedek: null, yay: this.yay, miks: () => {} };
  get p(): Proje { return this.o!.proje; }
  replik(i: number): Replik { return this.p.replikler[i]!; }
  async kapat(): Promise<void> { const { o } = this; if (!o) return; await this.oda.projeKapaniyor(); await o.kapat(); this.o = null; this.durum = null; }
  private async koy(o: Oturum): Promise<Oturum> { await this.kapat(); await o.basla(); this.o = o; await this.oda.projeAcildi(o); return o; }
  yeniProje(ad: string): Promise<Oturum> { return this.koy(Oturum.yeni(this.projeler, ad, this.ayar)); }
  projeAc(klasor = klasorler(this.projeler)[0]!): Promise<Oturum> { return this.koy(Oturum.oku(klasor, this.ayar)); }
  private async hedefAc(m: GidisManifesti): Promise<{ o: Oturum; yeni: boolean; uygula: boolean }> {
    const h = await hedefBul(m, this.o, () => klasorler(this.projeler)), eski = h.proje !== null && dahaYenisiAcilmis(h.proje, m);
    if (h.engel && !eski) throw new Error(h.engel);
    if (h.hedef === 'yeni') await this.yeniProje(m.proje.ad); else if (h.hedef === 'baska') await this.projeAc(h.klasor!);
    return { o: this.o!, yeni: h.hedef === 'yeni', uygula: !eski };
  }
  async replikler(l: [string, string][]): Promise<void> { for (const [i, [metin, kisi]] of l.entries()) { await this.o!.islemUygula(I.replikEkle(this.p, { giris: 48_000 * (1 + i * 3), cikis: 48_000 * (3 + i * 3), metin })!); await this.o!.islemUygula(I.replikKisi(this.p, this.p.replikler.at(-1)!.id, kisi)!); } }
  metin(i: number, metin: string): Promise<void> { return this.o!.islemUygula(I.replikDegistir(this.p, this.replik(i).id, { metin })!); }
  async kaydet(replik: Kimlik, tohum = 1, kare = 4800): Promise<Kimlik> {
    const id = yeni(), veri = wavYap(Float32Array.from({ length: kare }, (_, i) => Math.sin((i + tohum * 7) * (0.01 + tohum / 1000)) / 3), 48_000, 1, 'f32'), yol = `medya/kayit/${id}.wav`;
    fs.writeFileSync(path.join(this.o!.klasor, yol), veri, { flush: true });
    const m: Medya = { id, ad: 'Kayıt', konum: { tur: 'proje', yol }, boy: veri.length, sha256: ozet(veri), tur: 'kayit', ses: { oran: 48_000, kanal: 1, ornekSayisi: kare, depo: 'f32' }, kayit: { zaman: new Date().toISOString(), olculenOran: null, bosluklar: [], yarim: false } }, belge = I.belgeKur(m), alim = I.alimKur(m, belge);
    await this.o!.islemUygula(I.alimYerlestir(this.p, { medya: m, belge, alim, replik, konum: this.p.replikler.find(r => r.id === replik)!.giris })!);
    return alim.id;
  }
  async katil(davet: string, ad: string, karakterler: string[]): Promise<void> {
    this.pano = davet;
    const { davet: id } = await this.oda.davetOku(null), k = await this.oda.katil(id, ad);
    await this.oda.basla(k.karakterler.filter(x => karakterler.includes(x.ad)).map(x => x.id));
  }
  ses(a: Alim): Buffer { return fs.readFileSync(this.o!.depo.yolCoz(this.p.medya.find(m => m.id === a.hamMedya)!)!); }
}
