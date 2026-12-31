import fs from 'node:fs';
import path from 'node:path';
import type { DosyaKimligi, Kutu, OdaDosyaTuru, OdaKimligi, OdaNedeni, OdaRolu, UyeKimligi } from '../ortak/oda.ts';
import type { GidisManifesti, Hamli } from '../ortak/paket.ts';
import type { Kimlik } from '../ortak/proje.ts';
import { ODA_KIMLIGI, type GidenHali, type GidisIzi, type GonderenBaglari } from '../cekirdek/oda.ts';
import { paketOku } from '../cekirdek/paket.ts';
import { guvenliJson } from '../cekirdek/sema.ts';
import { crcSatiri, crcSatiriOku, satirlar } from '../cekirdek/wavDosya.ts';

export interface Kasa { sifrele(duz: string): Promise<string | null>; coz(sifreli: string): Promise<string | null> }
export interface OdaSirlari { odaSirri: Buffer; katilma: Buffer | null; anahtar: Buffer }
export interface OdaKaydi { surum: 1; oda: OdaKimligi; uye: UyeKimligi; rol: OdaRolu; sunucu: string; ad: string; proje: Kimlik | null; klasor: string | null; karakterler: Kimlik[]; kendiliginden: boolean; bitti: OdaNedeni | null; sifreli: string | null }
export interface SunucuKaydi { sunucu: string | null; ad: string; sifreli: string | null }

export interface Giden { dosya: DosyaKimligi; tur: OdaDosyaTuru; hal: GidenHali; boy: number; ustveri: Kutu; parcalar: string[]; replik: Kimlik | null; alim: Kimlik | null; medya: Kimlik | null; yenilendi: boolean }
export type GelenHali = 'duyuldu' | 'iniyor' | 'indi' | 'islendi' | 'bozuk' | 'bildirildi';
export interface Gelen { dosya: DosyaKimligi; gonderen: UyeKimligi; tur: OdaDosyaTuru; boy: number; ustveri: Kutu; sira: number; hal: GelenHali; replik: Kimlik | null }
export interface BilinenUye { uye: UyeKimligi; rol: OdaRolu; sira: number; ad: string; sonGorulme: number; gitti: boolean }
export interface OdaEki { kunye: Kutu | null; kuruldu: boolean; yonetmen: UyeKimligi | null; davetGitti: boolean; video: Kimlik | null; gitmeyen: number; uyeler: BilinenUye[]; baglar: GonderenBaglari; iz: GidisIzi | null; yazildi: string | null }
export interface DefterSatiri { giden?: Giden[]; gelen?: Gelen[]; sil?: DosyaKimligi[]; ek?: Partial<OdaEki> }

const EN_COK_JSON = 1024 * 1024, EN_COK_DEFTER = 256 * 1024 * 1024;
const kayitYolu = (klasor: string): string => path.join(klasor, 'oda.json');
export const odaKlasoru = (kok: string, oda: OdaKimligi): string => path.join(kok, oda);
export const gidenYolu = (klasor: string, dosya: DosyaKimligi): string => path.join(klasor, 'giden', `${dosya}.resonapaket`);
export const gelenYolu = (klasor: string, dosya: DosyaKimligi): string => path.join(klasor, 'gelen', `${dosya}.resonapaket`);
export const videoKlasoru = (proje: string, dosya: DosyaKimligi): string => path.join(proje, 'medya', `.oda-${dosya}`);

async function yerineYaz(yol: string, veri: string | Buffer): Promise<void> {
  const g = `${yol}.yeni`, d = await fs.promises.open(g, 'w');
  try { await d.writeFile(veri); await d.sync(); } finally { await d.close(); }
  for (let i = 0; ; i++) try { return await fs.promises.rename(g, yol); } catch (e) {
    if (i >= 4 || !['EPERM', 'EACCES', 'EBUSY'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e;
    await new Promise(c => setTimeout(c, 100));
  }
}
function jsonOku(yol: string): Record<string, unknown> | null {
  try { const s = fs.lstatSync(yol), x: unknown = s.isFile() && s.size <= EN_COK_JSON ? JSON.parse(fs.readFileSync(yol, 'utf8')) : null; return typeof x === 'object' && x !== null && !Array.isArray(x) ? x as Record<string, unknown> : null; } catch { return null; }
}
const yazi = (x: unknown): x is string => typeof x === 'string';
const kimlikMi = (x: unknown): x is string => yazi(x) && ODA_KIMLIGI.test(x);
const bosYazi = (x: unknown): string | null => yazi(x) ? x : null;
const NEDENLER: readonly unknown[] = ['kapandi', 'atildin', 'eskiSurum', 'anahtarYok', 'baskaYerde'];

export function odaKaydiOku(klasor: string): OdaKaydi | null {
  const x = jsonOku(kayitYolu(klasor));
  if (!x || x['surum'] !== 1 || !kimlikMi(x['oda']) || x['oda'] !== path.basename(klasor) || !kimlikMi(x['uye']) || (x['rol'] !== 'yonetmen' && x['rol'] !== 'oyuncu') || !yazi(x['sunucu']) || !yazi(x['ad'])) return null;
  return { surum: 1, oda: x['oda'], uye: x['uye'], rol: x['rol'], sunucu: x['sunucu'], ad: x['ad'], proje: bosYazi(x['proje']), klasor: bosYazi(x['klasor']), karakterler: Array.isArray(x['karakterler']) ? x['karakterler'].filter(yazi) : [],
    kendiliginden: x['kendiliginden'] !== false, bitti: NEDENLER.includes(x['bitti']) ? x['bitti'] as OdaNedeni : null, sifreli: bosYazi(x['sifreli']) };
}
export async function odaKaydiYaz(klasor: string, k: OdaKaydi): Promise<void> { for (const a of ['giden', 'gelen']) await fs.promises.mkdir(path.join(klasor, a), { recursive: true }); await yerineYaz(kayitYolu(klasor), JSON.stringify(k)); }
export function odaKayitlari(kok: string): OdaKaydi[] {
  try { return fs.readdirSync(kok, { withFileTypes: true }).filter(e => e.isDirectory() && ODA_KIMLIGI.test(e.name)).flatMap(e => odaKaydiOku(path.join(kok, e.name)) ?? []); } catch { return []; }
}
export interface SonGidis { dosya: DosyaKimligi; manifest: Hamli<GidisManifesti> }
const sonGidisYolu = (klasor: string): string => path.join(klasor, 'songidis.json');
export const sonGidisYaz = (klasor: string, s: SonGidis): Promise<void> => yerineYaz(sonGidisYolu(klasor), JSON.stringify({ dosya: s.dosya, ham: s.manifest.ham ?? null, manifest: s.manifest }));
export async function sonGidisOku(klasor: string): Promise<SonGidis | null> {
  try {
    const { dosya, ham, manifest } = guvenliJson(await fs.promises.readFile(sonGidisYolu(klasor))) as { dosya?: unknown; ham?: unknown; manifest?: unknown }, m = paketOku(manifest);
    return m.tur === 'gidis' && kimlikMi(dosya) ? { dosya, manifest: yazi(ham) ? { ...m, ham } : m } : null;
  } catch { return null; }
}
export const odaSil = (klasor: string): Promise<void> => fs.promises.rm(klasor, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

export const sirlariKapat = (k: Kasa, s: OdaSirlari): Promise<string | null> => k.sifrele(JSON.stringify({ odaSirri: s.odaSirri.toString('hex'), katilma: s.katilma?.toString('hex') ?? null, anahtar: s.anahtar.toString('hex') }));
export async function sirlariAc(k: Kasa, sifreli: string | null): Promise<OdaSirlari | null> {
  const duz = sifreli === null ? null : await k.coz(sifreli);
  try {
    const x = JSON.parse(duz ?? 'null') as { odaSirri?: unknown; katilma?: unknown; anahtar?: unknown } | null, al = (v: unknown, boy: number): Buffer | null => yazi(v) && v.length === boy * 2 && /^[0-9a-f]+$/.test(v) ? Buffer.from(v, 'hex') : null;
    const odaSirri = al(x?.odaSirri, 16), anahtar = al(x?.anahtar, 32);
    return odaSirri && anahtar ? { odaSirri, anahtar, katilma: al(x?.katilma, 16) } : null;
  } catch { return null; }
}

const sunucuYolu = (kok: string): string => path.join(kok, 'sunucu.json');
export function sunucuKaydiOku(kok: string): SunucuKaydi { const x = jsonOku(sunucuYolu(kok)); return { sunucu: bosYazi(x?.['sunucu']), ad: bosYazi(x?.['ad']) ?? '', sifreli: bosYazi(x?.['sifreli']) }; }
export async function sunucuKaydiYaz(kok: string, s: SunucuKaydi): Promise<void> { await fs.promises.mkdir(kok, { recursive: true }); await yerineYaz(sunucuYolu(kok), JSON.stringify(s)); }

const BOS_EK: OdaEki = { kunye: null, kuruldu: false, yonetmen: null, davetGitti: true, video: null, gitmeyen: 0, uyeler: [], baglar: {}, iz: null, yazildi: null };
const satirGecerli = (x: unknown): x is DefterSatiri => {
  if (typeof x !== 'object' || x === null) return false;
  const { giden = [], gelen = [], sil = [], ek = {} } = x as DefterSatiri, TUR: readonly string[] = ['gidis', 'video', 'donus'];
  return Array.isArray(giden) && Array.isArray(gelen) && Array.isArray(sil) && sil.every(kimlikMi) && typeof ek === 'object' && ek !== null && [...giden, ...gelen].every(r => kimlikMi(r?.dosya) && TUR.includes(r.tur) && yazi(r.hal) && yazi(r.ustveri) && Number.isSafeInteger(r.boy)) && giden.every(g => Array.isArray(g.parcalar)) && gelen.every(g => kimlikMi(g.gonderen) && Number.isSafeInteger(g.sira));
};
interface Icerik { giden: Map<DosyaKimligi, Giden>; gelen: Map<DosyaKimligi, Gelen>; ek: OdaEki }
function isle(c: Icerik, s: DefterSatiri): void {
  for (const id of s.sil ?? []) { c.giden.delete(id); c.gelen.delete(id); }
  for (const g of s.giden ?? []) c.giden.set(g.dosya, g);
  for (const g of s.gelen ?? []) c.gelen.set(g.dosya, g);
  if (s.ek) c.ek = { ...c.ek, ...s.ek };
}
export function defterOku(klasor: string): Icerik {
  const c: Icerik = { giden: new Map(), gelen: new Map(), ek: { ...BOS_EK } };
  let b: Buffer;
  try { const y = path.join(klasor, 'defter.jsonl'); if (fs.statSync(y).size > EN_COK_DEFTER) return c; b = fs.readFileSync(y); } catch { return c; }
  for (const { satir, tam } of satirlar(b)) { const x = tam ? crcSatiriOku(satir) : undefined; if (!satirGecerli(x)) break; isle(c, x); }
  return c;
}

function toparla(c: Icerik): void {
  for (const g of [...c.giden.values()]) {
    if (g.tur !== 'donus' && g.hal !== 'hazir' && g.hal !== 'yukleniyor') c.giden.delete(g.dosya);
    else if (g.hal === 'yukleniyor') c.giden.set(g.dosya, { ...g, hal: 'hazir' });
  }
  const son = Math.max(...[...c.gelen.values()].map(g => g.tur === 'gidis' && g.hal !== 'bozuk' ? g.sira : -1));
  for (const g of [...c.gelen.values()]) if (g.hal === 'bildirildi' || (g.tur !== 'donus' && g.hal === 'bozuk') || (g.tur === 'gidis' && g.sira < son)) c.gelen.delete(g.dosya);
}

const SIKISMA = 16 * 1024 * 1024;
export class Defter {
  private readonly yol: string; private readonly c: Icerik;
  private d: fs.promises.FileHandle | null = null; private sira: Promise<unknown> = Promise.resolve(); private kapandi = false; private eklenen = 0;
  private constructor(klasor: string, c: Icerik) { this.yol = path.join(klasor, 'defter.jsonl'); this.c = c; }
  static async ac(klasor: string): Promise<Defter> { const c = defterOku(klasor), d = new Defter(klasor, c); toparla(c); await d.sikistir(); return d; }
  get giden(): ReadonlyMap<DosyaKimligi, Giden> { return this.c.giden; }
  get gelen(): ReadonlyMap<DosyaKimligi, Gelen> { return this.c.gelen; }
  get ek(): Readonly<OdaEki> { return this.c.ek; }

  private async sikistir(): Promise<void> {
    const { giden, gelen, ek } = this.c;
    await yerineYaz(this.yol, [{ ek }, ...[...giden.values()].map(g => ({ giden: [g] })), ...[...gelen.values()].map(g => ({ gelen: [g] }))].map(crcSatiri).join(''));
    this.d = await fs.promises.open(this.yol, 'a'); this.eklenen = 0;
  }
  yaz(s: DefterSatiri): Promise<void> {
    const is = this.sira.then(async () => {
      if (this.kapandi) throw new Error('oda defteri kapalı');
      if (this.eklenen > SIKISMA) { const { d } = this; this.d = null; await d?.close().catch(() => {}); }
      if (!this.d) await this.sikistir();
      const satir = crcSatiri(s);
      try { await this.d!.appendFile(satir); await this.d!.datasync(); this.eklenen += satir.length; } catch (e) { const d = this.d; this.d = null; await d?.close().catch(() => {}); throw e; }
      isle(this.c, s);
    });
    this.sira = is.catch(() => {});
    return is;
  }
  kapat(): Promise<void> { return this.sira.then(async () => { if (this.kapandi) return; this.kapandi = true; await this.d?.close().catch(() => {}); this.d = null; }); }
}
