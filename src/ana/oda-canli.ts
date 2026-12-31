import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ODA_KAPANIS, ODA_SINIR, ODA_SURE, type DosyaKimligi, type OdaBaglantisi, type OdaDurumu, type OdaGorunumu, type OdaHatasi, type OdaNedeni, type OdaSorunu, type SunucuDosyasi, type SunucuUyesi, type UyeDurumu } from '../ortak/oda.ts';
import type { GidisManifesti, Hamli } from '../ortak/paket.ts';
import type { Kimlik, Proje, Video } from '../ortak/proje.ts';
import { adlariDagit, anahtarlariTuret, degisenReplikler, donusDenetle, durumKutula, gidisIzi, gidisUyarla, iletiOku, odaDurumu, sonGidisIslemi, sonrakiZaman, ustveriAc, ustveriKutula, uyeCoz, uyeDurumu, yeniBitenler, yeniOdaKimligi, YANIT, type BitenTekrar, type CozukUye, type Gidenler, type OdaAnahtarlari, type OdaYaniti } from '../cekirdek/oda.ts';
import { uygula } from '../cekirdek/islemler.ts';
import { gidisManifesti, paketBagi } from '../cekirdek/paket.ts';
import { SemaHatasi } from '../cekirdek/sema.ts';
import { KullaniciHatasi } from './ipc.ts';
import { bayrakla, mp4Ac } from './medya.ts';
import { Durduruldu, OdaAgi, sunucuIzni, type Bag, type OdaTasiyici } from './oda-ag.ts';
import { dosyaOzetle, dosyaSil, indir, yukle, type AktarimAyari } from './oda-aktarim.ts';
import { Defter, gelenYolu, gidenYolu, odaKaydiYaz, odaKlasoru, sonGidisOku, sonGidisYaz, videoKlasoru, type Gelen, type Giden, type OdaKaydi, type OdaSirlari, type SonGidis } from './oda-dosya.ts';
import type { Oturum } from './oturum.ts';
import { donusYazisi, paketAc, paketiIsle, paketYaz, type AcikPaket } from './paket.ts';
import { yetis } from './yetis.ts';

export type OdaSureleri = { [K in keyof typeof ODA_SURE]: number };
export interface OdaOrtami {
  kok: string; tasiyici: OdaTasiyici; sure: OdaSureleri;
  yay(d: OdaDurumu | null): void;
  engel(o: Oturum, kendi: number): boolean; caliyor(): boolean; kayitta(): boolean;
}
export const EN_COK_VIDEO = ODA_SINIR.videoBayt;
const YOKLA_MS = 200, YASAK_MS = 1500, BIRAK_MS = 3000, HATA_MS = 60_000, ILK_NOKTA = 'Odadan gelenlerden önce';
const titre = (ms: number): number => ms * (0.8 + Math.random() * 0.4);
const yerHatasi = (e: unknown): boolean => (e as NodeJS.ErrnoException)?.code === 'ENOSPC' || (e instanceof KullaniciHatasi && e.kod === 'yerYok');
const kodu = (e: unknown): string => e instanceof KullaniciHatasi ? e.kod : (e as NodeJS.ErrnoException)?.code ?? (e as Error)?.name ?? 'bilinmiyor';
export async function odaPaketiAc(yol: string): Promise<AcikPaket> { const pk = await paketAc(yol), { manifest: m } = pk; return { ...pk, manifest: { ...m, ham: m.ham ?? m.yazildi } }; }
const uuidYap = (d: DosyaKimligi): Kimlik => `${d.slice(0, 8)}-${d.slice(8, 12)}-${d.slice(12, 16)}-${d.slice(16, 20)}-${d.slice(20)}`;
const kaldir = (y: string): Promise<void> => fs.promises.rm(y, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }).catch(() => {});

class Isci {
  private readonly f: () => Promise<number | null>; private readonly ad: string; private z: NodeJS.Timeout | null = null; private yeniden = false; private durdu = false; kosan: Promise<void> | null = null;
  constructor(ad: string, f: () => Promise<number | null>) { this.ad = ad; this.f = f; }
  uyan(): void {
    if (this.durdu) return;
    if (this.z) { clearTimeout(this.z); this.z = null; }
    if (this.kosan) { this.yeniden = true; return; }
    this.kosan = this.kos().finally(() => { this.kosan = null; if (this.yeniden) { this.yeniden = false; this.uyan(); } });
  }
  private async kos(): Promise<void> {
    for (;;) {
      this.yeniden = false;
      let s: number | null;
      try { s = await this.f(); } catch (e) { if (this.durdu || e instanceof Durduruldu) return; console.error(`Oda işi yarım kaldı (${this.ad}):`, kodu(e)); s = HATA_MS; }
      if (this.durdu) return;
      if (s === 0) { await new Promise(c => setImmediate(c)); continue; }
      if (s !== null && !this.yeniden) this.z = setTimeout(() => { this.z = null; this.uyan(); }, s);
      return;
    }
  }
  dur(): void { this.durdu = true; if (this.z) clearTimeout(this.z); }
}

export class Canli {
  k: OdaKaydi; readonly klasor: string; readonly defter: Defter; o: Oturum | null = null;
  baglanti: OdaBaglantisi = 'baglaniyor'; neden: OdaNedeni | null = null; davetBitis: number | null = null; saatFarki = 0; sessiz = false;
  private readonly t: OdaOrtami; readonly a: OdaAnahtarlari | null; readonly ag: OdaAgi | null; private readonly izniBirak: () => void;
  private uyeler: CozukUye[]; private sonra = 0; private bag: Bag | null = null; private readonly iptal = new AbortController(); private uyandir: (() => void) | null = null; private dongu: Promise<void> | null = null;
  private dosyaSirasi: Promise<unknown> = Promise.resolve(); private aktarimIptal = new AbortController(); private kesilenler = new Map<DosyaKimligi, AbortController>();
  private gidenOran: number | null = null; private gelenOran: number | null = null; private videoOran = 0; private bekler = false; private yer = false; private kota = false; private geri = { yukle: 0, indir: 0, bildir: 0 };
  private isleme: { iptal: AbortController; bitti: Promise<unknown> } | null = null; private yasak = 0; private uyguluyor = false; private noktaKondu = false; private elle = false;
  private sonProje: Proje | null = null; private bitenler = new Map<Kimlik, { imza: string; an: number }>(); private acele = false; private readonly yapilamayan = new Set<Kimlik>();
  private gidisAni = 0; private gidisZorla = false; private degisiklik = 0; private videoHazirlaniyor: Promise<void> | null = null;
  private son: SonGidis | null = null; private sonYazma: Promise<void> = Promise.resolve(); private uyarlanacak = false; private uyarlanan: { p: Proje; karakterler: Kimlik[]; q: Proje } | null = null;
  private sonDurum = ''; private durumAni = -Infinity; private sonKayitta = false; private yayAni = -Infinity; private yayZ: NodeJS.Timeout | null = null; private defterZ: NodeJS.Timeout | null = null; private kapandi = false;
  private readonly yukleyici = new Isci('gönderme', () => this.gonder()); private readonly indirici = new Isci('alma', () => this.al()); private readonly bildirici = new Isci('bildirme', () => this.bildir()); private readonly isleyici = new Isci('ekleme', () => this.isle());
  private readonly paketci = new Isci('paketleme', () => this.paketle()); private readonly gidisci = new Isci('oyuncu paketi', () => this.gidisYap()); private readonly durumcu = new Isci('durum', () => this.durumGonder());

  private constructor(t: OdaOrtami, k: OdaKaydi, sir: OdaSirlari | null, defter: Defter) {
    this.t = t; this.k = k; this.klasor = odaKlasoru(t.kok, k.oda); this.defter = defter;
    this.a = sir && anahtarlariTuret(sir.odaSirri);
    this.ag = sir && new OdaAgi(t.tasiyici, k.sunucu, k.oda, `Resona ${k.uye}.${sir.anahtar.toString('hex')}`);
    this.izniBirak = sir ? sunucuIzni(k.sunucu) : () => {};
    this.uyeler = defter.ek.uyeler.filter(u => !u.gitti).map(({ gitti: _g, ...u }) => ({ ...u, bagli: false, durum: null }));
    if (k.bitti) { this.baglanti = 'bitti'; this.neden = k.bitti; } else if (!sir) { this.baglanti = 'bitti'; this.neden = 'anahtarYok'; }
  }
  static async ac(t: OdaOrtami, k: OdaKaydi, sir: OdaSirlari | null): Promise<Canli> {
    const c = new Canli(t, k, sir, await Defter.ac(odaKlasoru(t.kok, k.oda)));
    if (!c.yonetmen) c.son = await sonGidisOku(c.klasor);
    await c.artiklariSil();
    return c;
  }
  get yonetmen(): boolean { return this.k.rol === 'yonetmen'; }
  get bagli(): boolean { return this.baglanti === 'bagli'; }
  async kaydet(d: Partial<OdaKaydi>): Promise<void> { this.k = { ...this.k, ...d }; await odaKaydiYaz(this.klasor, this.k); }

  basla(o: Oturum | null): void {
    this.o = o;
    if (o) {
      this.sonProje = o.proje; this.gidisAni = performance.now();
      void this.videoArtiklari(o);
      for (const i of [this.isleyici, this.paketci, this.gidisci, this.bildirici]) i.uyan();
    }
    if (this.baglanti !== 'bitti') { this.dongu ??= this.baglanDongusu(); this.defterZ ??= setInterval(() => { if (this.bagli) void this.gorunumAl().catch(() => {}); }, this.t.sure.defter); }
    this.degisti_();
  }
  async birak(): Promise<void> {
    if (this.kapandi) return;
    this.kapandi = true;
    if (this.defterZ) clearInterval(this.defterZ);
    if (this.yayZ) clearTimeout(this.yayZ);
    const l = [this.yukleyici, this.indirici, this.bildirici, this.isleyici, this.paketci, this.gidisci, this.durumcu];
    for (const i of l) i.dur();
    this.iptal.abort(); this.isleme?.iptal.abort(); this.uyandir?.(); this.bag?.kapat();
    await yetis(Promise.allSettled([this.dongu, this.videoHazirlaniyor, this.dosyaSirasi, ...l.map(i => i.kosan)]), BIRAK_MS);
    try { await this.defter.yaz({ ek: { gitmeyen: this.paketlenmeyen().length, uyeler: this.uyeKaydi() } }); } catch (e) { console.error('Oda defteri yazılamadı:', kodu(e)); }
    await this.defter.kapat(); this.izniBirak();
  }

  private uyku(ms: number): Promise<void> { return new Promise<void>(c => { const z = setTimeout(c, ms); this.uyandir = () => { clearTimeout(z); c(); }; }).then(() => { this.uyandir = null; }); }
  private async baglanDongusu(): Promise<void> {
    const { geriEnAz, geriEnCok, yokla } = this.t.sure;
    let bekleme: number = geriEnAz;
    while (!this.kapandi && this.baglanti !== 'bitti') {
      const t0 = performance.now(), s = await this.baglan().catch((e: unknown) => { if (!(e instanceof Durduruldu)) console.error('Oda bağlantısı kurulamadı:', kodu(e)); return null; });
      if (this.kapandi || (this.baglanti as OdaBaglantisi) === 'bitti') break;
      this.baglantiKoy('koptu');
      if (performance.now() - t0 > yokla) bekleme = geriEnAz;
      await this.uyku(s ?? titre(bekleme));
      bekleme = Math.min(bekleme * 2, geriEnCok);
    }
    this.dongu = null;
  }
  private async baglan(): Promise<number | null> {
    const y = await this.gorunumAl();
    if (!y.tamam) return y.hata?.kod === 'yetki' ? this.t.sure.geriEnCok : y.hata?.bekleSn ? y.hata.bekleSn * 1000 : null;
    if (this.kapandi) return null;
    const { kod, sustu } = await new Promise<{ kod: number; sustu: boolean }>(c => {
      const b: Bag = this.ag!.bag(this.t.sure, {
        acildi: () => { this.sonDurum = ''; void this.gorunumAl().then(g => { if (this.bag !== b || this.kapandi) return; if (!g.tamam) { b.kapat(); return; } this.baglantiKoy('bagli'); this.geri = { yukle: 0, indir: 0, bildir: 0 }; this.hepsiniUyandir(); }, () => b.kapat()); },
        ileti: m => this.ileti(m), kapandi: (kod_, sustu_) => c({ kod: kod_, sustu: sustu_ }),
      });
      this.bag = b;
    });
    this.bag = null;
    if (sustu) this.aktarimiKes();
    const n = kod === ODA_KAPANIS.baskaYerde ? 'baskaYerde' : kod === ODA_KAPANIS.atildin ? 'atildin' : kod === ODA_KAPANIS.silindi ? 'kapandi' : kod === ODA_KAPANIS.surum ? 'eskiSurum' : null;
    if (n) await this.bitir(n);
    return kod === ODA_KAPANIS.kural ? this.t.sure.geriEnCok : null;
  }
  private aktarimiKes(): void { this.aktarimIptal.abort(); this.aktarimIptal = new AbortController(); }
  private baglantiKoy(b: OdaBaglantisi, n: OdaNedeni | null = null): void { this.baglanti = b; this.neden = n; if (b !== 'bagli') this.uyeler = this.uyeler.map(u => ({ ...u, bagli: false })); this.yayla(); }
  async bitir(n: OdaNedeni): Promise<void> {
    if (this.kapandi || this.baglanti === 'bitti') return;
    this.baglantiKoy('bitti', n);
    this.bag?.kapat(); this.aktarimiKes(); this.uyandir?.();
    if (n === 'kapandi' || n === 'atildin') await this.kaydet({ bitti: n }).catch(e => console.error('Oda kaydı yazılamadı:', kodu(e)));
  }
  simdi(): void {
    if (this.baglanti === 'bitti' && this.neden === 'baskaYerde') { this.baglantiKoy('baglaniyor'); this.dongu ??= this.baglanDongusu(); }
    else if (this.baglanti === 'koptu') { this.baglantiKoy('baglaniyor'); this.uyandir?.(); }
    this.geri = { yukle: 0, indir: 0, bildir: 0 };
    this.yapilamayan.clear();
    if (this.yonetmen) { this.gidisZorla = true; this.gidisci.uyan(); } else this.gonderilemeyenleriYenile();
    this.hepsiniUyandir();
  }
  uyandi(): void { if (this.kapandi || this.baglanti === 'bitti') return; this.aktarimiKes(); if (this.bag) { const b = this.bag; void this.gorunumAl().then(y => { if (!y.tamam && this.bag === b) b.kapat(); }, () => {}); } this.uyandir?.(); }
  private gonderilemeyenleriYenile(): void {
    const l = [...this.defter.giden.values()].filter(g => g.hal === 'gonderilemedi');
    this.acele = true;
    void (async () => { if (l.length) { await this.defter.yaz({ sil: l.map(g => g.dosya) }); for (const g of l) await dosyaSil(gidenYolu(this.klasor, g.dosya)); } })().catch(e => console.error('Oda defteri yazılamadı:', kodu(e))).finally(() => { this.acele = true; this.paketci.uyan(); });
  }
  private hepsiniUyandir(): void { for (const i of [this.yukleyici, this.indirici, this.bildirici, this.isleyici, this.paketci, this.gidisci, this.durumcu]) i.uyan(); }

  async sunucudan<Tip>(y: Promise<OdaYaniti<Tip>>): Promise<OdaYaniti<Tip>> { const s = await y; if (!s.tamam && s.hata) await this.odaHatasi(s.hata); return s; }
  private async odaHatasi(h: OdaHatasi): Promise<void> { if (h.kod === 'atildin') await this.bitir('atildin'); else if (h.kod === 'surum') await this.bitir('eskiSurum'); }
  async gorunumAl(dur: AbortSignal = this.iptal.signal): Promise<OdaYaniti<OdaGorunumu>> {
    const y = await this.sunucudan(this.ag!.iste('GET', `?sonra=${this.sonra}`, YANIT.gorunum, null, AbortSignal.any([this.iptal.signal, dur])));
    if (!y.tamam) { if (y.hata?.kod === 'yok') await this.bitir('kapandi'); return y; }
    const g = y.deger;
    this.saatFarki = g.saat - Date.now(); this.davetBitis = g.davetBitis;
    await this.uyeleriKoy(g.uyeler);
    await this.dosyalariKoy(g.dosyalar);
    this.sonra = Math.max(this.sonra, g.degisim);
    return y;
  }
  private uyeKaydi(): Defter['ek']['uyeler'] {
    const var_ = new Set(this.uyeler.map(u => u.uye));
    return [...this.uyeler.map(({ uye, rol, sira, ad, sonGorulme }) => ({ uye, rol, sira, ad, sonGorulme, gitti: false })), ...this.defter.ek.uyeler.filter(u => !var_.has(u.uye)).map(u => ({ ...u, gitti: true })).slice(-200)];
  }
  private async uyeleriKoy(l: readonly SunucuUyesi[]): Promise<void> {
    const once = new Set(this.uyeler.map(u => u.uye));
    this.uyeler = l.map(u => uyeCoz(this.a!, u));
    const y = this.uyeler.find(u => u.rol === 'yonetmen');
    if (this.defter.ek.yonetmen === null && y) await this.defter.yaz({ ek: { yonetmen: y.uye } });
    if (once.size !== this.uyeler.length || this.uyeler.some(u => !once.has(u.uye))) await this.defter.yaz({ ek: { uyeler: this.uyeKaydi() } });
    this.yayla();
  }
  uyeCikti(uye: string): Promise<void> { this.uyeler = this.uyeler.filter(u => u.uye !== uye); this.yayla(); return this.defter.yaz({ ek: { uyeler: this.uyeKaydi() } }); }
  private ileti(metin: string): void {
    let m: ReturnType<typeof iletiOku>;
    try { m = iletiOku(metin); } catch (e) { if (e instanceof SemaHatasi) return; throw e; }
    const yaz = (p: Promise<unknown>): void => { p.catch(e => { if (!this.kapandi && !(e instanceof Durduruldu)) console.error('Oda haberi işlenemedi:', kodu(e)); }); };
    if (m?.t === 'dosya') yaz(this.dosyalariKoy([m.dosya]));
    else if (m?.t === 'uyeGitti') yaz(this.uyeCikti(m.uye));
    else if (m?.t === 'uye') {
      const u = uyeCoz(this.a!, m.uye), yeni = !this.uyeler.some(x => x.uye === u.uye);
      this.uyeler = yeni ? [...this.uyeler, u] : this.uyeler.map(x => x.uye === u.uye ? u : x);
      if (yeni) yaz(this.defter.yaz({ ek: { uyeler: this.uyeKaydi() } }));
      this.yayla();
    }
  }

  private dosyalariKoy(l: readonly SunucuDosyasi[]): Promise<void> { const is = this.dosyaSirasi.then(() => this.dosyalariKoy_(l)); this.dosyaSirasi = is.catch(() => {}); return is; }
  private async dosyalariKoy_(l: readonly SunucuDosyasi[]): Promise<void> {
    const { giden, gelen, ek } = this.defter, yeniGelen = new Map<DosyaKimligi, Gelen>(), yeniGiden: Giden[] = [], sil = new Set<DosyaKimligi>(), bozulan: Giden[] = [], sonrasi: string[] = [];
    const satir = (d: SunucuDosyasi, hal: Gelen['hal'], replik: Kimlik | null = null): Gelen => ({ dosya: d.dosya, gonderen: d.gonderen, tur: d.tur, boy: d.boy, ustveri: d.ustveri, sira: d.sira, hal, replik });
    for (const d of l) {
      if (this.yonetmen) {
        if (d.tur !== 'donus') continue;
        const e = gelen.get(d.dosya);
        if (!e) { if (d.hal === 'duruyor') { const u = ustveriAc(this.a!, { ...d, tur: 'donus' }); yeniGelen.set(d.dosya, satir(d, u ? 'duyuldu' : 'bozuk', u?.replik ?? null)); } }
        else if (d.hal !== 'duruyor' && (e.hal === 'islendi' || e.hal === 'bozuk')) { yeniGelen.set(d.dosya, { ...e, hal: 'bildirildi' }); sonrasi.push(gelenYolu(this.klasor, d.dosya)); }
      } else if (d.tur === 'donus') {
        const e = d.gonderen === this.k.uye ? giden.get(d.dosya) : undefined;
        if (!e || e.hal === 'alindi' || e.hal === 'gonderilemedi') continue;
        if (d.hal === 'alindi') { yeniGiden.push({ ...e, hal: 'alindi', parcalar: [], ustveri: '' }); sonrasi.push(gidenYolu(this.klasor, d.dosya)); } else if (d.hal === 'bozuk') bozulan.push(e);
        else if (e.hal !== 'yuklendi') yeniGiden.push({ ...e, hal: 'yuklendi' });
      } else if (d.gonderen === ek.yonetmen) {
        const ayni = [...gelen.values(), ...yeniGelen.values()].filter(g => g.tur === d.tur && !sil.has(g.dosya)), e = ayni.find(g => g.dosya === d.dosya), baslamamis = (g: Gelen): boolean => g.hal === 'duyuldu' || g.hal === 'iniyor';
        if (d.hal !== 'duruyor') { if (e && baslamamis(e)) sil.add(d.dosya); continue; }
        if (e || ayni.some(g => g.sira > d.sira)) continue;
        for (const g of ayni) if (baslamamis(g)) sil.add(g.dosya);
        yeniGelen.set(d.dosya, satir(d, 'duyuldu'));
      }
    }
    const atilan = [...sil].filter(id => gelen.has(id)), eklenen = [...yeniGelen.values()].filter(g => !sil.has(g.dosya));
    if (eklenen.length || yeniGiden.length || atilan.length) await this.defter.yaz({ sil: atilan, gelen: eklenen, giden: yeniGiden });
    for (const id of atilan) { this.kesilenler.get(id)?.abort(); await this.gelenSil(id); }
    for (const y of sonrasi) await dosyaSil(y);
    for (const g of bozulan) await this.yenile(g);
    this.indirici.uyan(); this.bildirici.uyan(); this.durumcu.uyan(); this.yayla();
  }
  private async gelenSil(id: DosyaKimligi): Promise<void> { for (const y of [gelenYolu(this.klasor, id), `${gelenYolu(this.klasor, id)}.yarim`]) await dosyaSil(y); if (this.o) await kaldir(videoKlasoru(this.o.klasor, id)); }

  private async artiklariSil(): Promise<void> {
    for (const [alt, l] of [['giden', this.defter.giden], ['gelen', this.defter.gelen]] as const) {
      const adlar = await fs.promises.readdir(path.join(this.klasor, alt)).catch(() => [] as string[]);
      for (const a of adlar) { const s = l.get(a.slice(0, 32)); if (!s || s.hal === 'alindi' || (alt === 'giden' && a.length !== 32 + '.resonapaket'.length)) await dosyaSil(path.join(this.klasor, alt, a)); }
    }
  }
  private async videoArtiklari(o: Oturum): Promise<void> {
    if (o.depo.salt !== null || this.yonetmen) return;
    const medya = path.join(o.klasor, 'medya');
    for (const a of await fs.promises.readdir(medya).catch(() => [] as string[])) if (/^\.oda-[0-9a-f]{32}$/.test(a)) { const s = this.defter.gelen.get(a.slice(5)); if (!s || (s.hal !== 'duyuldu' && s.hal !== 'iniyor' && s.hal !== 'indi')) await kaldir(path.join(medya, a)); }
  }

  private ayar(dosya: DosyaKimligi, video: boolean, ilerle: (o: number) => void, araMi: () => boolean): AktarimAyari & { bitti(): void } {
    const kes = new AbortController();
    this.kesilenler.set(dosya, kes);
    return { iptal: AbortSignal.any([this.iptal.signal, this.aktarimIptal.signal, kes.signal]), ilerle: o => { ilerle(o); this.yayla(); }, araMi: () => video && araMi(), bitti: () => { this.kesilenler.delete(dosya); } };
  }
  private bekleme(ne: keyof Canli['geri'], sn: number | null = null): number { const { geriEnAz, geriEnCok } = this.t.sure, n = this.geri[ne] = Math.min(geriEnCok, Math.max(geriEnAz, this.geri[ne] * 2)); return sn === null ? titre(n) : Math.max(sn * 1000, geriEnAz); }

  private siradakiGiden(): Giden | null { const l = [...this.defter.giden.values()].filter(g => g.hal === 'hazir' || g.hal === 'yukleniyor'); return l.find(g => g.tur !== 'video') ?? l[0] ?? null; }
  private async gonder(): Promise<number | null> {
    const g = this.siradakiGiden();
    if (!this.bagli || !g) { this.gidenOran = null; return null; }
    const video = g.tur === 'video', kaynak = video ? this.videoYolu(g.medya) : gidenYolu(this.klasor, g.dosya);
    if (!kaynak) { await this.defter.yaz({ sil: [g.dosya] }); this.yayla(); return 0; }
    if (g.hal === 'hazir') await this.defter.yaz({ giden: [{ ...g, hal: 'yukleniyor' }] });
    const s = this.ayar(g.dosya, video, o => { if (video) this.videoOran = o; else this.gidenOran = o; }, () => this.siradakiGiden()?.dosya !== g.dosya);
    let y: Awaited<ReturnType<typeof yukle>>;
    try { y = await yukle(this.ag!, this.a!, this.k.uye, g, kaynak, s); } catch (e) { if (!(e instanceof Durduruldu) || this.kapandi) throw e; return this.bekleme('yukle'); } finally { s.bitti(); if (!video) this.gidenOran = null; }
    if (this.kapandi) return null;
    const simdiki = this.defter.giden.get(g.dosya);
    if (!simdiki || (simdiki.hal !== 'yukleniyor' && simdiki.hal !== 'hazir')) return 0;
    if (y.ne !== 'kota') this.kota = false;
    if (y.ne === 'tamam' || y.ne === 'ara') this.geri.yukle = 0;
    switch (y.ne) {
      case 'ara': return 0;
      case 'tamam':
        if (g.tur === 'donus') await this.defter.yaz({ giden: [{ ...simdiki, hal: 'yuklendi' }] }); else { await this.defter.yaz({ sil: [g.dosya] }); if (!video) await dosyaSil(kaynak); }
        this.yayla(); this.durumcu.uyan();
        return 0;
      case 'bekle': await this.defter.yaz({ giden: [{ ...simdiki, hal: 'hazir' }] }); return this.bekleme('yukle', y.sn);
      case 'bastan': await this.defter.yaz({ giden: [{ ...simdiki, hal: 'hazir' }] }); return this.bekleme('yukle');
      case 'kota': this.kota = true; await this.defter.yaz({ giden: [{ ...simdiki, hal: 'hazir' }] }); this.yayla(); return this.t.sure.defter;
      case 'yeniKimlik': await this.yenile(simdiki, false); return this.bekleme('yukle');
      case 'gonderilemedi': await this.defter.yaz({ giden: [{ ...simdiki, hal: 'gonderilemedi' }] }); this.yayla(); return 0;
      case 'oda': await this.defter.yaz({ giden: [{ ...simdiki, hal: 'hazir' }] }); await this.odaHatasi(y.hata); if (y.hata.kod === 'yok') void this.gorunumAl().catch(() => {}); return y.hata.kod === 'yetki' ? this.t.sure.geriEnCok : this.bekleme('yukle');
    }
  }
  private async yenile(g: Giden, bozuktu = true): Promise<void> {
    if (g.tur === 'gidis') { await this.defter.yaz({ sil: [g.dosya], ek: { iz: null } }); await dosyaSil(gidenYolu(this.klasor, g.dosya)); this.gidisZorla = true; this.gidisci.uyan(); return; }
    if (g.tur === 'video') { await this.defter.yaz({ sil: [g.dosya] }); if (g.medya) this.videoKoy(g.medya); return; }
    if (g.yenilendi && bozuktu) { await this.defter.yaz({ giden: [{ ...g, hal: 'gonderilemedi' }] }); this.yayla(); return; }
    const dosya = yeniOdaKimligi(), hedef = gidenYolu(this.klasor, dosya), eski = gidenYolu(this.klasor, g.dosya);
    let olan = false;
    try { olan = await this.donusPaketi(g.alim!, hedef); } catch (e) { if (e instanceof Durduruldu || yerHatasi(e)) throw e; }
    if (!olan) try { await fs.promises.copyFile(eski, hedef); } catch { await this.defter.yaz({ giden: [{ ...g, hal: 'gonderilemedi' }] }); this.yayla(); return; }
    await this.defter.yaz({ sil: [g.dosya], giden: [await this.donusSatiri(dosya, hedef, { replik: g.replik!, alim: g.alim! }, g.yenilendi || bozuktu)] });
    await dosyaSil(eski);
    this.yukleyici.uyan(); this.yayla();
  }
  private async donusPaketi(alim: Kimlik, hedef: string): Promise<boolean> {
    const y = donusYazisi(this.o!, { kisi: this.k.ad, hepsi: false, yalniz: new Set([alim]) }), yazildi = sonrakiZaman(this.defter.ek.yazildi, Date.now());
    y.manifest.yazildi = yazildi; await this.defter.yaz({ ek: { yazildi } });
    if ((await paketYaz(hedef, y, this.iptal.signal, () => {})).degisen === 0) return true;
    await dosyaSil(hedef);
    return false;
  }
  private async donusSatiri(dosya: DosyaKimligi, yol: string, t: BitenTekrar, yenilendi: boolean): Promise<Giden> {
    const { boy, sha256, parcalar } = await dosyaOzetle(yol, this.iptal.signal);
    return { dosya, tur: 'donus', hal: boy > ODA_SINIR.donusBayt ? 'gonderilemedi' : 'hazir', boy, parcalar, ustveri: ustveriKutula(this.a!, this.k.uye, dosya, { tur: 'donus', replik: t.replik, sha256 }), replik: t.replik, alim: t.alim, medya: null, yenilendi };
  }

  private gidenler(): Gidenler { return new Map([...this.defter.giden.values()].flatMap(g => g.tur === 'donus' && g.alim && g.replik ? [[g.alim, { replik: g.replik, hal: g.hal }]] : [])); }
  private paketlenmeyen(): BitenTekrar[] { return this.o && !this.yonetmen && this.k.kendiliginden ? yeniBitenler(this.o.proje, new Set(this.gidenler().keys())) : []; }
  private async paketle(): Promise<number | null> {
    const { o } = this, sure = this.t.sure.tekrarDurulma;
    if (!o || this.yonetmen || !this.a || this.baglanti === 'bitti') return null;
    if (this.t.kayitta()) return YOKLA_MS;
    const acele = this.acele, t = performance.now(), p = o.proje, l = yeniBitenler(p, new Set(this.gidenler().keys())).filter(x => !this.yapilamayan.has(x.alim)), belge = new Map(p.alimlar.map(x => [x.id, x.belge])), yeni = new Map<Kimlik, { imza: string; an: number }>();
    for (const x of l) { const imza = JSON.stringify(p.klipler.filter(k => k.kaynak.tur === 'belge' && k.kaynak.belge === belge.get(x.alim))), e = this.bitenler.get(x.alim); yeni.set(x.alim, e?.imza === imza ? e : { imza, an: t }); }
    this.bitenler = yeni;
    if (!l.length) { this.acele = false; return null; }
    if (!acele && !this.k.kendiliginden) return null;
    const x = l.find(y => acele || t - yeni.get(y.alim)!.an >= sure);
    if (!x) return Math.max(10, sure - (t - Math.min(...[...yeni.values()].map(y => y.an))));
    const dosya = yeniOdaKimligi(), yol = gidenYolu(this.klasor, dosya);
    try {
      if (await this.donusPaketi(x.alim, yol)) await this.defter.yaz({ giden: [await this.donusSatiri(dosya, yol, x, false)] }); else this.yapilamayan.add(x.alim);
      this.yer = false;
    } catch (e) {
      await dosyaSil(yol);
      if (yerHatasi(e)) { this.yer = true; this.yayla(); return this.t.sure.geriEnCok; }
      if (!(e instanceof KullaniciHatasi) || e.kod === 'vazgecildi') throw e;
      this.yapilamayan.add(x.alim);
    }
    this.yukleyici.uyan(); this.durumcu.uyan(); this.yayla();
    return 0;
  }

  private async gidisYap(): Promise<number | null> {
    const { o } = this, { ek } = this.defter;
    if (!o || !this.yonetmen || !this.a || this.baglanti === 'bitti' || !ek.kuruldu) return null;
    const zorla = this.gidisZorla, kalan = this.gidisAni + this.t.sure.degisiklikSessiz - performance.now();
    if (!zorla && kalan > 0) return kalan;
    this.gidisZorla = false;
    const p = o.proje;
    if (!p.replikler.some(r => r.metin.trim())) return null;
    const yazildi = sonrakiZaman(ek.yazildi, Date.now()), m = gidisManifesti(p, { kisi: p.ad.slice(0, 200).toWellFormed(), karakterler: [], video: false }, randomUUID(), yazildi, null), iz = gidisIzi(m);
    if (ek.iz?.ozet === iz.ozet) { this.degisiklikKoy(0); return null; }
    const n = ek.iz ? degisenReplikler(ek.iz, iz) : 0;
    if (!zorla && n > this.t.sure.degisiklikEsigi) { this.degisiklikKoy(n); return null; }
    const dosya = yeniOdaKimligi(), yol = gidenYolu(this.klasor, dosya);
    try {
      await paketYaz(yol, { manifest: m, dosyalar: [], notlar: [] }, this.iptal.signal, () => {});
      const { boy, sha256, parcalar } = await dosyaOzetle(yol, this.iptal.signal), eski = [...this.defter.giden.values()].filter(g => g.tur === 'gidis').map(g => g.dosya);
      await this.defter.yaz({ sil: eski, giden: [{ dosya, tur: 'gidis', hal: boy > ODA_SINIR.gidisBayt ? 'gonderilemedi' : 'hazir', boy, parcalar, ustveri: ustveriKutula(this.a, this.k.uye, dosya, { tur: 'gidis', sha256 }), replik: null, alim: null, medya: null, yenilendi: false }], ek: { iz, yazildi } });
      for (const id of eski) { this.kesilenler.get(id)?.abort(); await dosyaSil(gidenYolu(this.klasor, id)); }
      this.yer = false;
    } catch (e) { await dosyaSil(yol); this.gidisZorla ||= zorla; if (!yerHatasi(e)) throw e; this.yer = true; this.yayla(); return this.t.sure.geriEnCok; }
    this.degisiklikKoy(0); this.yukleyici.uyan();
    return null;
  }
  private degisiklikKoy(n: number): void { if (n !== this.degisiklik) { this.degisiklik = n; this.yayla(); } }
  gidisiGonder(): void { this.yer = this.kota = false; this.gidisZorla = true; this.gidisci.uyan(); this.yukleyici.uyan(); }
  gidisBekliyor(): 'gidiyor' | 'gonderilemedi' | null { const l = [...this.defter.giden.values()].filter(g => g.tur === 'gidis'); return l.some(g => g.hal === 'gonderilemedi') ? 'gonderilemedi' : l.length || this.defter.ek.iz === null || this.gidisZorla ? 'gidiyor' : null; }

  etkinVideo(): Video | null { return this.o?.proje.videolar.find(v => v.goster) ?? null; }
  private videoYolu(medya: Kimlik | null): string | null { const m = this.o?.proje.medya.find(x => x.id === medya); return m && this.o ? this.o.depo.yolCoz(m) : null; }
  videoKoy(medya: Kimlik): void {
    const once = this.videoHazirlaniyor ?? Promise.resolve();
    this.videoOran = 0;
    const is: Promise<void> = once.then(() => this.videoKoy_(medya)).catch(e => { if (!(e instanceof Durduruldu)) console.error('Video odaya hazırlanamadı:', kodu(e)); }).finally(() => { if (this.videoHazirlaniyor === is) this.videoHazirlaniyor = null; this.yayla(); });
    this.videoHazirlaniyor = is; this.yayla();
  }
  private async videoKoy_(medya: Kimlik): Promise<void> {
    const p = this.o?.proje, v = p?.videolar.find(x => x.medya === medya), m = p?.medya.find(x => x.id === medya), yol = this.videoYolu(medya);
    if (!v || !m || !yol || !this.a) return;
    const { boy, sha256, parcalar } = await dosyaOzetle(yol, this.iptal.signal), dosya = yeniOdaKimligi(), eski = [...this.defter.giden.values()].filter(g => g.tur === 'video').map(g => g.dosya);
    await this.defter.yaz({ sil: eski, giden: [{ dosya, tur: 'video', hal: boy > EN_COK_VIDEO ? 'gonderilemedi' : 'hazir', boy, parcalar, ustveri: ustveriKutula(this.a, this.k.uye, dosya, { tur: 'video', sha256, ad: m.ad, uzanti: /\.mov$/i.test(yol) ? 'mov' : 'mp4', bas: v.bas, ilkKare: v.ilkKare }), replik: null, alim: null, medya, yenilendi: false }], ek: { video: medya } });
    for (const id of eski) this.kesilenler.get(id)?.abort();
    this.yukleyici.uyan();
  }

  private siradakiGelen(): Gelen | null {
    const l = [...this.defter.gelen.values()].filter(g => (g.hal === 'duyuldu' || g.hal === 'iniyor') && (g.tur !== 'video' || (this.o !== null && this.o.depo.salt === null))).sort((a, b) => a.sira - b.sira);
    return l.find(g => g.tur !== 'video') ?? l[0] ?? null;
  }
  private videoDosyasi(o: Oturum, g: Gelen, uzanti: string): string { return path.join(videoKlasoru(o.klasor, g.dosya), `video.${uzanti}`); }
  private async al(): Promise<number | null> {
    const g = this.siradakiGelen(), { o } = this;
    if (!(this.bagli || this.elle) || !this.a || !g) { this.gelenOran = null; return null; }
    const u = ustveriAc(this.a, g), koy = async (hal: Gelen['hal']): Promise<void> => { await this.defter.yaz({ gelen: [{ ...g, hal }] }); };
    if (!u) { await koy('bozuk'); this.bildirici.uyan(); return 0; }
    let hedef = gelenYolu(this.klasor, g.dosya);
    if (u.tur === 'video') {
      if (this.videoVar(o!.proje, g, u.sha256)) { await koy('islendi'); this.yayla(); return 0; }
      o!.klasorDenetle('video'); hedef = this.videoDosyasi(o!, g, u.uzanti);
      await fs.promises.mkdir(path.dirname(hedef), { recursive: true });
    }
    const inen = (await fs.promises.stat(`${hedef}.yarim`).catch(() => null))?.size ?? 0, d = await fs.promises.statfs(path.dirname(hedef));
    if (d.bavail * d.bsize < g.boy - inen + 200e6) { this.yer = true; this.yayla(); return this.t.sure.geriEnCok; }
    if (g.hal === 'duyuldu') await koy('iniyor');
    const s = this.ayar(g.dosya, g.tur === 'video', x => { if (g.tur === 'video') this.videoOran = x; else this.gelenOran = x; }, () => this.siradakiGelen()?.dosya !== g.dosya);
    let y: Awaited<ReturnType<typeof indir>>;
    try { y = await indir(this.ag!, this.a, g, u.sha256, hedef, s); this.yer = false; } catch (e) {
      if (yerHatasi(e)) { this.yer = true; this.yayla(); return this.t.sure.geriEnCok; }
      if (!(e instanceof Durduruldu) || this.kapandi) throw e;
      return this.defter.gelen.has(g.dosya) ? this.bekleme('indir') : 0;
    } finally { s.bitti(); }
    if (this.kapandi) return null;
    if (!this.defter.gelen.has(g.dosya)) { await this.gelenSil(g.dosya); return 0; }
    if (y.ne !== 'bekle' && y.ne !== 'oda') this.geri.indir = 0;
    switch (y.ne) {
      case 'ara': return 0;
      case 'tamam': await koy('indi'); this.isleyici.uyan(); this.yayla(); return 0;
      case 'bozuk': await koy('bozuk'); await this.gelenSil(g.dosya); this.bildirici.uyan(); this.yayla(); return 0;
      case 'bekle': return this.bekleme('indir', y.sn);
      case 'oda':
        if (y.hata.kod !== 'yok') { await this.odaHatasi(y.hata); return y.hata.kod === 'yetki' ? this.t.sure.geriEnCok : this.bekleme('indir'); }
        if (!(await this.gorunumAl()).tamam) return this.bekleme('indir');
        return this.gelenBirak(g);
      case 'silindi': return this.gelenBirak(g);
    }
  }
  private async gelenBirak(g: Gelen): Promise<number> { await this.defter.yaz({ sil: [g.dosya] }); await this.gelenSil(g.dosya); this.yayla(); return 0; }
  private videoVar(p: Proje, g: Gelen, sha256: string): boolean { return p.medya.some(m => m.id === uuidYap(g.dosya) || (m.sha256 === sha256 && p.videolar.some(v => v.goster && v.medya === m.id))); }

  private async bildir(): Promise<number | null> {
    const g = [...this.defter.gelen.values()].find(x => x.tur === 'donus' && (x.hal === 'islendi' || x.hal === 'bozuk'));
    if (!this.bagli || !this.yonetmen || !g) return null;
    const y = await this.ag!.iste('POST', `/dosya/${g.dosya}/alindi`, YANIT.bos, { sonuc: g.hal === 'islendi' ? 'tamam' : 'bozuk' }, this.iptal.signal), kod = y.tamam ? null : y.hata?.kod;
    if (!y.tamam && y.hata) await this.odaHatasi(y.hata);
    if (!y.tamam && !['gecersiz', 'silindi', 'yok'].includes(kod ?? '')) return kod === 'yetki' ? this.t.sure.geriEnCok : this.bekleme('bildir', y.hata?.bekleSn ?? null);
    if (kod === 'yok' && !(await this.gorunumAl()).tamam) return this.bekleme('bildir');
    this.geri.bildir = 0;
    await this.defter.yaz({ gelen: [{ ...g, hal: 'bildirildi' }] }); await dosyaSil(gelenYolu(this.klasor, g.dosya));
    return 0;
  }

  private kapali(kendi: number): boolean { const { o } = this; return !o || performance.now() < this.yasak || !o.depo.diskte || this.t.engel(o, kendi) || (!this.yonetmen && this.t.caliyor()); }
  private siradakiIs(): Gelen | null {
    const l = [...this.defter.gelen.values()].sort((a, b) => a.sira - b.sira), once = (g: Gelen): boolean => l.some(x => x.sira < g.sira && x.gonderen === g.gonderen && x.tur === 'donus' && (x.hal === 'duyuldu' || x.hal === 'iniyor'));
    return l.find(g => g.hal === 'indi' && g.tur !== 'video' && !once(g)) ?? l.find(g => g.hal === 'indi' && g.tur === 'video') ?? null;
  }
  private async isle(): Promise<number | null> {
    const g = this.siradakiIs(), { o } = this;
    const beklesin = (b: boolean): void => { if (b !== this.bekler) { this.bekler = b; this.yayla(); } };
    if (!g || !o) { beklesin(false); return null; }
    if (g.tur === 'donus' && this.defter.ek.uyeler.length === 0) return null;
    if (this.kapali(0)) { beklesin(true); return YOKLA_MS; }
    beklesin(false);
    const iptal = new AbortController(), is = this.uygula(o, g, { canli: true, iptal: iptal.signal, uygunMu: () => !iptal.signal.aborted && !this.kapali(1) });
    this.isleme = { iptal, bitti: is.catch(() => {}) };
    try { return await is; } catch (e) {
      const kod = kodu(e), koy = async (hal: Gelen['hal']): Promise<number> => { await this.defter.yaz({ gelen: [{ ...g, hal }] }); this.bildirici.uyan(); this.indirici.uyan(); this.yayla(); return 0; };
      if (this.kapandi) return null;
      if (kod === 'bekle' || kod === 'vazgecildi' || kod === 'kapali' || iptal.signal.aborted) return YOKLA_MS;
      if (yerHatasi(e)) { this.yer = true; this.yayla(); return this.t.sure.geriEnCok; }
      if ((kod === 'dosyaYok' || kod === 'ENOENT') && this.son?.dosya === g.dosya) return YOKLA_MS;
      if (kod === 'dosyaYok' || kod === 'ENOENT') { await this.gelenSil(g.dosya); return koy('duyuldu'); }
      if (e instanceof KullaniciHatasi && ['paketBozuk', 'yeniSurum', 'baskaProje', 'eklenemedi', 'goruntuTuru', 'goruntuYok', 'mp4'].includes(kod)) {
        if (g.tur === 'video') o.uyar('uyari', `Video eklenemedi. ${e.message}`);
        return koy('bozuk');
      }
      console.error('Odadan gelen eklenemedi:', kod);
      return this.t.sure.geriEnCok;
    } finally { this.isleme = null; this.uyguluyor = false; }
  }
  private ilkNokta(o: Oturum): void { if (!this.noktaKondu) { this.noktaKondu = true; o.otoNokta(ILK_NOKTA); } }
  private async uygula(o: Oturum, g: Gelen, s: NonNullable<Parameters<typeof paketiIsle>[2]>): Promise<number> {
    if (g.tur === 'video') return this.videoUygula(o, g, s);
    const { karakterler } = this.k, pk = await this.gelenPaketi(g), m = pk.manifest, bozuk = (): KullaniciHatasi => new KullaniciHatasi('paketBozuk', 'Paket bozuk.');
    let manifest: AcikPaket['manifest'], ek: Parameters<Defter['yaz']>[0]['ek'];
    if (g.tur === 'donus') {
      const uyeler = this.uyeler.length ? this.uyeler : [], ad = adlariDagit(this.defter.ek.uyeler).get(g.gonderen) ?? 'Oyuncu', d = g.replik === null ? null : donusDenetle(m, { proje: o.proje.id, replik: g.replik, uye: g.gonderen, ad: adlariDagit(uyeler).get(g.gonderen) ?? ad, baglar: this.defter.ek.baglar, uyeler: new Set(uyeler.map(u => u.uye)) });
      if (!d) throw bozuk();
      manifest = d.manifest; ek = { baglar: d.baglar };
    } else {
      const x = m.tur === 'gidis' ? gidisUyarla<GidisManifesti>({ ...m, kisi: this.k.ad, video: null }, karakterler) : null;
      if (m.tur !== 'gidis' || paketBagi(o.proje)?.proje !== m.proje.id) throw bozuk();
      if (!x) { await this.gidisBitti(g, m, karakterler); return 0; }
      manifest = x;
    }
    this.ilkNokta(o); this.uyguluyor = true;
    const r = await paketiIsle(o, { ...pk, manifest }, s);
    this.uyguluyor = false;
    if (r.bozuk) throw bozuk();
    if (!o.depo.diskte) return YOKLA_MS;
    if (m.tur === 'gidis') await this.gidisBitti(g, m, karakterler); else await this.defter.yaz({ gelen: [{ ...g, hal: 'islendi' }], ...(ek ? { ek } : {}) });
    this.yer = false;
    this.bildirici.uyan(); this.yayla();
    return 0;
  }
  private async videoUygula(o: Oturum, g: Gelen, s: { iptal: AbortSignal; uygunMu(): boolean }): Promise<number> {
    const u = this.a && ustveriAc(this.a, { ...g, tur: 'video' });
    if (!u) throw new KullaniciHatasi('paketBozuk', 'Video okunamadı.');
    const yol = this.videoDosyasi(o, g, u.uzanti), id = uuidYap(g.dosya), tasinan = path.join(o.klasor, 'medya', 'video', `${id}.${u.uzanti}`), bitir = async (): Promise<number> => { if (!o.depo.diskte) return YOKLA_MS; await this.defter.yaz({ gelen: [{ ...g, hal: 'islendi' }] }); await kaldir(videoKlasoru(o.klasor, g.dosya)); this.yayla(); return 0; };
    if (this.videoVar(o.proje, g, u.sha256)) return bitir();
    if (!fs.existsSync(yol) && fs.existsSync(tasinan)) { await fs.promises.chmod(tasinan, 0o666); await fs.promises.mkdir(path.dirname(yol), { recursive: true }); await fs.promises.rename(tasinan, yol); }
    await o.eklerken(async iptal => {
      const mp4 = await bayrakla(yol, mp4Ac);
      if (!mp4.izler.some(x => x.tur === 'video' && x.kareSayisi > 1)) throw new KullaniciHatasi('goruntuYok', 'Bu dosyada görüntü yok.');
      const h = await o.videoHazirla(yol, mp4, { ad: u.ad, boy: g.boy, sha256: u.sha256, bas: u.bas, ilkKare: u.ilkKare, id }, iptal), once = o.proje, i = h.kur(once);
      if (!i || iptal.aborted || !s.uygunMu()) { await h.birak(); throw i ? new KullaniciHatasi('bekle', 'Şimdi eklenemiyor, bekliyor.') : new KullaniciHatasi('eklenemedi', 'Video projeye eklenemedi.'); }
      this.ilkNokta(o); this.uyguluyor = true;
      try { await o.islemUygula(i, true); } finally { this.uyguluyor = false; }
    }, s.iptal);
    return bitir();
  }
  async yolVer(): Promise<void> {
    this.yasak = performance.now() + YASAK_MS;
    const i = this.isleme;
    if (!i) return;
    i.iptal.abort();
    await yetis(i.bitti, ODA_SURE.yolVer);
  }

  private async gelenPaketi(g: Gelen): Promise<AcikPaket> { const yol = gelenYolu(this.klasor, g.dosya); return this.son?.dosya === g.dosya ? { yol, boy: g.boy, ani: 0, manifest: this.son.manifest, girisler: new Map() } : odaPaketiAc(yol); }
  private async gidisBitti(g: Gelen, manifest: Hamli<GidisManifesti>, karakterler: Kimlik[]): Promise<void> {
    const son: SonGidis = this.son = { dosya: g.dosya, manifest };
    await (this.sonYazma = this.sonYazma.catch(() => {}).then(() => sonGidisYaz(this.klasor, son)));
    const eski = [...this.defter.gelen.values()].filter(x => x.tur === 'gidis' && x.sira < g.sira).map(x => x.dosya);
    await this.defter.yaz({ sil: eski, gelen: [{ ...g, hal: this.k.karakterler === karakterler ? 'islendi' : 'indi' }] });
    for (const id of [...eski, g.dosya]) await this.gelenSil(id);
  }
  sonGidisiKoy(): void {
    const { o, son } = this, i = o && son && sonGidisIslemi(o.proje, son.manifest, this.k.karakterler);
    if (i) o.islemUygula(i, true).catch(e => console.error('Oyuncu paketi yeniden uygulanamadı:', kodu(e)));
  }
  private sonGidis(): Gelen | null { return [...this.defter.gelen.values()].filter(g => g.tur === 'gidis' && g.hal !== 'bozuk').sort((a, b) => b.sira - a.sira)[0] ?? null; }
  async gidisGetir(dur: AbortSignal): Promise<AcikPaket | null> {
    this.elle = true; this.geri.indir = 0;
    try {
      while (!dur.aborted) {
        const g = this.sonGidis();
        if (!g) return null;
        if (g.hal === 'indi' || g.hal === 'islendi') { if (this.son?.dosya === g.dosya || fs.existsSync(gelenYolu(this.klasor, g.dosya))) return await this.gelenPaketi(g); await this.defter.yaz({ gelen: [{ ...g, hal: 'duyuldu' }] }); }
        if (this.geri.indir >= this.t.sure.geriEnAz * 4) break;
        this.indirici.uyan();
        await new Promise(c => setTimeout(c, 50));
      }
      throw new KullaniciHatasi('ulasilamadi', 'Sunucuya ulaşılamadı. İnternetini denetle, yeniden dene.');
    } finally { this.elle = false; }
  }
  async gidisIslendi(pk: AcikPaket): Promise<void> { const g = this.sonGidis(), m = pk.manifest; if (g?.hal === 'indi' && m.tur === 'gidis' && pk.yol === gelenYolu(this.klasor, g.dosya)) await this.gidisBitti(g, m, this.k.karakterler).catch(e => console.error('Oyuncu paketi saklanamadı:', kodu(e))); }
  async karakterleriKoy(karakterler: Kimlik[]): Promise<void> {
    this.uyarlanacak = true;
    try {
      await this.kaydet({ karakterler });
      const g = [...this.defter.gelen.values()].filter(x => x.tur === 'gidis' && (x.hal === 'islendi' || x.hal === 'indi')).sort((a, b) => b.sira - a.sira)[0];
      if (g) await this.defter.yaz({ gelen: [{ ...g, hal: 'indi' }] });
    } finally { this.uyarlanacak = false; }
    this.isleyici.uyan(); this.degisti_();
  }
  private kendiDurumu(o: Oturum): UyeDurumu {
    const karakterler = this.yonetmen ? [] : this.k.karakterler, { son } = this;
    let p = o.proje;
    if (son && (this.uyarlanacak || [...this.defter.gelen.values()].some(g => g.tur === 'gidis' && g.hal === 'indi'))) {
      if (this.uyarlanan?.p !== p || this.uyarlanan.karakterler !== karakterler) { const i = sonGidisIslemi(p, son.manifest, karakterler); this.uyarlanan = { p, karakterler, q: i ? uygula(p, i, 'ileri') : p }; }
      p = this.uyarlanan.q;
    } else this.uyarlanan = null;
    return uyeDurumu(p, { karakterler, kayitta: this.t.kayitta(), gidenler: this.gidenler() });
  }

  kendiligindenDegisti(): void { this.paketci.uyan(); this.degisti_(); }
  private degisti_(): void { this.durumcu.uyan(); this.yayla(); }
  degisti(): void {
    const { o } = this;
    if (!o || this.kapandi) return;
    if (o.proje !== this.sonProje) {
      this.sonProje = o.proje;
      const t = performance.now();
      if (!this.uyguluyor || t >= this.gidisAni + this.t.sure.degisiklikSessiz) this.gidisAni = t;
      this.paketci.uyan(); this.gidisci.uyan();
    }
    this.degisti_();
  }
  kayitDegisti(): void { const k = this.t.kayitta(); if (k === this.sonKayitta) return; this.sonKayitta = k; this.durumAni = -Infinity; this.durumcu.uyan(); if (!k) this.paketci.uyan(); }
  private async durumGonder(): Promise<number | null> {
    const { o } = this;
    if (!o || !this.bagli || !this.bag) return null;
    const kalan = this.durumAni + this.t.sure.durumArasi - performance.now();
    if (kalan > 0) return kalan;
    const d = this.kendiDurumu(o), s = JSON.stringify(d);
    if (s === this.sonDurum) return null;
    if (this.bag.gonder(JSON.stringify({ t: 'durum', durum: durumKutula(this.a!, this.k.uye, d) }))) { this.sonDurum = s; this.durumAni = performance.now(); }
    return null;
  }

  gitmeyen(): number { return [...this.gidenler().values()].filter(g => g.hal === 'hazir' || g.hal === 'yukleniyor').length + this.paketlenmeyen().length; }
  async gonderipBekle(): Promise<void> {
    if (this.paketlenmeyen().length) this.acele = true;
    this.paketci.uyan(); this.yukleyici.uyan();
    for (const t0 = performance.now(); performance.now() - t0 < this.t.sure.kapanis && this.bagli && this.gitmeyen() > this.yapilamayan.size;) await new Promise(c => setTimeout(c, 50));
    this.durumAni = -Infinity; await this.durumGonder();
  }
  get eklenecek(): boolean { return this.yonetmen && [...this.defter.gelen.values()].some(g => g.tur === 'donus' && g.hal === 'indi'); }
  sorun(): OdaSorunu | null { return this.yer ? 'yer' : this.kota ? 'kota' : this.yapilamayan.size || [...this.defter.giden.values()].some(g => g.hal === 'gonderilemedi') ? 'gonderilemedi' : null; }
  durum(): OdaDurumu | null {
    const { o } = this;
    if (!o || !this.defter.ek.kuruldu) return null;
    const giden = [...this.defter.giden.values()], gelen = [...this.defter.gelen.values()].filter(g => g.hal === 'duyuldu' || g.hal === 'iniyor' || g.hal === 'indi'), v = this.etkinVideo();
    const video = this.yonetmen ? this.videoHazirlaniyor || giden.some(g => g.tur === 'video' && (g.hal === 'hazir' || g.hal === 'yukleniyor')) : gelen.some(g => g.tur === 'video'), bitti = this.baglanti === 'bitti';
    return odaDurumu({ p: o.proje, ben: this.k.uye, yonetmen: this.yonetmen, sunucu: this.k.sunucu, baglanti: this.baglanti, neden: this.neden, sorun: bitti ? null : this.sorun(), uyeler: this.uyeler.map(u => u.uye === this.k.uye ? { ...u, durum: this.kendiDurumu(o) } : u), gidenler: this.gidenler(), gidisBekler: giden.some(g => g.tur === 'gidis' && g.hal !== 'gonderilemedi'), gidenOran: this.gidenOran,
      gelenler: gelen.flatMap(g => g.tur === 'donus' && g.replik ? [g.replik] : []), gelenOran: this.gelenOran, gelenBekler: this.bekler, video: video && !bitti ? { yon: this.yonetmen ? 'giden' : 'gelen', oran: this.videoOran } : null, videoDegisti: !bitti && !this.videoHazirlaniyor && v !== null && v.medya !== this.defter.ek.video, degisiklik: bitti ? 0 : this.degisiklik, kendiliginden: this.k.kendiliginden });
  }
  yayla(): void {
    if (this.yayZ || this.kapandi || !this.o) return;
    this.yayZ = setTimeout(() => { this.yayZ = null; if (this.kapandi) return; if (this.sessiz) return; this.yayAni = performance.now(); this.t.yay(this.durum()); }, Math.max(0, this.yayAni + this.t.sure.yayArasi - performance.now()));
  }
}
