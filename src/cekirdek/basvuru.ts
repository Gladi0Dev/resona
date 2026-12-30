import type { Kimlik, Medya, Proje } from '../ortak/proje.ts';
import type { BasvuruVerisi, Islem } from '../ortak/sozlesme.ts';

const KIMLIK = /[0-9a-f-]{36}/g, KIMLIK_BOY = 36;
function kimlikleriTopla(x: unknown, s: Set<string>): void {
  if (typeof x === 'string') { if (x.length === KIMLIK_BOY) { KIMLIK.lastIndex = 0; if (KIMLIK.test(x)) s.add(x); } else if (x.length > KIMLIK_BOY) for (const k of x.match(KIMLIK) ?? []) s.add(k); return; }
  if (typeof x !== 'object' || x === null) return;
  if (Array.isArray(x)) { for (const y of x) kimlikleriTopla(y, s); return; }
  for (const ad in x) { if (ad.length >= KIMLIK_BOY) kimlikleriTopla(ad, s); kimlikleriTopla((x as Record<string, unknown>)[ad], s); }
}

export class Basvurular {
  readonly veri: BasvuruVerisi;
  constructor(veri: BasvuruVerisi = { kokler: new Set(), baglar: new Map(), medya: new Map() }) { this.veri = veri; }
  get medya(): ReadonlyMap<Kimlik, Medya> { return this.veri.medya; }
  private tani(m: Medya): void { const v = this.veri.medya.get(m.id); if (!v || silinebilir(v)) this.veri.medya.set(m.id, m); }
  private bagla(id: string, x: unknown): void { let s = this.veri.baglar.get(id); if (!s) this.veri.baglar.set(id, s = new Set()); kimlikleriTopla(x, s); s.delete(id); }
  private kok(x: unknown): void { kimlikleriTopla(x, this.veri.kokler); }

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
    const s = new Set(this.veri.kokler), l = [...s];
    for (let x = l.pop(); x !== undefined; x = l.pop()) for (const y of this.veri.baglar.get(x) ?? []) if (!s.has(y)) { s.add(y); l.push(y); }
    return s;
  }
}
export const islenmisYolu = (id: Kimlik): string => `medya/islenmis/${id}.wav`;
export const silinebilir = (m: Medya): boolean => m.tur === 'islenmis' && m.uretim?.islem === 'guzellestir' && m.konum.tur === 'proje' && m.konum.yol === islenmisYolu(m.id);
