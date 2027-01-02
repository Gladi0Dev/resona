import { utilityProcess, type UtilityProcess } from 'electron';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AsioBilgisi, AygitBilgisi, AygitOlay, EfektListesi, KopruOlay, MiksGoruntusu, MotorKomut, MotorOlay, SesDurumu, SesKipi } from '../ortak/sozlesme.ts';
import { AygitSureci, type Yanit } from './aygit-sureci.ts';
import { kesinKarsilik } from '../ortak/aygitAdi.ts';
import { ayirTemizle } from '../motor/ayir.ts';
import { KullaniciHatasi } from './ipc.ts';
import { ayarAnahtari, ayarKoy, type AygitAyari, type SesTercihi } from './ses-tercihi.ts';
import { yetis } from './yetis.ts';

export interface SesAyari { exe: string; arg: string[]; motorYolu: string; efektYolu: string; sahte: boolean; tercih: SesTercihi; tercihYaz(t: SesTercihi): void; yay(o: KopruOlay): void }
interface Calma { nesil: number; konum: number; dongu: [number, number] | null; sonu: number | null; duyulan: number; basladi: boolean; kayit: boolean; aclik: number; hiz: number; tarama: boolean }

export function qpcEpoch(qpc: number): number {
  const simdi = performance.timeOrigin + performance.now(), yas = Number(process.hrtime.bigint() / 100n) - qpc;
  return Math.abs(yas) < 1e7 ? simdi - yas / 1e4 : simdi;
}
const SAHTE_AYGITLAR: AygitBilgisi[] = [['sayac', 'Sahte mikrofon', 'giris'], ['dongu', 'Sahte mikrofon, kulaklığı duyar', 'giris'], ['sahte', 'Sahte kulaklık', 'cikis']]
  .map(([id, ad, yon], i) => ({ id: id!, ad: ad!, yon: yon as 'giris' | 'cikis', varsayilan: i !== 1, kip: 'sahte', oran: 48000, kanal: yon === 'giris' ? 1 : 2, bluetooth: false }));
const bekle = (ms: number): Promise<void> => new Promise(c => setTimeout(c, ms));
type Yon = 'giris' | 'cikis';
interface YonDurumu { acik: string | null; hata: string | null; aciliyor: boolean; koptu: boolean; deneme: number }
const TARAMA_BOS_MS = 1500;
const YOKLA_MS = 2000, HIZMET_ARA_MS = 10_000, EN_COK_DENEME = 5, ASIO_AC_MS = 12000, KAPAT_BEKLE_MS = 1500, SURUCU_DONDU = 5, COKME_KODU = 0x80000000, EFEKT_OLUM_MS = 60_000;
const KAPANIYOR: Yanit = { t: 'yanit', no: 0, tamam: false, kod: 'kapaniyor', ileti: 'Ses aygıtı kapatılıyor.' };
const GIRIS_YOK = { girisOran: null, aygitOrani: null, girisKanalSayisi: null, asio: null, windowsOner: false, girisDuzeyi: null };
const DUZEY_MS = 1500;
const SUPHELI = 'ASIO sürücüsü sesi durdurdu, bu yüzden kendiliğinden açılmadı.';
const bosYon = (hata: string | null = null, aciliyor = false): YonDurumu => ({ acik: null, hata, aciliyor, koptu: false, deneme: 0 });
type AktarSonucu = Extract<MotorOlay, { t: 'aktarBitti' }>;
interface Aktarma { c: (o: AktarSonucu) => void; ilerle: (oran: number) => void; yol: string; eskiler: Set<string>; zincirli: boolean; temizle?: () => void }

const zincirVar = (g: MiksGoruntusu | null): boolean => g !== null && (g.anaZincir.length > 0 || g.izler.some(z => z.zincir.length > 0));
export const efektKapanir = (o: { kod: number; acildi: boolean; zincirli: boolean; onceki: number }): boolean => !o.acildi || (o.zincirli && (o.kod >>> 0 >= COKME_KODU || o.onceki < EFEKT_OLUM_MS));

export class Ses {
  private a: SesAyari;
  private aygit: AygitSureci | null = null; private motor: UtilityProcess | null = null; private motorHazir: Promise<void> = Promise.resolve();
  private oran = 0; private acikMi = false; private kapaniyor = false; private kapanis: Promise<void> | null = null;
  private nesil = 0; private c: Calma | null = null;
  private goruntu: MiksGoruntusu | null = null;
  private yenidenZamanlari: number[] = [];
  private aktarmalar = new Map<string, Aktarma>();
  private bekleyenler = new Set<{ uyar: (o: AygitOlay) => boolean; c: (o: AygitOlay | null) => void }>();
  private sira: Promise<unknown> = Promise.resolve();
  private yon: Record<Yon, YonDurumu> = { giris: bosYon(), cikis: bosYon() };
  private secim: Record<Yon, number> = { giris: 0, cikis: 0 };
  private hizmetYok: Record<Yon, number> = { giris: 0, cikis: 0 }; private listeHatasi: string | null = null; private bozukMetinler = new Set<string>();
  private aygitlar: Record<string, AygitAyari>; private supheli: string | null; private yuklenen: string | null = null; private kurulan: AygitSureci | null = null;
  private izleyici: NodeJS.Timeout | null = null; private taramaBitis: NodeJS.Timeout | null = null; private taranan = { konum: 0, hazir: false }; private yoklaniyor = false; private tur = 0; private haber = false;
  private efektKapali = false; private zincirliOlum = -Infinity;
  durum: SesDurumu;
  efektler: EfektListesi = { liste: [], hata: null };
  aygitOlayi: ((o: AygitOlay | null) => void) | null = null;
  calmaBittiOlayi: (() => void) | null = null;

  constructor(a: SesAyari) {
    this.a = a; this.aygitlar = a.tercih.aygitlar ?? {}; this.supheli = a.tercih.asioSupheli ?? null;
    this.durum = { hazir: false, hata: null, girisler: [], cikislar: [], giris: a.tercih.giris, cikis: a.tercih.cikis, girisKip: a.sahte ? 'sahte' : a.tercih.girisKip, girisOran: null, aygitOrani: null, projeOrani: 48000,
      girisAciliyor: false, cikisAciliyor: false, girisKoptu: false, cikisKoptu: false, girisKanallar: [0], girisKanalSayisi: null, asio: null, windowsOner: false, girisDuzeyi: null };
  }
  private tercihYolla(): void { this.a.tercihYaz({ giris: this.durum.giris, girisKip: this.durum.girisKip, cikis: this.durum.cikis, aygitlar: this.aygitlar, asioSupheli: this.supheli }); }
  private supheliKoy(id: string | null): void { if (this.supheli !== id) { this.supheli = id; this.tercihYolla(); } }
  private get asioSecili(): boolean { return this.durum.girisKip === 'asio' && this.durum.giris !== null; }
  private get asioBekler(): boolean { return this.asioSecili && this.supheli === this.durum.giris; }

  private sirala<T>(f: () => Promise<T>): Promise<T> { const p = this.sira.then(f); this.sira = p.catch(() => {}); return p; }
  private hataMetni(y: Yon): string | null {
    const h = this.yon[y].hata;
    if (h === null || !this.bozukMetinler.has(h) || this.yon[y === 'giris' ? 'cikis' : 'giris'].acik === null) return h;
    return y === 'giris' ? 'Bu mikrofon açılamadı. Başka bir mikrofon seç; olmazsa bilgisayarı yeniden başlat.' : 'Bu kulaklık açılamadı. Başka bir kulaklık seç; olmazsa bilgisayarı yeniden başlat.';
  }
  private duyur(): void {
    const { giris: g, cikis: c } = this.yon;
    this.durum = { ...this.durum, hazir: g.acik !== null, hata: this.hataMetni('giris') ?? this.hataMetni('cikis'), girisAciliyor: g.aciliyor && !g.hata, cikisAciliyor: c.aciliyor && !c.hata, girisKoptu: g.koptu, cikisKoptu: c.koptu };
    this.a.yay({ t: 'ses', ses: this.durum });
  }
  get caliyor(): boolean { return this.c !== null; }
  get duyulanKonum(): number | null { return this.c?.basladi ? this.c.duyulan : null; }

  async ac(oran: number): Promise<void> {
    while (this.kapanis) await this.kapanis;
    return this.sirala(async () => {
      if (this.kapaniyor) return;
      this.oran = oran; this.acikMi = true; this.efektKapali = false; this.zincirliOlum = -Infinity;
      this.durum = { ...this.durum, projeOrani: oran };
      this.yon = { giris: bosYon(null, true), cikis: bosYon(null, true) }; this.hizmetYok = { giris: 0, cikis: 0 };
      this.duyur();
      this.izleyici ??= setInterval(() => void this.yokla(), YOKLA_MS);
      this.motorBaslat();
      await this.motorHazir;
      if (this.goruntu) this.motorKomut({ t: 'goruntu', goruntu: this.goruntu });
      await this.hepsiniAc();
    });
  }
  kapat(): Promise<void> { return this.kapanis ??= this.kapan().finally(() => { this.kapanis = null; }); }
  private async kapan(): Promise<void> {
    this.dur();
    this.acikMi = false; this.kapaniyor = true;
    if (this.izleyici) clearInterval(this.izleyici);
    this.izleyici = null;
    const takildi = !await yetis(this.sira, KAPAT_BEKLE_MS);
    const a = this.aygit, m = this.motor;
    this.aygit = null; this.motor = null; this.goruntu = null;
    const motorBitti = m ? new Promise<void>(c => m.once('exit', () => c())) : Promise.resolve();
    m?.kill();
    await Promise.all([yetis(motorBitti, 3000).then(() => this.aktarmalariBirak('WAV yazımı durduruldu.')), a?.kapat(takildi ? 1000 : undefined)]);
    for (const b of [...this.bekleyenler]) b.c(null);
    this.aygitOlayi?.(null);
    if (!await yetis(this.sira, 1000)) console.error('Ses kapanırken bitmeyen iş bırakıldı.');
    this.kapaniyor = false;
    this.yon = { giris: bosYon(), cikis: bosYon() };
    this.durum = { ...this.durum, ...GIRIS_YOK };
    this.duyur();
  }
  private aktarmalariBirak(ileti: string): void {
    const l = [...this.aktarmalar];
    this.aktarmalar.clear();
    for (const [is, a] of l) {
      if (a.temizle) a.temizle();
      else for (const y of yarimlar(a.yol)) if (!a.eskiler.has(y)) try { fs.unlinkSync(y); } catch (e) { console.error('Yarım WAV silinemedi:', (e as NodeJS.ErrnoException).code); }
      a.c({ t: 'aktarBitti', is, tamam: false, ileti });
    }
  }

  private surecVar(): AygitSureci {
    if (this.aygit && !this.aygit.bitti) return this.aygit;
    const s: AygitSureci = new AygitSureci(this.a.exe, this.a.arg, o => { if (this.aygit === s) this.gelen(o); else if (o.t === 'kayitBitti') this.aygitOlayi?.(o); }, kod => { if (this.aygit === s) void this.aygitOldu(kod); });
    this.aygit = s; this.yuklenen = null;
    return s;
  }
  private komut(k: Parameters<AygitSureci['komut']>[0], ms?: number): Promise<Yanit> { return this.kapaniyor ? Promise.resolve(KAPANIYOR) : this.surecVar().komut(k, ms); }

  async listele(): Promise<boolean> {
    const y = await this.komut({ k: 'listele' }), once = JSON.stringify([this.durum.girisler, this.durum.cikislar]);
    this.listeHatasi = y.listeHatasi ?? null;
    if (this.listeHatasi) this.bozukMetinler.add(this.listeHatasi);
    if (!y.tamam || !y.aygitlar) { this.durum = { ...this.durum, girisler: [], cikislar: [] }; return once !== '[[],[]]'; }
    const w = this.a.sahte && !y.aygitlar.some(x => x.kip === 'sahte') ? SAHTE_AYGITLAR : y.aygitlar.filter(x => (x.kip === 'sahte') === this.a.sahte && x.kip !== 'asio');
    const l = [...w, ...y.aygitlar.filter(x => x.kip === 'asio' && x.id.startsWith('sahte:') === this.a.sahte)];
    this.durum = { ...this.durum, girisler: l.filter(x => x.yon === 'giris'), cikislar: l.filter(x => x.yon === 'cikis') };
    return once !== JSON.stringify([this.durum.girisler, this.durum.cikislar]);
  }

  private async hepsiniAc(): Promise<void> {
    if (this.kapaniyor) return;
    this.yon = { giris: bosYon(null, true), cikis: bosYon(null, true) };
    this.kurulan = this.surecVar();
    await this.listele();
    this.duyur();
    await this.cikisiAc(); await this.girisiAc();
  }

  private sec(l: AygitBilgisi[], id: string | null, kip?: SesKipi): AygitBilgisi | null {
    if (id !== null) return l.find(x => x.id === id && (!kip || x.kip === kip)) ?? null;
    return l.find(x => x.varsayilan && (!kip || x.kip === kip)) ?? l.find(x => x.varsayilan) ?? null;
  }
  private secilen(y: Yon): AygitBilgisi | null {
    return y === 'cikis' ? this.sec(this.durum.cikislar, this.durum.cikis) : this.sec(this.durum.girisler, this.durum.giris, this.durum.giris === null ? undefined : this.durum.girisKip);
  }

  get girisAdi(): string | null { return this.secilen('giris')?.ad ?? null; }

  private yokMetni(y: Yon): string {
    if (y === 'cikis') return this.durum.cikislar.length ? 'Seçili kulaklık bulunamadı. Takınca kendiliğinden bağlanır.' : 'Kulaklık ya da hoparlör bulunamadı. Takınca kendiliğinden bağlanır.';
    return this.durum.girisler.length ? 'Seçili mikrofon bulunamadı. Takınca kendiliğinden bağlanır.' : 'Mikrofon bulunamadı. Takınca kendiliğinden bağlanır.';
  }
  private async yonAc(y: Yon, ac: (b: AygitBilgisi) => Promise<string | null>): Promise<string | null> {
    const no = this.secim[y], b = this.secilen(y), once = this.yon[y], sessiz = this.hizmetYok[y] > 0 && !once.aciliyor && once.hata !== null;
    this.yon[y] = { ...bosYon(sessiz ? once.hata : null, true), koptu: once.koptu, deneme: once.deneme };
    if (!sessiz) this.duyur();
    const h = b ? await ac(b) : this.listeHatasi ?? this.yokMetni(y);
    if (no !== this.secim[y]) return h;
    if (h === null) this.hizmetYok[y] = 0;
    this.yon[y] = h === null ? { ...bosYon(), acik: b!.id } : { ...bosYon(h), koptu: this.yon[y].koptu, deneme: this.yon[y].deneme };
    this.duyur();
    return this.hataMetni(y);
  }
  private hizmetKoy(y: Yon, q: { kod?: string | undefined; ileti?: string | undefined }): void {
    if (q.kod === 'sesHizmeti' && q.ileti) this.bozukMetinler.add(q.ileti);
    this.hizmetYok[y] = q.kod === 'sesHizmeti' || (y === 'cikis' && q.kod === 'aygitMesgul') || (this.hizmetYok[y] > 0 && q.kod !== 'izinYok') ? Date.now() : 0;
  }
  get girisHizmetHatasi(): string | null { const h = this.yon.giris.hata; return h !== null && this.bozukMetinler.has(h) ? this.hataMetni('giris') : null; }
  private cikisiAc(): Promise<string | null> {
    return this.yonAc('cikis', async b => {
      const boru = randomBytes(16).toString('hex'), sir = randomBytes(32).toString('hex');
      const y = await this.komut({ k: 'cikisAc', id: this.durum.cikis === null ? null : b.id, kip: this.a.sahte ? 'sahte' : 'paylasimli', oran: this.oran, boru, sir });
      if (!y.tamam) { this.hizmetKoy('cikis', y); return y.ileti ?? 'Kulaklık açılamadı.'; }
      await this.motorHazir;
      this.motorKomut({ t: 'baglan', boru, sir });
      return null;
    });
  }
  private girisiAc(): Promise<string | null> {
    const anahtar = (b: AygitBilgisi): string => ayarAnahtari(b.kip, this.durum.giris === null ? null : b.id), hedef = this.secilen('giris');
    this.durum = { ...this.durum, ...GIRIS_YOK, girisKanallar: (hedef && this.aygitlar[anahtar(hedef)]?.kanallar) ?? [0] };
    return this.yonAc('giris', async b => {
      const no = this.secim.giris, asio = b.kip === 'asio', id = this.durum.giris === null ? null : b.id, ay = this.aygitlar[anahtar(b)], ipucu = asio && ay?.arabellek && ay.oneri ? { arabellek: ay.arabellek, oneri: ay.oneri } : {};
      const oner = (ileti: string): string => { if (asio && no === this.secim.giris) this.durum = { ...this.durum, windowsOner: true }; return ileti; };
      if (this.asioBekler) return oner(SUPHELI);
      if (asio) this.supheliKoy(b.id);
      const ac = (kanallar: number[]): Promise<Yanit> => { if (!this.kapaniyor) this.surecVar(); this.yuklenen = asio ? b.id : null; return this.komut({ k: 'girisAc', id, kip: b.kip, oran: this.oran, kanallar, ...ipucu }, asio ? ASIO_AC_MS : undefined); };
      let kanallar = ay?.kanallar ?? [0], y = await ac(kanallar);
      if (!y.tamam && y.kod === 'kanalYok' && ay?.kanallar) {
        kanallar = [0]; y = await ac(kanallar);
        if (y.tamam) { this.aygitlar = ayarKoy(this.aygitlar, anahtar(b), { kanallar }); this.a.yay({ t: 'uyari', duzey: 'uyari', ileti: 'Seçtiğin mikrofon kanalı artık yok. 1. kanal açıldı.' }); }
      }
      if (asio && y.kod !== 'surecOldu' && y.kod !== 'surucuDondu' && y.kod !== 'zamanAsimi') this.supheliKoy(null);
      if (!y.tamam && no === this.secim.giris) this.hizmetKoy('giris', y);
      if (!y.tamam) return oner(y.kod === 'surecOldu' && asio ? SUPHELI : y.ileti ?? 'Mikrofon açılamadı.');
      if (no === this.secim.giris) { this.durum = { ...this.durum, girisKip: b.kip, girisOran: y.oran ?? this.oran, aygitOrani: y.aygitOrani ?? null, girisKanallar: kanallar, girisKanalSayisi: y.asio?.kanalSayisi ?? (b.kanal || 1), asio: y.asio ?? null }; if (y.asio) this.boyuHatirla(y.asio); await this.duzeyOku(); }
      return null;
    });
  }
  private boyuHatirla(b: AsioBilgisi): void {
    const anahtar = ayarAnahtari('asio', this.durum.giris), a = this.aygitlar[anahtar];
    if (a?.arabellek === b.arabellek && a.oneri === b.oneri) return;
    this.aygitlar = ayarKoy(this.aygitlar, anahtar, { arabellek: b.arabellek, oneri: b.oneri }); this.tercihYolla();
  }
  private duzeyHedefi(): { id: string | null } | null {
    const b = this.secilen('giris');
    if (!b) return null;
    if (this.a.sahte) { const k = b.kip === 'asio' ? kesinKarsilik(b.ad, this.durum.girisler) : b; return k && { id: `sahte:${k.id}` }; }
    if (b.kip === 'asio') { const k = kesinKarsilik(b.ad, this.durum.girisler); return k && { id: k.id }; }
    return { id: this.durum.giris === null ? null : b.id };
  }
  private async duzeyOku(): Promise<boolean> {
    const no = this.secim.giris, h = this.duzeyHedefi(), sira = this.duzeySira, y = h ? await this.komut({ k: 'duzey', ...h }, DUZEY_MS) : null, yeni = (y?.tamam && y.duzey) || null;
    if (no !== this.secim.giris || sira !== this.duzeySira || JSON.stringify(yeni) === JSON.stringify(this.durum.girisDuzeyi)) return false;
    this.durum = { ...this.durum, girisDuzeyi: yeni };
    return true;
  }
  async girisDuzeyKoy(db: number): Promise<void> {
    const no = this.secim.giris, h = this.durum.girisDuzeyi && this.duzeyHedefi();
    if (!h) throw new KullaniciHatasi('duzeyYok', 'Bu mikrofonun ses ayarı buradan değişmiyor.');
    this.duzeySira++;
    const y = await this.komut({ k: 'duzey', ...h, db });
    if (!y.tamam || !y.duzey) throw new KullaniciHatasi(y.kod ?? 'duzey', y.ileti ?? 'Mikrofonun sesi değiştirilemedi.');
    if (no !== this.secim.giris) return;
    this.durum = { ...this.durum, girisDuzeyi: y.duzey };
    this.duyur();
  }
  private async yenidenAc(y: Yon): Promise<string | null> {
    const k = await this.komut({ k: y === 'giris' ? 'girisKapat' : 'cikisKapat' });
    if (k.kod === 'surecOldu') { await this.hepsiniAc(); return this.yon[y].hata; }
    return y === 'giris' ? this.girisiAc() : this.cikisiAc();
  }

  private bozukUyar(y: Yon): void {
    const ileti = this.hataMetni(y);
    if (this.yon[y].koptu && ileti) this.a.yay({ t: 'uyari', duzey: 'hata', ileti, konu: y });
  }
  private duzeySira = 0;
  private async yokla(): Promise<void> {
    if (this.yoklaniyor || !this.acikMi || this.kapaniyor || this.c || this.aygitOlayi) return;
    if (!this.haber && this.yon.giris.acik !== null && this.yon.cikis.acik !== null && ++this.tur % 2) return;
    this.haber = false;
    this.yoklaniyor = true;
    try {
      await this.sirala(async () => {
        if (!this.acikMi || this.c || this.aygitOlayi || !this.aygit || this.aygit.bitti) return;
        const degisti = await this.listele();
        if ((this.yon.giris.acik !== null && await this.duzeyOku()) || degisti) this.duyur();
        for (const y of ['cikis', 'giris'] as const) {
          const d = this.yon[y], b = this.secilen(y);
          if (this.c || this.aygitOlayi || d.aciliyor) return;
          if (degisti) d.deneme = EN_COK_DENEME;
          if (d.acik === null && b === null && (this.listeHatasi !== null ? d.hata !== this.listeHatasi : d.hata !== null && this.bozukMetinler.has(d.hata))) { d.hata = this.listeHatasi ?? this.yokMetni(y); this.duyur(); this.bozukUyar(y); }
          const geldi = d.acik === null && b !== null && (d.deneme > 0 || (this.hizmetYok[y] > 0 && Date.now() - this.hizmetYok[y] >= HIZMET_ARA_MS)), degisen = d.acik !== null && (y === 'giris' ? this.durum.giris : this.durum.cikis) === null && b !== null && b.id !== d.acik;
          if ((!geldi && !degisen) || (y === 'giris' && this.asioBekler)) continue;
          d.deneme = Math.max(0, d.deneme - 1);
          const hata = d.hata;
          if (await this.yenidenAc(y) !== null) { if (this.yon[y].hata !== hata) this.bozukUyar(y); } else this.a.yay({ t: 'uyari', duzey: 'bilgi', ileti: `${y === 'giris' ? 'Mikrofon' : 'Kulaklık'} bağlandı: ${b!.ad}` });
        }
      });
    } catch (e) { console.error('Aygıtlar yoklanamadı:', e); } finally { this.yoklaniyor = false; }
  }
  yenile(): Promise<void> {
    return this.sirala(async () => {
      this.supheliKoy(null);
      await this.listele();
      if (!this.acikMi) return this.duyur();
      let hata: string | null = null;
      for (const y of ['cikis', 'giris'] as const) if (this.yon[y].acik === null) hata = await this.yenidenAc(y) ?? hata;
      this.duyur();
      if (hata) throw new KullaniciHatasi('acilmadi', hata);
    });
  }

  girisSec(id: string | null, kip: SesKipi): Promise<void> {
    if (kip === 'asio' ? id === null || id.startsWith('sahte:') !== this.a.sahte : (kip === 'sahte') !== this.a.sahte) return Promise.reject(new KullaniciHatasi('kip', 'Bu aygıt türü bu sürümde yok.'));
    return this.aygitSec('giris', { giris: id, girisKip: kip }, 'Bu mikrofon artık bağlı değil.', 'girisAcilmadi');
  }
  girisKanal(kanallar: number[]): Promise<void> {
    return this.sirala(async () => {
      this.aygitlar = ayarKoy(this.aygitlar, ayarAnahtari(this.durum.giris === null ? this.secilen('giris')?.kip ?? this.durum.girisKip : this.durum.girisKip, this.durum.giris), { kanallar });
      this.durum = { ...this.durum, girisKanallar: kanallar };
      this.tercihYolla();
      if (!this.acikMi) return this.duyur();
      const h = await this.yenidenAc('giris');
      if (h) throw new KullaniciHatasi('girisAcilmadi', h);
    });
  }
  async surucuPaneli(): Promise<void> {
    const y = await this.aygitKomut({ k: 'panel' });
    if (!y.tamam) throw new KullaniciHatasi(y.kod ?? 'panel', y.ileti ?? 'Sürücü paneli açılamadı.');
  }
  cikisSec(id: string | null): Promise<void> {
    this.dur();
    return this.aygitSec('cikis', { cikis: id }, 'Bu kulaklık artık bağlı değil.', 'cikisAcilmadi');
  }
  private aygitSec(y: Yon, yeni: Partial<SesDurumu>, yok: string, kod: string): Promise<void> {
    const no = ++this.secim[y], { giris, cikis, girisKip } = this.durum, onceki = this.yon[y];
    this.durum = { ...this.durum, ...yeni, ...(y === 'giris' ? GIRIS_YOK : {}) };
    if (this.acikMi) this.yon[y] = bosYon(null, true);
    this.duyur();
    return this.sirala(async () => {
      if (no !== this.secim[y]) return;
      await this.listele();
      if (no !== this.secim[y]) return;
      if ((y === 'giris' ? this.durum.giris : this.durum.cikis) !== null && !this.secilen(y)) {
        this.durum = { ...this.durum, ...(y === 'giris' ? { giris, girisKip } : { cikis }) };
        if (this.acikMi && onceki.aciliyor) await this.yenidenAc(y); else { this.yon[y] = onceki; this.duyur(); }
        throw new KullaniciHatasi('aygitYok', yok);
      }
      if (y === 'giris') this.supheli = null;
      this.tercihYolla();
      if (!this.acikMi) return this.duyur();
      this.hizmetYok[y] = 0;
      const h = await this.yenidenAc(y);
      if (h && no === this.secim[y]) throw new KullaniciHatasi(kod, h);
    });
  }

  private yenidenOlurMu(): boolean {
    const t = Date.now();
    this.yenidenZamanlari = this.yenidenZamanlari.filter(x => t - x < 60000);
    this.yenidenZamanlari.push(t);
    return this.yenidenZamanlari.length <= 4;
  }
  private async aygitOldu(kod: number | null): Promise<void> {
    this.aygit = null;
    const surucu = this.asioSecili && this.yuklenen === this.durum.giris && kod !== null && (kod === SURUCU_DONDU || kod >>> 0 >= COKME_KODU);
    if (surucu) this.supheliKoy(this.durum.giris);
    for (const b of this.bekleyenler) b.c(null);
    this.bekleyenler.clear();
    this.aygitOlayi?.(null);
    this.calmaBitti();
    this.yon = { giris: bosYon('Ses aygıtı yeniden başlatılıyor.'), cikis: bosYon() };
    this.duyur();
    if (!this.acikMi || this.kapaniyor) return;
    if (!this.yenidenOlurMu()) {
      this.yon = { giris: bosYon('Ses aygıtı arka arkaya durdu. Mikrofonu çıkarıp tak ya da başka bir aygıt seç.'), cikis: bosYon() };
      this.duyur(); this.a.yay({ t: 'uyari', duzey: 'hata', ileti: this.durum.hata!, konu: 'aygit' });
      return;
    }
    this.a.yay(surucu ? { t: 'uyari', duzey: 'hata', ileti: 'ASIO sürücüsü durdu. Kayıtların duruyor. Yeniden dene ya da mikrofonu Windows ile aç.', konu: 'giris' } : { t: 'uyari', duzey: 'uyari', ileti: 'Ses aygıtı süreci durdu, yeniden başlatıldı. Kayıtların duruyor.' });
    await this.sirala(async () => { if (this.acikMi && (!this.aygit || this.aygit.bitti || this.kurulan !== this.aygit)) await this.hepsiniAc(); });
  }
  private motorBaslat(): void {
    if (this.motor) return;
    const m = utilityProcess.fork(this.a.motorYolu, [this.efektKapali ? '' : this.a.efektYolu], { serviceName: 'Resona ses motoru', stdio: 'inherit' });
    this.motor = m;
    let acildi = false;
    this.motorHazir = new Promise(c => {
      m.on('message', (o: MotorOlay) => { if (o.t === 'hazir') { acildi = true; this.efektler = o.efektler; this.a.yay({ t: 'efektler', ...o.efektler }); c(); } else if (this.motor === m) this.motorOlayi(o); });
      m.once('exit', kod => { c(); if (this.motor === m) void this.motorOldu(kod, acildi); });
    });
  }
  private async motorOldu(kod: number, acildi: boolean): Promise<void> {
    this.motor = null;
    const zincirli = zincirVar(this.goruntu) || [...this.aktarmalar.values()].some(a => a.zincirli), simdi = Date.now(), kapat = !this.efektKapali && efektKapanir({ kod, acildi, zincirli, onceki: simdi - this.zincirliOlum });
    if (zincirli) this.zincirliOlum = simdi;
    if (kapat) this.efektKapali = true;
    this.aktarmalariBirak('Ses motoru durdu, WAV yazılamadı. Bir daha dene.');
    const kayitta = this.c?.kayit;
    if (!kayitta) this.dur();
    if (!this.acikMi || this.kapaniyor) return;
    if (!this.yenidenOlurMu()) { this.a.yay({ t: 'uyari', duzey: 'hata', ileti: 'Ses motoru arka arkaya durdu. Programı kapatıp aç. Kayıtların duruyor.' }); return; }
    this.a.yay({ t: 'uyari', duzey: 'uyari', ileti: `${kayitta ? 'Eşlik sesi kesildi ama kayıt sürüyor.' : 'Ses motoru durdu, yeniden başlatıldı. Kayıtların duruyor.'}${kapat ? ' Efektler kapatıldı, sesler efektsiz çalıyor. Projeyi kapatıp açınca yeniden denenir.' : ''}` });
    await this.sirala(async () => {
      if (this.kapaniyor) return;
      this.motorBaslat();
      await this.motorHazir;
      if (this.goruntu) this.motorKomut({ t: 'goruntu', goruntu: this.goruntu });
      if (kayitta) { while (this.aygitOlayi && this.c) await bekle(200); }
      await this.aygit?.komut({ k: 'cikisKapat' });
      await this.cikisiAc();
    });
  }
  private motorKomut(k: MotorKomut): void { this.motor?.postMessage(k); }

  goruntuKoy(g: MiksGoruntusu): void { this.goruntu = g; this.motorKomut({ t: 'goruntu', goruntu: g }); }

  cal(konum: number, dongu: [number, number] | null, sonu: number | null, ufukMs?: number): Promise<number> {
    const dg = dongu && konum < dongu[1] && dongu[1] - dongu[0] >= this.oran / 20 ? dongu : null;
    return this.baslat({ konum, dongu: dg, sonu: dg ? null : sonu, kayit: ufukMs !== undefined }, nesil => ({ t: 'cal', nesil, konum, ufukMs: ufukMs ?? (this.oran >= 176400 ? 80 : 40), dongu: dg }));
  }
  sar(konum: number, hiz: number, sonu: number): Promise<number> { return this.baslat({ konum, sonu, hiz }, nesil => ({ t: 'sarma', nesil, konum, hiz })); }
  get tariyor(): boolean { return this.c?.tarama ?? false; }
  async tara(konum: number, once: number): Promise<void> {
    if (this.c && !this.c.tarama) return;
    if (this.taramaBitis) clearTimeout(this.taramaBitis);
    this.taramaBitis = setTimeout(() => { if (this.c?.tarama) this.dur(); }, TARAMA_BOS_MS);
    this.taranan = { konum, hazir: this.c !== null && this.taranan.hazir };
    if (this.taranan.hazir) this.motorKomut({ t: 'tara', nesil: this.c!.nesil, konum, once });
    else if (!this.c) await this.baslat({ konum: 0, tarama: true }, nesil => { this.taranan.hazir = true; return { t: 'tara', nesil, konum: this.taranan.konum, once }; });
  }
  private async baslat(ek: Partial<Calma> & { konum: number }, komut: (nesil: number) => MotorKomut): Promise<number> {
    const s = this.aygit;
    if (!s || !this.motor) throw new KullaniciHatasi('sesYok', this.durum.hata ?? 'Ses aygıtı hazır değil.');
    const ck = this.yon.cikis;
    if (ck.acik === null) throw ck.aciliyor && !ck.hata ? new KullaniciHatasi('aciliyor', 'Kulaklık açılıyor, birazdan yeniden dene.') : new KullaniciHatasi('cikisYok', this.hataMetni('cikis') ?? 'Ses çıkışı açık değil.');
    const nesil = ++this.nesil;
    this.c = { nesil, dongu: null, sonu: null, duyulan: ek.konum, basladi: false, kayit: false, aclik: 0, hiz: 1, tarama: false, ...ek };
    this.motorKomut({ t: 'dur' });
    const y = await s.komut({ k: 'cal', nesil, konum: ek.konum });
    if (this.c?.nesil !== nesil) return nesil;
    if (!y.tamam) { this.calmaBitti(); throw new KullaniciHatasi(y.kod ?? 'cal', y.ileti ?? 'Çalma başlatılamadı.'); }
    this.motorKomut(komut(nesil));
    return nesil;
  }
  dur(): void {
    if (!this.c) return;
    this.nesil++;
    void this.aygit?.komut({ k: 'dur' });
    this.motorKomut({ t: 'dur' });
    this.calmaBitti();
  }
  private calmaBitti(): void {
    const c = this.c;
    if (!c) return;
    this.c = null;
    if (c.tarama) return;
    if (c.aclik) console.error(`Çalarken ${c.aclik} kare ses yetişmedi.`);
    this.a.yay({ t: 'saat', caliyor: false, konum: Math.round(c.duyulan), anMs: performance.timeOrigin + performance.now() });
    this.calmaBittiOlayi?.();
  }

  olayBekle(uyar: (o: AygitOlay) => boolean, ms: number): Promise<AygitOlay | null> {
    return new Promise(c => {
      const b = { uyar, c: (o: AygitOlay | null) => { clearTimeout(z); this.bekleyenler.delete(b); c(o); } };
      const z = setTimeout(() => b.c(null), ms);
      this.bekleyenler.add(b);
    });
  }
  aygitKomut(k: Parameters<AygitSureci['komut']>[0]): Promise<Yanit> {
    return this.aygit ? this.aygit.komut(k) : Promise.resolve({ t: 'yanit', no: 0, tamam: false, kod: 'surecOldu', ileti: 'Ses aygıtı hazır değil.' });
  }

  private gelen(o: AygitOlay): void {
    for (const b of [...this.bekleyenler]) if (b.uyar(o)) b.c(o);
    this.aygitOlayi?.(o);
    switch (o.t) {
      case 'olcer': this.a.yay({ t: 'olcer', tepe: o.tepe, rms: o.rms, kirpma: o.kirpma }); break;
      case 'saat': {
        const c = this.c;
        if (!c || o.nesil !== c.nesil) break;
        c.basladi = true; c.aclik = o.aclik;
        if (c.tarama) break;
        if (c.hiz !== 1) {
          c.duyulan = Math.max(0, Math.min(c.sonu ?? Infinity, c.konum + (Math.max(c.konum, o.duyulan) - c.konum) * c.hiz));
          this.a.yay({ t: 'saat', caliyor: true, konum: c.duyulan, anMs: qpcEpoch(o.qpc) + Math.max(0, c.konum - o.duyulan) * 1000 / this.oran, hiz: c.hiz });
          if (c.hiz < 0 ? c.duyulan <= 0 : c.sonu !== null && c.duyulan >= c.sonu) this.dur();
          break;
        }
        c.duyulan = c.dongu && o.duyulan >= c.dongu[1] ? c.dongu[0] + (o.duyulan - c.dongu[0]) % (c.dongu[1] - c.dongu[0]) : Math.max(c.konum, o.duyulan);
        this.a.yay({ t: 'saat', caliyor: true, konum: c.duyulan, anMs: qpcEpoch(o.qpc) + Math.max(0, c.konum - o.duyulan) * 1000 / this.oran });
        if (c.sonu !== null && c.duyulan >= c.sonu) this.dur();
        break;
      }
      case 'koptu': {
        const asio = o.yon === 'giris' && this.asioSecili, hizmet = o.kod === 'sesHizmeti', ileti = hizmet ? o.ileti : asio ? o.ileti || 'ASIO sürücüsünden ses gelmiyor.' : o.yon === 'cikis' ? 'Kulaklık bağlantısı koptu. Takınca kendiliğinden bağlanır.' : 'Mikrofon bağlantısı koptu. Takınca kendiliğinden bağlanır.';
        if (o.yon === 'cikis') this.dur(); else this.durum = { ...this.durum, ...GIRIS_YOK, windowsOner: asio };
        if (!this.yon[o.yon].aciliyor) this.yon[o.yon] = { ...bosYon(ileti), koptu: true, deneme: EN_COK_DENEME };
        this.hizmetYok[o.yon] = 0; this.hizmetKoy(o.yon, o);
        this.duyur();
        this.a.yay({ t: 'uyari', duzey: 'hata', ileti, konu: o.yon });
        void this.sirala(async () => { if (await this.listele()) this.duyur(); });
        break;
      }
      case 'girisBilgi': this.durum = { ...this.durum, asio: o.asio, aygitOrani: o.asio.aygitOrani }; this.boyuHatirla(o.asio); this.duyur(); break;
      case 'aygitDegisti': this.haber = true; void this.yokla(); break;
      case 'uyari': this.a.yay({ t: 'uyari', duzey: o.kod === 'diskHatasi' ? 'hata' : 'uyari', ileti: o.ileti }); break;
    }
  }

  private motorOlayi(o: MotorOlay): void {
    switch (o.t) {
      case 'olcer': this.a.yay({ t: 'miksOlcer', izler: o.izler, ana: o.ana, ...(o.kisma ? { kisma: o.kisma } : {}) }); break;
      case 'eksik': console.error(`Motor yetişemedi: ${o.neden}, konum ${o.konum}, ${o.kare} kare`); break;
      case 'aktarIlerleme': this.aktarmalar.get(o.is)?.ilerle(o.oran); break;
      case 'aktarBitti': { const a = this.aktarmalar.get(o.is); this.aktarmalar.delete(o.is); a?.c(o); break; }
      case 'hata': console.error(`Motor: ${o.kod}: ${o.ileti}`); if (o.kod === 'kaynak' || (o.kod === 'efekt' && !this.efektKapali)) this.a.yay({ t: 'uyari', duzey: 'uyari', ileti: o.ileti }); break;
    }
  }

  private yazdir(k: Extract<MotorKomut, { t: 'aktar' | 'ayir' }>, a: Omit<Aktarma, 'c' | 'zincirli'>, iptal: AbortSignal | undefined): Promise<AktarSonucu> {
    if (!this.motor) return Promise.resolve({ t: 'aktarBitti', is: k.is, tamam: false, ileti: 'Ses motoru çalışmıyor.' });
    return new Promise(c => {
      const dur = (): void => { if (this.aktarmalar.has(k.is)) this.motorKomut({ t: 'aktarVazgec', is: k.is }); };
      this.aktarmalar.set(k.is, { ...a, zincirli: zincirVar(k.goruntu), c });
      void this.motorHazir.then(() => { if (this.aktarmalar.has(k.is)) this.motorKomut(k); });
      iptal?.addEventListener('abort', dur, { once: true });
      if (iptal?.aborted) dur();
    });
  }
  aktar(is: string, yol: string, bit: 16 | 24 | 32, bas: number, son: number, ilerle: (oran: number) => void, iptal?: AbortSignal, ek: { kuyruk?: 'uzat' | 'sondur'; youtube?: number } = {}): Promise<AktarSonucu> {
    if (!this.goruntu) return Promise.resolve({ t: 'aktarBitti', is, tamam: false, ileti: 'Aktarılacak proje yok.' });
    return this.yazdir({ t: 'aktar', is, goruntu: this.goruntu, yol, bit, bas, son, ...ek }, { ilerle, yol, eskiler: new Set(yarimlar(yol)) }, iptal);
  }
  ayir(k: Omit<Extract<MotorKomut, { t: 'ayir' }>, 't'>, ilerle: (oran: number) => void, iptal?: AbortSignal): Promise<AktarSonucu> {
    return this.yazdir({ t: 'ayir', ...k }, { ilerle, yol: k.klasor, eskiler: new Set(), temizle: () => ayirTemizle(k.klasor, k.dosyalar.map(d => d.ad)) }, iptal);
  }
  get pidler(): { aygit: number | undefined; motor: number | undefined } { return { aygit: this.aygit?.pid, motor: this.motor?.pid }; }
}

function yarimlar(yol: string): string[] {
  const ad = path.basename(yol), k = path.dirname(yol);
  try { return fs.readdirSync(k).filter(a => a.startsWith(`.${ad}.`) && /^[0-9a-f]{8}\.yarim$/.test(a.slice(ad.length + 2))).map(a => path.join(k, a)); } catch { return []; }
}
