import type { EfektGecisi, EfektListesi, EfektParametresi, ZincirDugumu } from '../ortak/sozlesme.ts';

export type { EfektGecisi, EfektParametresi, ZincirDugumu };
export interface EfektTanimi { kimlik: string; ad: string; grup: string; kaynak: string; lisans: string; yetenek: Set<EfektGecisi>; parametreler: EfektParametresi[] }
export interface EfektOlcumu { azaltmaDb: number; hedefDb: number; girisDb: number; cikisDb: number }
export interface ParcaIstegi { efekt: string; ayar?: Record<string, number>; oran: number; kanallar: Float32Array[]; bas?: number; son?: number; profil?: Uint8Array }
export interface ParcaSonucu { kanallar: Float32Array[]; araliklar: { bas: number; son: number; etiket: string }[]; olcumler: Record<string, number>; uyari: number }
export interface ParcaSecenegi { ilerleme?: (oran: number) => void; iptal?: AbortSignal }

export const UYARI_GECIKME = 4;
const YETENEKLER: EfektGecisi[] = ['canli', 'parca', 'ogrenir', 'cozumler', 'boyDegistirir', 'denetimKanali'];
const TURLER = ['sayi', 'tam', 'acKapa', 'secim'] as const;
const SURUM = 2;

interface Ham {
  surum(): number;
  liste(): (Omit<EfektTanimi, 'yetenek' | 'parametreler'> & { yetenek: number; parametreler: (Omit<EfektParametresi, 'tur' | 'duzeltme'> & { tur: number; duzeltme: number })[] })[];
  zincirOlustur(kimlikler: string[], degerler: Float64Array[], etkin: Uint8Array, oran: number, kanal: number, encokKare: number, karisim: Float64Array): number;
  zincirSil(no: number): void;
  zincirAyarla(no: number, dugum: number, sira: number, deger: number): number;
  zincirAyarlaToplu(no: number, dugum: number, degerler: Float64Array): number;
  zincirEtkin(no: number, dugum: number, etkin: number): number;
  zincirKarisim(no: number, dugum: number, karisim: number): number;
  zincirBakim(no: number): number;
  zincirSifirla(no: number): number;
  zincirGecikme(no: number): number;
  zincirKuyruk(no: number): number;
  zincirIsle(no: number, giris: Float32Array, denetim: Float32Array | null, cikis: Float32Array, kare: number): number;
  zincirOlcer(no: number, dugum: number, hedef: Float32Array): number;
  parca(kimlik: string, degerler: Float64Array, oran: number, kanallar: Float32Array[], bas: number, son: number, profil: Uint8Array | null, ogren: number): { is: number; soz: Promise<unknown> };
  ilerleme(is: number): number;
  iptal(is: number): void;
}

export class Zincir {
  readonly gecikme: number;
  readonly kanal: number;
  private ham: Ham;
  private no: number;
  private olcum = new Float32Array(4);

  constructor(ham: Ham, no: number, kanal: number) {
    this.ham = ham; this.no = no; this.kanal = kanal; this.gecikme = ham.zincirGecikme(no);
  }

  get kuyruk(): number { return this.ham.zincirKuyruk(this.no); }
  ayarla(dugum: number, sira: number, deger: number): boolean { return this.ham.zincirAyarla(this.no, dugum, sira, deger) !== UYARI_GECIKME; }
  ayarlaToplu(dugum: number, degerler: Float64Array): boolean { return this.ham.zincirAyarlaToplu(this.no, dugum, degerler) !== UYARI_GECIKME; }
  etkin(dugum: number, acik: boolean): boolean { return this.ham.zincirEtkin(this.no, dugum, acik ? 1 : 0) !== UYARI_GECIKME; }
  karisim(dugum: number, k: number): void { this.ham.zincirKarisim(this.no, dugum, k); }
  sifirla(): boolean { return this.ham.zincirSifirla(this.no) !== UYARI_GECIKME; }

  isle(giris: Float32Array, cikis: Float32Array, kare: number, denetim: Float32Array | null = null): void {
    this.ham.zincirBakim(this.no);
    this.ham.zincirIsle(this.no, giris, denetim, cikis, kare);
  }

  olcer(dugum: number): EfektOlcumu | null {
    const o = this.olcum;
    return this.ham.zincirOlcer(this.no, dugum, o) ? { azaltmaDb: o[0]!, hedefDb: o[1]!, girisDb: o[2]!, cikisDb: o[3]! } : null;
  }

  sil(): void { this.ham.zincirSil(this.no); }
}

export class Efektler {
  readonly liste: EfektTanimi[];
  private ham: Ham;
  private yer: Map<string, EfektTanimi>;

  constructor(eklentiYolu: string) {
    const m = { exports: {} as Ham };
    process.dlopen(m, eklentiYolu);
    this.ham = m.exports;
    if (this.ham.surum() !== SURUM) throw new Error(`Efekt eklentisinin sürümü ${this.ham.surum()}, beklenen ${SURUM}`);
    this.liste = this.ham.liste().map(t => ({
      ...t, yetenek: new Set(YETENEKLER.filter((_, i) => t.yetenek & (1 << i))),
      parametreler: t.parametreler.map(p => ({ ...p, tur: TURLER[p.tur]!, duzeltme: p.duzeltme !== 0 })),
    }));
    this.yer = new Map(this.liste.map(t => [t.kimlik, t]));
  }

  bul(kimlik: string): EfektTanimi | null { return this.yer.get(kimlik) ?? null; }

  tanim(kimlik: string): EfektTanimi {
    const t = this.yer.get(kimlik);
    if (!t) throw Object.assign(new Error(`Bu sürümde "${kimlik}" efekti yok`), { code: 'bulunamadi' });
    return t;
  }

  canliDenetle(dugumler: ZincirDugumu[]): void {
    for (const d of dugumler) if (!this.tanim(d.kimlik).yetenek.has('canli')) throw Object.assign(new Error(`"${this.tanim(d.kimlik).ad}" çalarken uygulanamaz`), { code: 'destek-yok' });
  }

  degerler(kimlik: string, ayar: Record<string, number> = {}): Float64Array {
    return Float64Array.from(this.tanim(kimlik).parametreler, p => {
      const v = Object.hasOwn(ayar, p.kimlik) ? ayar[p.kimlik]! : p.varsayilan;
      return Number.isFinite(v) ? v : p.varsayilan;
    });
  }

  sira(kimlik: string, parametre: string): number { return this.tanim(kimlik).parametreler.findIndex(p => p.kimlik === parametre); }

  zincir(dugumler: ZincirDugumu[], oran: number, kanal: number, encokKare = 4096): Zincir {
    const no = this.ham.zincirOlustur(dugumler.map(d => d.kimlik), dugumler.map(d => this.degerler(d.kimlik, d.ayar)), Uint8Array.from(dugumler, d => d.etkin ? 1 : 0), oran, kanal, encokKare, Float64Array.from(dugumler, d => d.karisim));
    return new Zincir(this.ham, no, kanal);
  }

  private async calistir<T>(i: ParcaIstegi, s: ParcaSecenegi, ogren: boolean): Promise<T> {
    s.iptal?.throwIfAborted();
    const boy = i.kanallar[0]?.length ?? 0;
    const { is, soz } = this.ham.parca(i.efekt, this.degerler(i.efekt, i.ayar), i.oran, i.kanallar, i.bas ?? 0, i.son ?? boy, i.profil ?? null, ogren ? 1 : 0);
    const dur = (): void => this.ham.iptal(is);
    s.iptal?.addEventListener('abort', dur, { once: true });
    const z = s.ilerleme ? setInterval(() => s.ilerleme!(this.ham.ilerleme(is)), 100) : null;
    try { return await soz as T; } finally { if (z) clearInterval(z); s.iptal?.removeEventListener('abort', dur); }
  }

  parca(i: ParcaIstegi, s: ParcaSecenegi = {}): Promise<ParcaSonucu> { return this.calistir<ParcaSonucu>(i, s, false); }
  ogren(i: ParcaIstegi, s: ParcaSecenegi = {}): Promise<Uint8Array> { return this.calistir<Uint8Array>(i, s, true); }
}

export function efektleriAc(eklentiYolu: string | undefined): { e: Efektler | null; bilgi: EfektListesi } {
  if (!eklentiYolu) return { e: null, bilgi: { liste: [], hata: 'Efektler kapalı.' } };
  try {
    const e = new Efektler(eklentiYolu);
    return { e, bilgi: { liste: e.liste.map(({ kimlik, ad, grup, yetenek, parametreler }) => ({ kimlik, ad, grup, yetenek: [...yetenek], parametreler })), hata: null } };
  } catch (h) {
    console.error('Efektler açılamadı:', h);
    return { e: null, bilgi: { liste: [], hata: 'Efektler açılamadı.' } };
  }
}
