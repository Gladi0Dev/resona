import type { Kimlik } from '../ortak/proje.ts';
import type { AygitOlay, KopruOlay } from '../ortak/sozlesme.ts';
import { kayitPlani, type Kayit, type KayitPlani } from './kayit.ts';
import type { Oturum } from './oturum.ts';
import type { Ses } from './ses.ts';

const KUYRUK_SN = 0.5;
interface Suren extends KayitPlani { o: Oturum; geriSayim: number; kalan: number }

export class Prova {
  private ses: Ses; private kayit: Kayit; private yay: (o: KopruOlay) => void;
  private s: Suren | null = null; private dinleyen: ((x: AygitOlay | null) => void) | null = null;
  constructor(ses: Ses, kayit: Kayit, yay: (o: KopruOlay) => void) { this.ses = ses; this.kayit = kayit; this.yay = yay; }

  async basla(o: Oturum, replik: Kimlik | null, konum: number, geriSayimSn: number, iz: Kimlik | null, bip: boolean, dongu: boolean, son: number): Promise<void> {
    const p = o.proje, plan = kayitPlani(p, replik, konum, geriSayimSn, iz, bip), r = p.replikler.find(x => x.id === replik);
    this.ses.dur();
    const s: Suren = { ...plan, o, geriSayim: geriSayimSn, kalan: -1 };
    this.s = s; this.kayit.prova = plan;
    this.dinleyen = x => { if (this.s === s && x?.t === 'saat') this.say(s, this.ses.duyulanKonum ?? x.duyulan); };
    this.ses.aygitOlayi = this.dinleyen;
    o.miksYolla();
    this.say(s, s.calBas);
    try { await this.ses.cal(s.calBas, dongu && r ? [s.calBas, r.cikis + Math.round(KUYRUK_SN * p.oran)] : null, Math.max(son, s.ref + p.oran)); } catch (e) { this.bitir(); throw e; }
  }
  bitir(): void {
    const s = this.s;
    if (!s) return;
    this.s = null; this.kayit.prova = null;
    if (this.ses.aygitOlayi === this.dinleyen) this.ses.aygitOlayi = null;
    this.dinleyen = null;
    s.o.miksYolla();
  }
  private say(s: Suren, duyulan: number): void {
    const oran = s.o.proje.oran, kalan = Math.min(s.geriSayim, Math.max(0, Math.ceil((s.ref - duyulan) / oran)));
    if (kalan === s.kalan) return;
    s.kalan = kalan;
    this.yay({ t: 'kayit', durum: kalan ? 'geriSayim' : 'kayitta', prova: true, replik: s.replik, iz: s.iz, kare: 0, kalanSn: kalan });
  }
}
