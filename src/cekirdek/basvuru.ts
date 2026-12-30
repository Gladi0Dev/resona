import type { Kimlik, Medya, Proje } from '../ortak/proje.ts';
import type { Islem } from '../ortak/sozlesme.ts';

const KIMLIK = /[0-9a-f-]{36}/g;
const kimlikler = (x: unknown): string[] => JSON.stringify(x ?? null).match(KIMLIK) ?? [];

export class Basvurular {
  private kokler = new Set<string>(); private baglar = new Map<string, Set<string>>();
  readonly medya = new Map<Kimlik, Medya>();
  private tani(m: Medya): void { const v = this.medya.get(m.id); if (!v || silinebilir(v)) this.medya.set(m.id, m); }
  private bagla(id: string, x: unknown): void { let s = this.baglar.get(id); if (!s) this.baglar.set(id, s = new Set()); for (const k of kimlikler(x)) if (k !== id) s.add(k); }
  private kok(x: unknown): void { for (const k of kimlikler(x)) this.kokler.add(k); }

  proje(p: Proje, artik?: unknown): void {
    const { medya, belgeler, ...kalan } = p;
    for (const m of medya) { this.tani(m); const { id: _i, konum: _k, ...x } = m; this.bagla(m.id, x); }
    for (const b of belgeler) this.bagla(b.id, b);
    this.kok(kalan); this.kok(artik);
  }
  islem(i: Pick<Islem, 'geri' | 'ileri'> & Partial<Islem>): void {
    this.kok(i.geri); this.kok(i.ileri);
    for (const x of i.kalici ?? []) {
      if (x.tablo === 'medya' && 'deger' in x && x.deger && !('alan' in x)) { const m = x.deger as unknown as Medya, { id: _i, konum: _k, ...y } = m; this.tani(m); this.bagla(m.id, y); }
      else if (x.tablo === 'belgeler' && 'deger' in x && x.deger && !('alan' in x)) this.bagla(x.id, x.deger); else this.kok(x);
    }
  }
  ulasilan(): Set<string> {
    const s = new Set(this.kokler), l = [...s];
    for (let x = l.pop(); x !== undefined; x = l.pop()) for (const y of this.baglar.get(x) ?? []) if (!s.has(y)) { s.add(y); l.push(y); }
    return s;
  }
}
export const islenmisYolu = (id: Kimlik): string => `medya/islenmis/${id}.wav`;
export const silinebilir = (m: Medya): boolean => m.tur === 'islenmis' && m.uretim?.islem === 'guzellestir' && m.konum.tur === 'proje' && m.konum.yol === islenmisYolu(m.id);
