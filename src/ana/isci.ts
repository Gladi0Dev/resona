import { utilityProcess, type UtilityProcess } from 'electron';
import type { BasvuruVerisi, IsciKomut, IsciOlay, IslenmisDosya, SesCozumu } from '../ortak/sozlesme.ts';
import { KullaniciHatasi } from './ipc.ts';

const EN_COK_IS = 2, BOS_MS = 30_000, IPTAL_MS = 5_000;
type Is = Exclude<IsciKomut, { t: 'iptal' }>;
type Sonuc = SesCozumu | IslenmisDosya | BasvuruVerisi | number | null;
interface Bekleyen { c(s: Sonuc): void; r(h: Error): void; ilerle(oran: number): void }
export const vazgecildi = (): KullaniciHatasi => new KullaniciHatasi('vazgecildi', 'Vazgeçildi.');

const hazirOl = (hazir: Promise<string | null>, iptal: AbortSignal): Promise<string | null> => new Promise((c, r) => { const birak = (): void => r(vazgecildi()); iptal.addEventListener('abort', birak, { once: true }); void hazir.then(h => { iptal.removeEventListener('abort', birak); c(h); }); });

export class IsciSureci {
  private yol: string; private efektYolu: string; private s: UtilityProcess | null = null; private hazir: Promise<string | null> = Promise.resolve(null);
  private bekleyen = new Map<string, Bekleyen>(); private suren = 0; private sira: (() => void)[] = []; private bos: NodeJS.Timeout | null = null;
  constructor(yol: string, efektYolu: string) { this.yol = yol; this.efektYolu = efektYolu; }

  get pid(): number | undefined { return this.s?.pid; }
  private baslat(): void {
    if (this.s) return;
    const s = utilityProcess.fork(this.yol, [this.efektYolu], { serviceName: 'Resona ses işçisi', stdio: 'inherit' });
    this.s = s;
    this.hazir = new Promise(c => {
      s.on('message', (o: IsciOlay) => {
        if (o.t === 'hazir') return c(o.efektler.hata);
        const b = this.bekleyen.get(o.is);
        if (!b) return;
        if (o.t === 'ilerleme') return b.ilerle(o.oran);
        this.bekleyen.delete(o.is);
        if (o.t === 'hata') b.r(o.kod === 'iptal' ? vazgecildi() : Object.assign(new Error(o.ileti), { code: o.kod })); else b.c(o.t === 'islendi' ? o.dosya : o.t === 'olculdu' ? o.lufs : o.t === 'tarandi' ? o.veri : o.cozum);
      });
      s.once('exit', () => { c(null); this.oldu(s); });
    });
  }
  private oldu(s: UtilityProcess): void {
    if (this.s !== s) return;
    this.s = null;
    const l = [...this.bekleyen.values()];
    this.bekleyen.clear();
    for (const b of l) b.r(new KullaniciHatasi('isciDurdu', 'Ses işleme durdu. Kayıtların duruyor, bir daha dene.'));
  }
  private async yer(): Promise<void> { if (this.suren < EN_COK_IS) { this.suren++; return; } await new Promise<void>(c => this.sira.push(c)); }
  private birak(): void { const c = this.sira.shift(); if (c) c(); else if (!--this.suren) this.bos = setTimeout(() => this.kapat(), BOS_MS); }

  calistir(k: Extract<Is, { t: 'cozumle' }>, iptal: AbortSignal, ilerle: (oran: number) => void): Promise<SesCozumu>;
  calistir(k: Extract<Is, { t: 'isle' }>, iptal: AbortSignal, ilerle: (oran: number) => void): Promise<IslenmisDosya>;
  calistir(k: Extract<Is, { t: 'olc' }>, iptal: AbortSignal, ilerle: (oran: number) => void): Promise<number | null>;
  calistir(k: Extract<Is, { t: 'tara' }>, iptal: AbortSignal, ilerle: (oran: number) => void): Promise<BasvuruVerisi | null>;
  async calistir(k: Is, iptal: AbortSignal, ilerle: (oran: number) => void): Promise<Sonuc> {
    await this.yer();
    if (this.bos) { clearTimeout(this.bos); this.bos = null; }
    let sure: NodeJS.Timeout | null = null;
    const dur = (): void => { this.s?.postMessage({ t: 'iptal', is: k.is } satisfies IsciKomut); const s = this.s; sure = setTimeout(() => { if (this.bekleyen.has(k.is)) s?.kill(); }, IPTAL_MS); };
    try {
      if (iptal.aborted) throw vazgecildi();
      this.baslat();
      const s = this.s!, hata = await hazirOl(this.hazir, iptal);
      if (iptal.aborted) throw vazgecildi();
      if (k.t === 'isle' && hata !== null) throw new KullaniciHatasi('efektYok', 'Efektler açılamadı, ses işlenemiyor.');
      if (this.s !== s) throw new KullaniciHatasi('isciDurdu', 'Ses işleme başlatılamadı. Kayıtların duruyor, bir daha dene.');
      return await new Promise<Sonuc>((c, r) => { this.bekleyen.set(k.is, { c, r, ilerle }); iptal.addEventListener('abort', dur, { once: true }); s.postMessage(k); });
    } finally { iptal.removeEventListener('abort', dur); if (sure) clearTimeout(sure); this.birak(); }
  }
  kapat(): void { if (this.bos) clearTimeout(this.bos); this.bos = null; const { s } = this; if (s) { s.kill(); this.oldu(s); } }
}
