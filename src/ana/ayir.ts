import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AktarSonu, AyirAyari, KopruOlay } from '../ortak/sozlesme.ts';
import { ayirBoyu, ayirDosyalari, ayirGoruntusu, ayirKlasorAdi, SINIRSIZ_IZ } from '../cekirdek/ayir.ts';
import { eskiYarimlariSil } from '../motor/ayir.ts';
import { anaSinirlayici } from '../cekirdek/miks.ts';
import { yankiNotu } from './aktarNotu.ts';
import { KullaniciHatasi } from './ipc.ts';
import type { Oturum } from './oturum.ts';
import type { Ses } from './ses.ts';

const PAY_BAYT = 50e6, EN_UZUN_YOL = 240;
export const icindeMi = (kok: string, yol: string): boolean => { const g = path.relative(kok, yol); return g === '' || (!g.startsWith('..') && !path.isAbsolute(g)); };

export class Ayirici {
  private ses: Ses; private yay: (o: KopruOlay) => void;
  private ust: { proje: string; yol: string } | null = null; private sonKlasor: string | null = null;
  constructor(ses: Ses, yay: (o: KopruOlay) => void) { this.ses = ses; this.yay = yay; }

  yeri(o: Oturum): string { return this.ust?.proje === o.klasor ? this.ust.yol : o.klasor; }
  yerAdi(o: Oturum): string { const y = this.yeri(o); return y === o.klasor ? 'Projenin klasörü' : path.basename(y) || y; }
  yerKoy(o: Oturum, yol: string): void {
    if (icindeMi(path.join(o.klasor, 'medya'), yol)) throw new KullaniciHatasi('hedef', 'Projenin medya klasörüne yazılamaz. Başka bir klasör seç.');
    this.ust = { proje: o.klasor, yol };
  }
  gosterilecek(klasor: string): void { this.sonKlasor = klasor; }
  get klasor(): string | null { return this.sonKlasor && fs.existsSync(this.sonKlasor) ? this.sonKlasor : null; }

  async hazirla(o: Oturum, a: AyirAyari, uzunluk: number, iptal: AbortSignal): Promise<() => Promise<AktarSonu>> {
    const p = o.proje, g = ayirGoruntusu(p, a.islenmis, o.depo.yolCoz), dosyalar = ayirDosyalari(p, g, a.izler, a.islenmis), ust = this.yeri(o);
    if (!dosyalar.length) throw new KullaniciHatasi('bos', 'Ayrılacak iz seçilmedi.');
    if (!(uzunluk > 0)) throw new KullaniciHatasi('bos', 'Çizelgede henüz ses yok.');
    let d: fs.StatsFs;
    try { d = await fs.promises.statfs(ust); } catch { this.ust = null; throw new KullaniciHatasi('hedef', 'Seçtiğin klasör yerinde değil. Yeniden seç.'); }
    if (d.bavail * d.bsize < ayirBoyu(dosyalar, uzunluk + (a.islenmis && g.izler.some(z => z.zincir.length) ? 20 * p.oran : 0), a.bit) + PAY_BAYT) throw new KullaniciHatasi('yerYok', 'İzler için diskte yeterli yer yok.');
    eskiYarimlariSil(ust, ayirKlasorAdi(p, () => false));
    const klasorAdi = ayirKlasorAdi(p, ad => fs.existsSync(path.join(ust, ad))), klasor = path.join(ust, klasorAdi);
    if (Math.max(...dosyalar.map(x => path.join(klasor, x.ad).length)) > EN_UZUN_YOL) throw new KullaniciHatasi('uzunYol', 'Klasörün yolu çok uzun. Daha kısa yollu bir klasör seç.');
    const toplam = dosyalar.length, ad = (iz: number): string => `“${p.izler[iz]!.ad}”`, ilerle = (oran: number): void => this.yay({ t: 'aktar', oran, bitti: false, dosya: Math.min(toplam, Math.floor(oran * toplam) + 1), toplam });
    return async () => {
      ilerle(0);
      const s = await this.ses.ayir({ is: randomUUID(), goruntu: g, klasor, dosyalar, bit: a.bit, islenmis: a.islenmis, son: uzunluk }, ilerle, iptal);
      if (s.kod === 'vazgecildi') return { vazgecildi: true };
      if (!s.tamam) return { ileti: s.ileti ?? 'İzler yazılamadı.' };
      this.sonKlasor = klasor;
      const l = s.kirpilanlar ?? [];
      return { klasorAdi, toplam, notlar: [...(a.islenmis && anaSinirlayici(p)?.acik ? [SINIRSIZ_IZ] : []), ...(l.length ? [`${l.length === 1 ? `${ad(l[0]!)} izi` : `${l.length} iz (${l.slice(0, 3).map(ad).join(', ')}${l.length > 3 ? '…' : ''})`} tavanı aştı ve kırpıldı. 32 bit seçip yeniden ayır.`] : []), ...(s.kuyruk ? [yankiNotu(s.kuyruk, p.oran)] : []), ...s.uyarilar ?? []] };
    };
  }
}
