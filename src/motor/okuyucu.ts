import fs from 'node:fs';
import { Sirali } from '../cekirdek/sirali.ts';
import { wavBasligiOku, ornekCoz } from '../cekirdek/wav.ts';
import type { MiksKaynagi } from '../ortak/sozlesme.ts';

export const PARCA = 32768;
const EN_COK_ACIK = 1024, AYNI_ANDA = 64;
interface Kaynak { yol: string; fd: number; kanal: number; kare: number; blok: number; veriBas: number; depo: Parameters<typeof ornekCoz>[1]; parcalar: Map<number, Float32Array>; bekleyen: Map<number, Promise<void>>; tampon: Float32Array; hata: string | null }

function oku(fd: number, hedef: Uint8Array, konum: number): Promise<number> {
  return new Promise((c, r) => fs.read(fd, hedef, 0, hedef.length, konum, (h, n) => h ? r(h) : c(n)));
}

export class Okuyucu {
  private kaynaklar = new Map<string, Kaynak>();
  private acilan = new Map<string, Promise<Kaynak>>();
  private sira = new Map<string, true>();
  private aciklar = new Map<string, Kaynak>();
  private acma = new Sirali(AYNI_ANDA);
  private bayt = 0;
  readonly enCokBayt: number; readonly enCokAcik: number;
  constructor(enCokBayt = 384 * 1024 * 1024, enCokAcik = EN_COK_ACIK) { this.enCokBayt = enCokBayt; this.enCokAcik = enCokAcik; }
  get acikSayisi(): number { return this.aciklar.size; }

  private fdAl(k: Kaynak): number {
    if (k.fd < 0) k.fd = fs.openSync(k.yol, 'r');
    this.aciklar.delete(k.yol); this.aciklar.set(k.yol, k);
    if (this.aciklar.size > this.enCokAcik) for (const e of this.aciklar.values()) if (e !== k && !e.bekleyen.size) { this.fdBirak(e); if (this.aciklar.size <= this.enCokAcik) break; }
    return k.fd;
  }
  private fdBirak(k: Kaynak): void { if (k.fd >= 0) fs.closeSync(k.fd); k.fd = -1; if (this.aciklar.get(k.yol) === k) this.aciklar.delete(k.yol); }

  async ac(k: MiksKaynagi): Promise<string | null> {
    if (this.kaynaklar.has(k.yol)) return this.kaynaklar.get(k.yol)!.hata;
    let p = this.acilan.get(k.yol);
    if (!p) {
      p = this.acma.calistir(async () => {
        const bos: Kaynak = { yol: k.yol, fd: -1, kanal: k.kanal, kare: 0, blok: 1, veriBas: 0, depo: 'f32', parcalar: new Map(), bekleyen: new Map(), tampon: new Float32Array(0), hata: null };
        let fd = -1;
        try {
          fd = await new Promise<number>((c, r) => fs.open(k.yol, 'r', (h, n) => h ? r(h) : c(n)));
          const boy = await new Promise<number>((c, r) => fs.fstat(fd, (h, s) => h ? r(h) : c(s.size)));
          const b = await wavBasligiOku(async (konum, n) => {
            const t = new Uint8Array(Math.max(0, Math.min(n, boy - konum)));
            const o = t.length ? await oku(fd, t, konum) : 0;
            return t.subarray(0, o);
          }, boy);
          if (b.kanal !== k.kanal || b.oran !== k.oran) throw new Error('Dosya, projedeki kaydıyla uyuşmuyor.');
          return { ...bos, fd, kanal: b.kanal, kare: b.kare, blok: b.blok, veriBas: b.veriBas, depo: b.depo };
        } catch (e) {
          if (fd >= 0) fs.closeSync(fd);
          return { ...bos, hata: e instanceof Error ? e.message : String(e) };
        }
      });
      this.acilan.set(k.yol, p);
    }
    const kay = await p;
    this.acilan.delete(k.yol);
    if (!this.kaynaklar.has(k.yol)) { this.kaynaklar.set(k.yol, kay); if (!kay.hata) this.fdAl(kay); }
    return kay.hata;
  }

  kareSayisi(yol: string): number { return this.kaynaklar.get(yol)?.kare ?? 0; }

  birak(tutulacak: Set<string>): void {
    for (const [yol, k] of this.kaynaklar) {
      if (tutulacak.has(yol) || k.bekleyen.size) continue;
      for (const [i, p] of k.parcalar) { this.bayt -= p.byteLength; this.sira.delete(`${yol}|${i}`); }
      this.fdBirak(k);
      this.kaynaklar.delete(yol);
    }
  }

  private coz(k: Kaynak, ham: Uint8Array): Float32Array {
    const kare = Math.floor(ham.length / k.blok), f = new Float32Array(kare * k.kanal);
    ornekCoz(ham.subarray(0, kare * k.blok), k.depo, k.kanal, f);
    return f;
  }

  private koy(k: Kaynak, i: number, p: Float32Array): void {
    if (k.parcalar.has(i)) return;
    k.parcalar.set(i, p); this.sira.set(`${k.yol}|${i}`, true); this.bayt += p.byteLength;
    while (this.bayt > this.enCokBayt && this.sira.size > 1) {
      const ad = this.sira.keys().next().value!, b = ad.lastIndexOf('|');
      this.sira.delete(ad);
      const e = this.kaynaklar.get(ad.slice(0, b)), n = Number(ad.slice(b + 1)), eski = e?.parcalar.get(n);
      if (eski) { this.bayt -= eski.byteLength; e!.parcalar.delete(n); }
    }
  }

  private parca(k: Kaynak, i: number): Float32Array | undefined {
    const p = k.parcalar.get(i);
    if (p) { const ad = `${k.yol}|${i}`; this.sira.delete(ad); this.sira.set(ad, true); }
    return p;
  }

  onOku(yol: string, bas: number, son: number): Promise<void> | null {
    const k = this.kaynaklar.get(yol);
    if (!k || k.hata) return null;
    const isler: Promise<void>[] = [];
    for (let i = Math.floor(Math.max(0, bas) / PARCA); i * PARCA < Math.min(son, k.kare); i++) {
      if (this.parca(k, i)) continue;
      let b = k.bekleyen.get(i);
      if (!b) {
        const ham = new Uint8Array(Math.min(PARCA, k.kare - i * PARCA) * k.blok);
        let fd: number;
        try { fd = this.fdAl(k); } catch (h) { k.hata = (h as Error).message; return null; }
        b = oku(fd, ham, k.veriBas + i * PARCA * k.blok).then(n => { this.koy(k, i, this.coz(k, ham.subarray(0, n))); }, h => { k.hata = h.message; })
          .finally(() => { k.bekleyen.delete(i); });
        k.bekleyen.set(i, b);
      }
      isler.push(b);
    }
    return isler.length ? Promise.all(isler).then(() => {}) : null;
  }

  al(yol: string, bas: number, kare: number, bekle: boolean): Float32Array | null {
    const k = this.kaynaklar.get(yol);
    if (!k || k.hata) return null;
    const kanal = k.kanal, son = bas + kare;
    const ilkP = Math.floor(bas / PARCA);
    if (bas >= 0 && son <= k.kare && ilkP === Math.floor((son - 1) / PARCA)) {
      const p = this.parca(k, ilkP) ?? (bekle ? this.hemen(k, ilkP) : undefined);
      if (!p) return null;
      const a = (bas - ilkP * PARCA) * kanal;
      if (p.length >= a + kare * kanal) return p.subarray(a, a + kare * kanal);
    }
    if (k.tampon.length < kare * kanal) k.tampon = new Float32Array(kare * kanal);
    const t = k.tampon;
    t.fill(0, 0, kare * kanal);
    for (let x = Math.max(0, bas); x < Math.min(son, k.kare);) {
      const i = Math.floor(x / PARCA), p = this.parca(k, i) ?? (bekle ? this.hemen(k, i) : undefined);
      if (!p) return null;
      const n = Math.min(son, k.kare, (i + 1) * PARCA) - x, a = (x - i * PARCA) * kanal;
      t.set(p.subarray(a, a + n * kanal), (x - bas) * kanal);
      x += n;
    }
    return t;
  }

  private hemen(k: Kaynak, i: number): Float32Array {
    const ham = new Uint8Array(Math.min(PARCA, k.kare - i * PARCA) * k.blok);
    const fd = this.fdAl(k);
    let n = 0;
    while (n < ham.length) { const o = fs.readSync(fd, ham, n, ham.length - n, k.veriBas + i * PARCA * k.blok + n); if (!o) break; n += o; }
    if (n < ham.length) throw new Error(`Ses dosyası beklenenden kısa: ${k.yol}`);
    const p = this.coz(k, ham);
    this.koy(k, i, p);
    return p;
  }

  kapat(): void { this.birak(new Set()); for (const k of this.kaynaklar.values()) this.fdBirak(k); this.kaynaklar.clear(); }
}
