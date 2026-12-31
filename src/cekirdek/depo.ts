import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ResonaDosyasi, Medya, Proje } from '../ortak/proje.ts';
import { PAKET_BAGI } from '../ortak/paket.ts';
import type { BasvuruVerisi, Islem } from '../ortak/sozlesme.ts';
import { Basvurular, islenmisYolu } from './basvuru.ts';
import { bosProje } from './bosProje.ts';
import { OTO_ARA, seyrelt, type OtoNokta } from './otoNokta.ts';
import { farkIslemi, IslemHatasi, islemKur, uygula as islemUygula } from './islemler.ts';
import { EN_COK_DOSYA, islemOku, projeOku, projeYaz, SemaHatasi, SURUM, type Artik, type OkunanProje } from './sema.ts';
import { crcSatiri, crcSatiriOku, satirlar } from './wavDosya.ts';
import { dosyaAdi, ESKI_KILIT, medyaYoluGecerli, projeDosyasiMi } from './yol.ts';

export type DepoKodu = 'yok' | 'dolu' | 'kilitli' | 'bozuk' | 'yeniSurum' | 'salt' | 'gecersiz' | 'yazilamadi' | 'kapali' | 'uzun';
export class DepoHatasi extends Error { override name = 'DepoHatasi'; readonly kod: DepoKodu; constructor(kod: DepoKodu, ileti: string) { super(ileti); this.kod = kod; } }

export interface AcilisRaporu {
  nesil: string;
  islem: number;
  bozukNesiller: string[];
  bozukGunluk: { dosya: string; satir: number; kalanSatir: number } | null;
  disaridanDegismis: boolean;
  uyarilar: string[];
}
export interface Nokta { ad: string; zaman: string; dosya: string; oto?: true }

const EN_COK_GECMIS = 500, NESIL_ISLEM = 500, NESIL_BAYT = 8 * 1024 * 1024, SAKLA = 20, SAKLA_GUN = 7;
export const COP = /^islenmis-(\d{4})(\d{2})(\d{2})$/;
const DIZIN_MS = 50, BOY_MS = 3000;
const KOK = /^(\d{6,9})-([0-9a-f]{32})$/, EXLOCK = 0x10000000;
export const MEDYA_KLASORLERI = ['kayit', 'ice-alinan', 'islenmis', 'video', 'altyazi'] as const;
const ICERIK = ['nesil', 'islem', 'cop', 'onbellek', 'medya', ...MEDYA_KLASORLERI.map(m => `medya/${m}`)];
const SALT_YAZILAMIYOR = 'Bu klasöre yazılamıyor. Dinleyebilirsin, değiştiremezsin.';

interface Adim { n: number; islem: Islem }
interface Satir { n: number; tur: 'islem' | 'geriAl' | 'yinele'; hedef: number; islem: Islem }
interface Gunluk { baslik: { onceki: string | null; n: number } | null; satirlar: Satir[]; boy: number; bozuk: { satir: number; kalanSatir: number } | null; sonEksik: boolean }

const ozet = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');
const no = (kok: string): number => Number(KOK.exec(kok)![1]);
const ileti = (h: unknown): string => h instanceof Error ? h.message : String(h);

function gunlukBasligi(yol: string, kok: string): { onceki: string | null; n: number } | null {
  let fd = -1;
  try {
    fd = fs.openSync(yol, 'r');
    const b = new Uint8Array(1024), k = fs.readSync(fd, b, 0, b.length, 0), s = satirlar(b.subarray(0, k)).next().value;
    const x = s && crcSatiriOku(s.satir) as Record<string, unknown> | null | undefined;
    return x ? baslikMi(x, kok) : null;
  } catch { return null; } finally { if (fd >= 0) fs.closeSync(fd); }
}
function baslikMi(x: Record<string, unknown>, kok: string): { onceki: string | null; n: number } | null {
  const { onceki: o, n } = x;
  return x['tur'] === 'bas' && x['nesil'] === kok && typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && (o === null || (typeof o === 'string' && KOK.test(o))) ? { onceki: o, n } : null;
}

function gunlukOku(yol: string, kok: string, sureBak = (): void => {}): Gunluk {
  const g: Gunluk = { baslik: null, satirlar: [], boy: 0, bozuk: null, sonEksik: false };
  let b: Uint8Array;
  try { if (fs.statSync(yol).size > EN_COK_DOSYA) throw new Error(); b = fs.readFileSync(yol); } catch { return g; }
  let sira = 0, konum = 0;
  for (const s of satirlar(b)) {
    sira++; sureBak();
    const x = crcSatiriOku(s.satir) as Record<string, unknown> | null | undefined;
    try {
      if (typeof x !== 'object' || x === null) throw new Error();
      const n = x['n'];
      if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) throw new Error();
      if (sira === 1) {
        g.baslik = baslikMi(x, kok);
        if (!g.baslik) throw new Error();
      } else {
        if (n !== g.baslik!.n + sira - 1) throw new Error();
        const tur = x['geriAl'] !== undefined ? 'geriAl' : x['yinele'] !== undefined ? 'yinele' : 'islem', hedef = tur === 'islem' ? n : x[tur];
        g.satirlar.push({ n, tur, hedef: typeof hedef === 'number' ? hedef : -1, islem: islemOku({ ad: x['ad'], geri: x['geri'] ?? [], ileri: x['ileri'], kalici: x['kalici'] }) });
      }
    } catch { g.bozuk = { satir: sira, kalanSatir: [...satirlar(b.subarray(konum))].length }; break; }
    konum = s.son; g.sonEksik = !s.tam;
  }
  g.boy = konum;
  return g;
}

const noktaSaati = (iso: string): string => { const t = new Date(iso), i = (n: number): string => String(n).padStart(2, '0'); return `${i(t.getDate())}.${i(t.getMonth() + 1)}.${t.getFullYear()} ${i(t.getHours())}.${i(t.getMinutes())}`; };
function kokListesi(proje: string, klasor: 'nesil' | 'islem', uzanti: string): string[] {
  let l: string[];
  try { l = fs.readdirSync(path.join(proje, klasor)); } catch { return []; }
  return l.filter(a => a.endsWith(uzanti) && KOK.test(a.slice(0, -uzanti.length))).map(a => a.slice(0, -uzanti.length)).sort((a, b) => no(b) - no(a) || (a < b ? -1 : 1));
}
function nesilOku(proje: string, kok: string): OkunanProje | null {
  let b: Uint8Array;
  try { const y = path.join(proje, 'nesil', `${kok}.json`); if (fs.statSync(y).size > EN_COK_DOSYA) return null; b = fs.readFileSync(y); } catch { return null; }
  return ozet(b).startsWith(KOK.exec(kok)![2]!) ? projeOku(b) : null;
}
function noktaOku(proje: string): { noktalar: Nokta[]; bozuk: boolean } {
  const c: Nokta[] = [], y = path.join(proje, 'nesil', 'noktalar.jsonl');
  let bozuk = false, b: Uint8Array;
  try { b = fs.readFileSync(y); } catch (h) { return { noktalar: c, bozuk: (h as NodeJS.ErrnoException).code !== 'ENOENT' }; }
  for (const s of satirlar(b)) {
    if (!s.satir.length) continue;
    const x = crcSatiriOku(s.satir) as Record<string, unknown> | null | undefined;
    if (x && typeof x['ad'] === 'string' && typeof x['zaman'] === 'string' && typeof x['dosya'] === 'string' && KOK.test(x['dosya'])) c.push({ ad: x['ad'].slice(0, 200), zaman: x['zaman'], dosya: x['dosya'] }); else bozuk = true;
  }
  return { noktalar: c, bozuk };
}
function otoOku(proje: string): OtoNokta[] {
  let b: Uint8Array;
  try { b = fs.readFileSync(path.join(proje, 'nesil', 'otomatik.jsonl')); } catch { return []; }
  return [...satirlar(b)].flatMap(s => {
    const x = s.satir.length ? crcSatiriOku(s.satir) as Record<string, unknown> | null | undefined : null;
    return x && typeof x['neden'] === 'string' && typeof x['zaman'] === 'string' && Number.isFinite(Date.parse(x['zaman'])) && typeof x['dosya'] === 'string' && KOK.test(x['dosya']) ? [{ neden: x['neden'].slice(0, 200), zaman: x['zaman'], dosya: x['dosya'] }] : [];
  });
}
export async function diskBasvurulari(proje: string, dinlen: () => Promise<void>): Promise<BasvuruVerisi | null> {
  const { noktalar, bozuk } = noktaOku(proje), nesiller = kokListesi(proje, 'nesil', '.json'), ilk = nesiller.slice(0, SAKLA).at(-1), nesilde = new Set(nesiller), b = new Basvurular();
  if (bozuk || !ilk || noktalar.some(x => !nesilde.has(x.dosya))) return null;
  for (const k of nesiller) {
    await dinlen();
    let o: OkunanProje | null;
    try { o = nesilOku(proje, k); } catch { return null; }
    if (!o) { if (!fs.existsSync(path.join(proje, 'nesil', `${k}.json`)) && !noktalar.some(x => x.dosya === k)) continue; return null; }
    b.proje(o.dosya.proje, o.artiklar);
  }
  const gunlukler = kokListesi(proje, 'islem', '.gunluk').filter(k => no(k) >= no(ilk)), gunlukte = new Set(gunlukler);
  if (nesiller.some(k => no(k) >= no(ilk) && !gunlukte.has(k))) return null;
  for (const k of gunlukler) {
    await dinlen();
    const g = gunlukOku(path.join(proje, 'islem', `${k}.gunluk`), k);
    if (!g.baslik || g.bozuk || g.sonEksik) return null;
    for (const s of g.satirlar) b.islem(s.islem);
  }
  return b.veri;
}

const baglar = (l: Islem['ileri']): boolean => l.some(d => d.tablo === 'proje' && 'alan' in d && d.alan === 'ekler' && typeof d.deger === 'object' && d.deger !== null && PAKET_BAGI in d.deger);
const bagKuran = (i: Islem): boolean => baglar(i.ileri) && !baglar(i.geri);

class Gecmis {
  geri: Adim[] = []; ileri: Adim[] = [];
  isle(s: Satir): void {
    if (s.tur === 'islem') { this.geri.push({ n: s.n, islem: s.islem }); this.ileri = []; if (this.geri.length > EN_COK_GECMIS) this.geri.shift(); return; }
    const [al, ver] = s.tur === 'geriAl' ? [this.geri, this.ileri] : [this.ileri, this.geri];
    if (al.at(-1)?.n === s.hedef) ver.push(al.pop()!); else { this.geri = []; this.ileri = []; }
  }
}

export class Depo {
  readonly klasor: string;
  proje!: Proje;
  surum = 0;
  salt: string | null = null;
  diskte = true;
  yazmaHatasi: string | null = null;
  rapor: AcilisRaporu = { nesil: '', islem: 0, bozukNesiller: [], bozukGunluk: null, disaridanDegismis: false, uyarilar: [] };
  private gecmis = new Gecmis();
  private artiklar: Artik[] = [];
  private ara = SURUM[1];
  private kok: string | null = null;
  private n = 0;
  private nesilN = 0;
  private fd = -1;
  private konum = 0;
  private bekleyen: Uint8Array[] = [];
  private kilit = -1;
  private kapandi = false;
  private acilis!: Proje;
  private bitis = Infinity;
  private noktaMs = Date.now();
  private noktaN = 0;

  private constructor(klasor: string) { this.klasor = path.resolve(klasor); }
  private yol(...p: string[]): string { return path.join(this.klasor, ...p); }

  static olustur(klasor: string, ad: string, oran: Proje['oran']): Depo {
    const d = new Depo(klasor);
    if (fs.existsSync(d.klasor) && fs.readdirSync(d.klasor).length) throw new DepoHatasi('dolu', 'Bu klasörde zaten dosyalar var. Başka bir ad seç.');
    try {
      for (const k of ICERIK) fs.mkdirSync(d.yol(k), { recursive: true });
      d.kilitle();
      if (d.salt !== null) throw Object.assign(new Error('klasöre yazma izni yok'), { code: 'EACCES' });
      d.proje = d.acilis = bosProje(ad, oran);
      d.nesilYaz();
    } catch (h) { d.birak(); throw h instanceof DepoHatasi || (h as NodeJS.ErrnoException).code ? h : new DepoHatasi('yazilamadi', `Proje oluşturulamadı: ${ileti(h)}`); }
    return d;
  }

  static ac(klasor: string, secenek: { salt?: boolean; sure?: number } = {}): Depo {
    const d = new Depo(klasor);
    if (secenek.salt && secenek.sure !== undefined) d.bitis = performance.now() + secenek.sure;
    if (!fs.existsSync(d.yol('nesil'))) throw new DepoHatasi('yok', 'Bu klasörde Resona projesi yok.');
    if (secenek.salt) d.salt = 'Proje yalnız bakmak için açıldı.';
    else if ((d.salt = d.klasorBagi()) === null) {
      d.kilitle();
      if (d.salt === null) try { for (const k of ICERIK) fs.mkdirSync(d.yol(k), { recursive: true }); } catch { d.salt = SALT_YAZILAMIYOR; }
    }
    try { d.oku(); } catch (h) { d.birak(); throw h; }
    d.noktaN = d.n;
    if (d.salt === null && d.n > 0) d.acilisNoktasi();
    return d;
  }

  private kilitle(): void {
    try { this.kilit = fs.openSync(this.yol(fs.existsSync(this.yol(ESKI_KILIT)) ? ESKI_KILIT : 'resona.kilit'), fs.constants.O_RDWR | fs.constants.O_CREAT | (process.platform === 'win32' ? EXLOCK : 0)); } catch (h) {
      const kod = (h as NodeJS.ErrnoException).code;
      if (kod === 'EPERM' || kod === 'EACCES' || kod === 'EROFS') { this.salt = SALT_YAZILAMIYOR; return; }
      throw kod === 'EBUSY' ? new DepoHatasi('kilitli', 'Bu proje başka bir pencerede açık.') : new DepoHatasi('yazilamadi', `Proje klasörüne yazılamıyor (${kod ?? ileti(h)}).`);
    }
  }
  private klasorBagi(): string | null {
    for (const k of ICERIK) try {
      if (fs.lstatSync(this.yol(k)).isSymbolicLink()) return `“${k}” klasörü projenin dışına bağlanmış. Proje yalnız bakmak için açıldı; klasörün kendisini projeye taşıyınca düzenlenir.`;
    } catch (h) { if ((h as NodeJS.ErrnoException).code !== 'ENOENT') return `“${k}” klasörüne ulaşılamıyor.`; }
    return null;
  }
  private birak(): void {
    for (const f of [this.fd, this.kilit]) if (f >= 0) try { fs.closeSync(f); } catch { }
    this.fd = this.kilit = -1; this.kapandi = true;
  }

  private sureBak = (): void => { if (performance.now() > this.bitis) throw new DepoHatasi('uzun', 'Projeyi okumak uzun sürüyor.'); };
  private oku(): void {
    const nesiller = kokListesi(this.klasor, 'nesil', '.json'), gunlukler = kokListesi(this.klasor, 'islem', '.gunluk'), r = this.rapor;
    const gunluk = (k: string): Gunluk => gunlukOku(this.yol('islem', `${k}.gunluk`), k, this.sureBak);
    let bulunan: { o: OkunanProje; kok: string; g: Gunluk } | null = null;
    for (const k of nesiller) {
      let o: OkunanProje | null = null;
      try { o = nesilOku(this.klasor, k); } catch (h) {
        if (!(h instanceof SemaHatasi)) throw h;
        if (h.yeniSurum) throw new DepoHatasi('yeniSurum', h.message);
        r.uyarilar.push(`${k}.json kabul edilmedi: ${h.message}`);
      }
      this.sureBak();
      if (!o) { r.bozukNesiller.push(`nesil/${k}.json`); continue; }
      const g = gunluk(k);
      if (bulunan) { if (g.baslik && !g.bozuk && bulunan.o.dosya.oncekiOzet === KOK.exec(k)![2]) bulunan = { o, kok: k, g }; break; }
      bulunan = { o, kok: k, g };
      if (g.baslik) break;
      r.bozukGunluk = { dosya: `islem/${k}.gunluk`, satir: 1, kalanSatir: g.bozuk?.kalanSatir ?? 0 };
    }
    if (!bulunan) throw new DepoHatasi('bozuk', 'Projenin hiçbir kaydı okunamadı. Dosyalar yerinde duruyor.');
    const { o } = bulunan;
    let { kok, g } = bulunan;
    r.nesil = kok; r.uyarilar.push(...o.uyarilar);
    this.artiklar = o.artiklar; this.ara = Math.max(SURUM[1], o.dosya.surum[1]); this.salt ??= o.salt;
    this.proje = o.dosya.proje; this.kok = kok;

    let izlenen = false, dizin: Map<string, { k: string; n: number }[]> | null = null;
    const izleyen = (onceki: string, n: number): string | null => {
      if (!dizin) {
        dizin = new Map();
        for (const k of gunlukler) if (no(k) > no(onceki)) { const b = gunlukBasligi(this.yol('islem', `${k}.gunluk`), k); if (b?.onceki) { const e = dizin.get(b.onceki); if (e) e.push({ k, n: b.n }); else dizin.set(b.onceki, [{ k, n: b.n }]); } }
      }
      return dizin.get(onceki)?.find(x => x.n === n && no(x.k) > no(onceki))?.k ?? null;
    };
    if (this.bitis === Infinity) this.gecmisiKur(kok, g);
    this.n = this.nesilN = g.baslik?.n ?? 0;
    for (;;) {
      const bozuk = this.yenidenUygula(g);
      const sonraki = izleyen(kok, this.n);
      if (!sonraki || !g.baslik) { if (bozuk && g.baslik) r.bozukGunluk = { dosya: `islem/${kok}.gunluk`, ...bozuk }; break; }
      kok = sonraki; g = gunluk(sonraki); izlenen = true;
    }
    this.acilis = this.proje;
    if (this.bitis !== Infinity) return;
    r.disaridanDegismis = this.disaridanDegismisMi([...nesiller, ...gunlukler]);
    if (r.bozukNesiller.length) r.uyarilar.push(izlenen && !r.bozukGunluk ? `Son kayıt okunamadı; önceki sürümden ve ${r.islem} işlemden aynısı kuruldu.` : `Son kayıt yarım kalmış. Bir önceki sürüm ve sonraki ${r.islem} işlem geri yüklendi.`);
    if (r.bozukGunluk) r.uyarilar.push(`İşlem günlüğü ${r.bozukGunluk.satir}. satırda bozuk; oraya kadarki her şey geri yüklendi, sonraki ${r.bozukGunluk.kalanSatir} satır okunamadı. Dosya saklandı.`);
    if (r.disaridanDegismis) r.uyarilar.push('Proje dosyası Resona dışında değiştirilmiş. Son kayıt açıldı.');
    if (this.salt !== null) return;

    const enUst = Math.max(...[...nesiller, ...gunlukler].map(no));
    if (r.bozukGunluk || r.bozukNesiller.length || izlenen || !g.baslik || g.sonEksik || no(kok) !== enUst) {
      this.kok = kok;
      try { this.nesilYaz(); } catch (h) { this.salt = `Proje klasörüne yazılamıyor (${ileti(h)}). Yalnız bakabilirsin.`; }
    } else {
      const y = this.yol('islem', `${kok}.gunluk`);
      try { if (bagliDosya(y)) this.nesilYaz(); else { this.fd = fs.openSync(y, 'r+'); this.konum = g.boy; } } catch (h) { this.salt = `Proje klasörüne yazılamıyor (${ileti(h)}). Yalnız bakabilirsin.`; }
    }
  }
  private yenidenUygula(g: Gunluk): { satir: number; kalanSatir: number } | null {
    for (let i = 0; i < g.satirlar.length; i++) {
      const s = g.satirlar[i]!;
      this.sureBak();
      try { this.proje = islemUygula(this.proje, s.islem, 'ileri'); } catch (h) { if (!(h instanceof IslemHatasi)) throw h; return { satir: i + 2, kalanSatir: g.satirlar.length - i + (g.bozuk?.kalanSatir ?? 0) }; }
      this.gecmis.isle(s); this.n = s.n; this.rapor.islem++; this.surum++;
    }
    return g.bozuk;
  }
  private gecmisiKur(kok: string, g: Gunluk): void {
    const zincir: Gunluk[] = [];
    let bayt = 0, beklenen = g.baslik?.n ?? 0;
    for (let o = g.baslik?.onceki ?? null, k = kok; o !== null && no(o) < no(k) && this.gecmis.geri.length + this.gecmis.ileri.length < EN_COK_GECMIS && zincir.length < 60 && bayt < 64 * 1024 * 1024;) {
      const e = gunlukOku(this.yol('islem', `${o}.gunluk`), o);
      e.satirlar = e.satirlar.filter(s => s.n <= beklenen);
      if (!e.baslik || e.baslik.n + e.satirlar.length !== beklenen) break;
      zincir.push(e); bayt += e.boy; beklenen = e.baslik.n; k = o; o = e.baslik.onceki;
      this.gecmis = new Gecmis();
      for (const z of zincir.toReversed()) for (const s of z.satirlar) this.gecmis.isle(s);
    }
  }
  private resonaDosyasi(): string | null { try { return fs.readdirSync(this.klasor).find(projeDosyasiMi) ?? null; } catch { return null; } }
  private disaridanDegismisMi(kokler: string[]): boolean {
    const a = this.resonaDosyasi();
    if (!a) return false;
    try { const y = this.yol(a); if (fs.statSync(y).size > EN_COK_DOSYA) return true; const o = ozet(fs.readFileSync(y)).slice(0, 32); return !kokler.some(k => k.endsWith(o)); } catch { return false; }
  }

  private nesilYaz(): void {
    const kokler = [...kokListesi(this.klasor, 'nesil', '.json'), ...kokListesi(this.klasor, 'islem', '.gunluk')], enUst = Math.max(0, ...kokler.map(no));
    if (this.kok && this.fd >= 0 && enUst > no(this.kok)) for (const k of kokler) if (no(k) === enUst && fs.existsSync(this.yol('nesil', `${k}.json`))) {
      this.noktaYaz('Başka yerde kaydedilmiş hâli', k); this.rapor.uyarilar.push('Proje bu arada başka yerde değişmiş. İki sürüm de saklandı.'); break;
    }
    const d: ResonaDosyasi = { bicim: 'resona-proje', surum: [SURUM[0], this.ara], gerekenler: [], nesil: enUst + 1, oncekiOzet: this.kok && KOK.exec(this.kok)![2]!, yazan: 'Resona', yazildi: new Date().toISOString(), proje: this.proje };
    const { bayt } = projeYaz(d, this.artiklar), kok = `${String(enUst + 1).padStart(6, '0')}-${ozet(bayt).slice(0, 32)}`;
    const gunluk = this.yol('islem', `${kok}.gunluk`), nesil = this.yol('nesil', `${kok}.json`), baslik = Buffer.from(crcSatiri({ tur: 'bas', bicim: 1, nesil: kok, onceki: this.kok, n: this.n }));
    let fd = -1;
    try {
      fd = fs.openSync(gunluk, 'wx+');
      yazBosalt(fd, baslik, 0);
      const f = fs.openSync(nesil, 'wx+');
      try { yazBosalt(f, bayt, 0); } finally { fs.closeSync(f); }
      if (ozet(fs.readFileSync(nesil)) !== ozet(bayt)) throw new Error('yazılan dosya geri okununca tutmadı');
    } catch (h) {
      if (fd >= 0) fs.closeSync(fd);
      for (const y of [nesil, gunluk]) try { fs.rmSync(y, { force: true }); } catch { }
      throw h;
    }
    if (this.fd >= 0) fs.closeSync(this.fd);
    this.fd = fd; this.konum = baslik.length; this.kok = kok; this.nesilN = this.n; this.bekleyen = []; this.diskte = true; this.yazmaHatasi = null;
    this.kopyaTazele(bayt); this.buda();
  }
  private kopyaTazele(bayt: Uint8Array): void {
    const y = this.yol(this.resonaDosyasi() ?? `${dosyaAdi(this.proje.ad)}.resona`);
    try { yerineYaz(y, bayt); } catch { }
  }
  private buda(): void {
    const { noktalar, bozuk } = noktaOku(this.klasor);
    if (bozuk) return;
    const simdi = Date.now(), adli = new Set([...noktalar, ...seyrelt(otoOku(this.klasor), simdi)].map(x => x.dosya)), gunler = new Set<string>();
    for (const k of kokListesi(this.klasor, 'nesil', '.json').slice(SAKLA)) {
      const y = this.yol('nesil', `${k}.json`);
      try {
        const t = fs.statSync(y).mtimeMs, gun = new Date(t).toDateString();
        if (adli.has(k)) continue;
        if (simdi - t < SAKLA_GUN * 86_400_000 && !gunler.has(gun)) { gunler.add(gun); continue; }
        fs.rmSync(y);
      } catch { }
    }
  }
  private satirYaz(x: object): void {
    this.bekleyen.push(Buffer.from(crcSatiri(x)));
    this.surum++;
    if (this.bosalt() && (this.n - this.nesilN >= NESIL_ISLEM || this.konum > NESIL_BAYT)) try { this.nesilYaz(); } catch { }
    if (this.n !== this.noktaN && Math.abs(Date.now() - this.noktaMs) >= OTO_ARA) this.otoNokta('Çalışırken');
  }
  bosalt(): boolean {
    if (!this.bekleyen.length) return this.diskte;
    try {
      const b = Buffer.concat(this.bekleyen);
      yazBosalt(this.fd, b, this.konum);
      this.konum += b.length; this.bekleyen = []; this.diskte = true; this.yazmaHatasi = null;
    } catch (h) { this.diskte = false; this.yazmaHatasi = ileti(h); }
    return this.diskte;
  }
  private yazilabilir(): void {
    if (this.kapandi) throw new DepoHatasi('kapali', 'Proje kapalı.');
    if (this.salt !== null) throw new DepoHatasi('salt', this.salt);
  }

  get geriAd(): string | null { const a = this.gecmis.geri.at(-1); return a && !bagKuran(a.islem) ? a.islem.ad : null; }
  get yineleAd(): string | null { return this.gecmis.ileri.at(-1)?.islem.ad ?? null; }

  uygula(islem: Islem): Proje {
    this.yazilabilir();
    let i: Islem, p: Proje;
    try { const t = islemOku(islem); i = islemKur(this.proje, t.ad, t.ileri, t.kalici); p = islemUygula(this.proje, i, 'ileri'); } catch (h) {
      if (h instanceof SemaHatasi || h instanceof IslemHatasi) throw new DepoHatasi('gecersiz', h.message);
      throw h;
    }
    if (!i.ileri.length && !i.kalici) return this.proje;
    this.proje = p; this.n++;
    this.gecmis.isle({ n: this.n, tur: 'islem', hedef: this.n, islem: i });
    this.satirYaz({ n: this.n, ad: i.ad, zaman: new Date().toISOString(), geri: i.geri, ileri: i.ileri, kalici: i.kalici });
    return this.proje;
  }
  geriAl(): boolean { return this.adim('geriAl'); }
  yinele(): boolean { return this.adim('yinele'); }
  private adim(tur: 'geriAl' | 'yinele'): boolean {
    this.yazilabilir();
    const a = (tur === 'geriAl' ? this.gecmis.geri : this.gecmis.ileri).at(-1);
    if (!a || (tur === 'geriAl' && bagKuran(a.islem))) return false;
    let p: Proje;
    try { p = islemUygula(this.proje, a.islem, tur === 'geriAl' ? 'geri' : 'ileri'); } catch (h) {
      if (h instanceof IslemHatasi) throw new DepoHatasi('gecersiz', 'Geri alma burada durdu: geçmiş projeyle uyuşmuyor. Proje değişmedi.');
      throw h;
    }
    this.proje = p; this.n++;
    this.gecmis.isle({ n: this.n, tur, hedef: a.n, islem: a.islem });
    this.satirYaz({ n: this.n, [tur]: a.n, ad: a.islem.ad, zaman: new Date().toISOString(), ileri: tur === 'geriAl' ? a.islem.geri : a.islem.ileri, kalici: tur === 'geriAl' ? undefined : a.islem.kalici });
    return true;
  }

  private noktaYaz(ad: string, dosya: string): void {
    const y = this.yol('nesil', 'noktalar.jsonl');
    if (bagliDosya(y)) yerineYaz(y, fs.readFileSync(y));
    const fd = fs.openSync(y, 'a+');
    try {
      const boy = fs.fstatSync(fd).size, son = new Uint8Array(1);
      if (boy) fs.readSync(fd, son, 0, 1, boy - 1);
      const b = Buffer.from((boy && son[0] !== 10 ? '\n' : '') + crcSatiri({ ad, zaman: new Date().toISOString(), dosya }));
      for (let n = 0; n < b.length;) n += fs.writeSync(fd, b, n);
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
  }
  noktalar(): Nokta[] {
    const elle = noktaOku(this.klasor).noktalar, nesiller = new Set(kokListesi(this.klasor, 'nesil', '.json')), adli = new Set(elle.map(x => x.dosya));
    return [...elle, ...otoOku(this.klasor).filter(x => nesiller.has(x.dosya) && !adli.has(x.dosya)).map(x => ({ ad: x.neden, zaman: x.zaman, dosya: x.dosya, oto: true as const }))].sort((a, b) => (Date.parse(a.zaman) || 0) - (Date.parse(b.zaman) || 0));
  }
  private otoYaz(neden: string, zaman: string): void {
    const l = otoOku(this.klasor).filter(x => x.dosya !== this.kok), kalan = seyrelt([...l, { neden, zaman, dosya: this.kok! }], Date.now());
    yerineYaz(this.yol('nesil', 'otomatik.jsonl'), Buffer.concat(kalan.map(x => Buffer.from(crcSatiri(x)))));
  }
  private acilisNoktasi(): void {
    try { if (this.n === this.nesilN && !this.noktalar().some(x => x.dosya === this.kok)) this.otoYaz('Son açılıştan kalan', fs.statSync(this.yol('nesil', `${this.kok}.json`)).mtime.toISOString()); } catch { }
  }
  otoNokta(neden: string): boolean {
    if (this.kapandi || this.salt !== null || !this.diskte || this.n === this.noktaN) return false;
    this.noktaMs = Date.now();
    try { if (this.n !== this.nesilN) this.nesilYaz(); this.otoYaz(neden, new Date().toISOString()); } catch { return false; }
    this.noktaN = this.n;
    return true;
  }
  nokta(ad: string): boolean {
    this.yazilabilir();
    if (this.n === this.nesilN && noktaOku(this.klasor).noktalar.some(x => x.dosya === this.kok)) return false;
    try { if (this.n !== this.nesilN) this.nesilYaz(); this.noktaYaz(ad.trim().slice(0, 200) || 'Nokta', this.kok!); this.noktaMs = Date.now(); this.noktaN = this.n; } catch (h) { throw new DepoHatasi('yazilamadi', `Dönüş noktası yazılamadı: ${ileti(h)}`); }
    return true;
  }
  noktayaDon(dosya: string): boolean {
    this.yazilabilir();
    const n = this.noktalar().find(x => x.dosya === dosya);
    let o: OkunanProje | null = null;
    try { o = n ? nesilOku(this.klasor, dosya) : null; } catch { }
    if (!o) throw new DepoHatasi('bozuk', 'Bu dönüş noktası okunamadı.');
    this.otoNokta('Eski hâline dönmeden önce');
    return this.farkUygula(o.dosya.proje, n!.oto ? `${noktaSaati(n!.zaman)} hâline dön` : `“${n!.ad.slice(0, 100)}” noktasına dön`);
  }
  get taranabilir(): boolean { const r = this.rapor; return !this.kapandi && this.salt === null && this.diskte && !r.bozukNesiller.length && r.bozukGunluk === null && !r.disaridanDegismis && this.klasorBagi() === null; }
  canliBasvurular(b: Basvurular): void {
    b.proje(this.proje, this.artiklar); if (this.acilis !== this.proje) b.proje(this.acilis);
    for (const l of [this.gecmis.geri, this.gecmis.ileri]) for (const a of l) b.islem(a.islem);
  }
  coptenAl(m: Medya): boolean {
    if (this.salt !== null || this.kapandi || this.klasorBagi() !== null || m.konum.tur !== 'proje' || m.konum.yol !== islenmisYolu(m.id)) return false;
    try {
      for (const k of fs.readdirSync(this.yol('cop'))) {
        const y = this.yol('cop', k, `${m.id}.wav`), s = COP.test(k) ? fs.lstatSync(y, { throwIfNoEntry: false }) : undefined;
        if (!s?.isFile() || s.size !== m.boy || fs.existsSync(this.yol(m.konum.yol))) continue;
        fs.renameSync(y, this.yol(m.konum.yol)); this.dizinler.clear(); return true;
      }
    } catch { }
    return false;
  }
  acilisaDon(): boolean { this.yazilabilir(); return this.farkUygula(this.acilis, 'Açılıştaki hâline dön'); }
  private farkUygula(hedef: Proje, ad: string): boolean { const i = farkIslemi(this.proje, hedef, ad); if (i) this.uygula(i); return i !== null; }

  private dizinler = new Map<string, { zaman: number; dosyalar: Set<string> }>();
  private boylar = new Map<string, number>();
  private dizindeVar(m: Medya, yol: string): boolean {
    const k = yol.lastIndexOf('/'), gore = yol.slice(0, k), simdi = performance.now(), y = path.join(this.klasor, gore);
    let d = this.dizinler.get(gore);
    if (!d || simdi - d.zaman > DIZIN_MS) {
      try {
        for (let i = gore.indexOf('/'); ; i = gore.indexOf('/', i + 1)) { const s = fs.lstatSync(i < 0 ? y : path.join(this.klasor, gore.slice(0, i))); if (s.isSymbolicLink() || !s.isDirectory()) return false; if (i < 0) break; }
        d = { zaman: simdi, dosyalar: new Set(fs.readdirSync(y, { withFileTypes: true }).filter(e => e.isFile()).map(e => e.name)) };
      } catch { return false; }
      this.dizinler.set(gore, d);
    }
    return d.dosyalar.has(yol.slice(k + 1)) && (m.tur !== 'islenmis' || simdi - (this.boylar.get(yol) ?? -Infinity) < BOY_MS);
  }
  yolCoz = (m: Medya): string | null => {
    if (m.konum.tur !== 'proje' || !medyaYoluGecerli(m.konum.yol)) return null;
    if (this.dizindeVar(m, m.konum.yol)) return path.join(this.klasor, m.konum.yol);
    let y = this.klasor;
    const p = m.konum.yol.split('/');
    for (let i = 0; i < p.length; i++) {
      y = path.join(y, p[i]!);
      try { const s = fs.lstatSync(y); if (s.isSymbolicLink() || (i < p.length - 1 ? !s.isDirectory() : !s.isFile() || (m.tur === 'islenmis' && s.size !== m.boy))) { this.boylar.delete(m.konum.yol); return null; } } catch { this.boylar.delete(m.konum.yol); return null; }
    }
    if (m.tur === 'islenmis') this.boylar.set(m.konum.yol, performance.now());
    return y;
  };

  kapat(): void {
    if (this.kapandi) return;
    if (this.salt === null) {
      this.bosalt();
      if (this.n !== this.nesilN) try { this.nesilYaz(); } catch (h) { this.yazmaHatasi ??= ileti(h); }
      if (!this.diskte) throw new DepoHatasi('yazilamadi', `Son değişiklikler diske yazılamadı (${this.yazmaHatasi ?? 'bilinmiyor'}). Proje açık kaldı.`);
      if (this.n === this.nesilN) this.otoNokta('Projeyi kapatırken');
    }
    this.birak();
  }
}

function yazBosalt(fd: number, b: Uint8Array, konum: number): void {
  for (let n = 0; n < b.length;) n += fs.writeSync(fd, b, n, b.length - n, konum + n);
  fs.fsyncSync(fd);
}

function bagliDosya(y: string): boolean { try { const s = fs.lstatSync(y); return s.isSymbolicLink() || s.nlink > 1; } catch { return false; } }
function yerineYaz(y: string, b: Uint8Array): void {
  const g = `${y}.${randomBytes(6).toString('hex')}.yeni`;
  try { fs.writeFileSync(g, b, { flag: 'wx', flush: true }); fs.renameSync(g, y); } catch (h) { try { fs.rmSync(g, { force: true }); } catch { } throw h; }
}
