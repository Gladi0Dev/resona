import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Json, Kimlik, Klip, Medya, Proje, SesBelgesi } from '../ortak/proje.ts';
import type { BasvuruVerisi, GuzelAyar, Karsilastirma, KopruOlay, SesCozumu, SesOnerisi, UretimParam } from '../ortak/sozlesme.ts';
import { duzeyKazanci, grupOzeti, grupYuksekligi, guzelPlani, ornekOlur, PLAN_SURUMU, sesOnerisi, type PlanGrubu } from '../cekirdek/guzelPlan.ts';
import { GUZEL_EKI, hamSes, islenmisBelge, islenmisBelgeKur, islenmisKoy, notYazilari, type GuzelNotu, type IslenmisSes } from '../cekirdek/guzellestir.ts';
import { butunMu, kiyasAraligi } from '../cekirdek/miks.ts';
import { dosyaOzeti } from '../cekirdek/wavDosya.ts';
import { KullaniciHatasi } from './ipc.ts';
import { IsciSureci, vazgecildi } from './isci.ts';
import type { Oturum } from './oturum.ts';

export interface GuzelAyari { isciYolu: string; efektYolu: string; yay(o: KopruOlay): void; kayitta(): boolean }
const COZUM_SURUMU = 3, BOGUK_DB = -6, PARLAK_DB = 6, KISMA_NOTU_DB = 1, COZUM_PAYI = 0.2, YAY_MS = 80, DUZEY_PAYI_DB = 1, ESKI_DUZEY_DB = 2, YER_PAYI = 200e6, EN_COK_KANAL = 2, ESKI_YARIM_MS = 3600_000;
const ISLENMIS = 'medya/islenmis';

interface Is { id: Kimlik; klipler: Kimlik[]; iptal: AbortController; bitti: Promise<void> }
interface Ses { medya: Medya; belgeler: Map<Kimlik, SesBelgesi>; izler: Set<Kimlik>; yol: string; grup: string }
type Cozumler = Map<Kimlik, SesCozumu>;
const param = (m: Medya | undefined): Partial<UretimParam> | null => m?.tur === 'islenmis' && m.uretim?.islem === 'guzellestir' ? m.uretim.param as unknown as Partial<UretimParam> : null;
const sesSuresi = (l: readonly Medya[]): number => Math.max(1, l.reduce((n, m) => n + m.ses!.ornekSayisi / m.ses!.oran, 0));
async function saglamMi(yol: string | null, m: Medya): Promise<boolean> { return yol !== null && m.sha256 !== null && await dosyaOzeti(yol).then(x => x.boy === m.boy && x.sha256 === m.sha256, () => false); }
async function sil(yol: string): Promise<void> { for (const y of [yol, `${yol}.yarim`]) await fs.promises.chmod(y, 0o666).then(() => fs.promises.unlink(y)).catch(() => {}); }

function gruplayici(p: Proje): (k: Klip) => string {
  const karakter = new Map(p.replikler.map(r => [r.id, r.karakter])), oyuncu = new Map(p.karakterler.map(k => [k.id, k.oyuncu?.id ?? k.id])), alim = new Map(p.alimlar.map(a => [a.belge, a.replik ? karakter.get(a.replik) : undefined])), izler = new Map(p.izler.map(z => [z.id, z.karakter]));
  return k => { const kar = (k.kaynak.tur === 'belge' ? alim.get(k.kaynak.belge) : undefined) ?? izler.get(k.iz); return kar ? oyuncu.get(kar) ?? kar : k.iz; };
}

export class Guzellestirici {
  readonly a: GuzelAyari;
  karsilastirma: Karsilastirma | null = null;
  private karsiSira = 0; private olculer = new Map<string, Promise<number | null>>(); private olculen = new Map<string, number | null>();
  private isler = new Set<Is>(); private isci: IsciSureci; private cozumler = new WeakMap<Oturum, Cozumler>();
  constructor(a: GuzelAyari) { this.a = a; this.isci = new IsciSureci(a.isciYolu, a.efektYolu); }

  async karsilastir(o: Oturum | null, k: Karsilastirma | null): Promise<void> {
    const sira = ++this.karsiSira;
    if (this.karsilastirma === null && k === null) return;
    if (o && k) await this.araliklariOlc(o, k);
    if (sira !== this.karsiSira) return;
    this.karsilastirma = k;
    o?.miksYolla();
  }
  olcu(medya: Kimlik, bas: number, son: number): number | null | undefined { return this.olculen.get(`${medya}|${bas}|${son}`); }
  private async araliklariOlc(o: Oturum, k: Karsilastirma): Promise<void> {
    const p = o.proje, istenen = new Set(k.klipler), belgeler = new Map(p.belgeler.map(b => [b.id, b])), medyalar = new Map(p.medya.map(m => [m.id, m])), isler: Promise<unknown>[] = [];
    for (const klip of p.klipler) {
      const x = istenen.has(klip.id) ? kiyasAraligi(p, klip, belgeler, medyalar) : null;
      if (!x || butunMu(x) || x.son <= x.bas) continue;
      for (const m of [x.ham, x.yeni]) {
        const anahtar = `${m.id}|${x.bas}|${x.son}`, yol = o.depo.yolCoz(m);
        let is = this.olculer.get(anahtar);
        if (!is && yol) {
          this.olculer.set(anahtar, is = this.isci.calistir({ t: 'olc', is: randomUUID(), kaynak: yol, bas: x.bas, son: x.son }, new AbortController().signal, () => {}));
          is.then(v => this.olculen.set(anahtar, v), (h: unknown) => { this.olculer.delete(anahtar); console.error('Klip ölçülemedi:', (h as NodeJS.ErrnoException).code); });
        }
        if (is) isler.push(is);
      }
    }
    await Promise.allSettled(isler);
  }
  private baslat(klipler: Kimlik[], f: (is: Is) => Promise<void>): Is {
    const is: Is = { id: randomUUID(), klipler, iptal: new AbortController(), bitti: Promise.resolve() };
    this.isler.add(is);
    is.bitti = f(is).finally(() => { this.isler.delete(is); });
    return is;
  }
  async basla(o: Oturum, klipler: Kimlik[], ayar: GuzelAyar): Promise<Kimlik> {
    o.klasorDenetle('islenmis');
    const istenen = new Set(klipler), l = o.proje.klipler.filter(k => istenen.has(k.id)).map(k => k.id);
    if (!l.length) throw new KullaniciHatasi('klipYok', 'Bu klip artık projede yok.');
    await Promise.all([...this.isler].filter(x => x.klipler.some(k => istenen.has(k))).map(x => { x.iptal.abort(vazgecildi()); return x.bitti; }));
    let son = 0, enCok = 0;
    return this.baslat(l, async is => {
      const olay = (ek: { oran: number; bitti: boolean; vazgecildi?: true; ileti?: string; notlar?: string[] }): void => this.a.yay({ t: 'guzel', is: is.id, klipler: l, ...ek });
      await new Promise(c => setImmediate(c));
      try {
        const notlar = await this.yurut(o, is, ayar, oran => { enCok = Math.max(enCok, Math.min(1, oran)); const t = performance.now(); if (t - son > YAY_MS) { son = t; olay({ oran: enCok, bitti: false }); } });
        olay({ oran: 1, bitti: true, ...(notlar.length ? { notlar } : {}) });
      } catch (h) {
        if (h instanceof KullaniciHatasi && h.kod === 'vazgecildi') return olay({ oran: 0, bitti: true, vazgecildi: true });
        if (!(h instanceof KullaniciHatasi)) console.error('Ses işlenemedi:', h);
        olay({ oran: 0, bitti: true, ileti: h instanceof KullaniciHatasi ? h.message : (h as NodeJS.ErrnoException)?.code === 'ENOSPC' ? 'Diskte yer kalmadı, ses işlenemedi. Yer açıp bir daha dene.' : 'Ses işlenemedi. Kayıtların duruyor.' });
      }
    }).id;
  }
  async dinle(o: Oturum, klipler: Kimlik[]): Promise<SesOnerisi> {
    const istenen = new Set(klipler), l = this.sesler(o, o.proje.klipler.filter(k => istenen.has(k.id)));
    if (!l.length) throw new KullaniciHatasi('klipYok', 'Dinlenecek ses bulunamadı.');
    let s: SesOnerisi | null = null, hata: unknown = null;
    await this.baslat([], async is => { try { const c = await this.coz(o, l, is.iptal.signal, () => {}); s = sesOnerisi(l.flatMap(x => c.get(x.medya.id) ?? [])); } catch (h) { hata = h; } }).bitti;
    if (hata) throw hata;
    return s!;
  }
  async vazgec(is: Kimlik | null): Promise<void> {
    await Promise.all([...this.isler].filter(x => is === null || x.id === is).map(x => { x.iptal.abort(vazgecildi()); return x.bitti; }));
  }
  get calisiyor(): boolean { return this.isler.size > 0; }
  tara(proje: string, iptal: AbortSignal): Promise<BasvuruVerisi | null> { return this.isci.calistir({ t: 'tara', is: randomUUID(), proje }, iptal, () => {}); }
  kapat(): void { this.karsiSira++; this.karsilastirma = null; this.isci.kapat(); }

  private sesler(o: Oturum, klipler: readonly Klip[]): Ses[] {
    const p = o.proje, grup = gruplayici(p), l = new Map<Kimlik, Ses>();
    for (const k of klipler) {
      const h = hamSes(p, k), yol = h && o.depo.yolCoz(h.medya);
      if (!h || !yol || h.medya.ses!.kanal > EN_COK_KANAL || !h.medya.ses!.ornekSayisi) continue;
      const s = l.get(h.medya.id);
      if (s) { s.belgeler.set(h.belge.id, h.belge); s.izler.add(k.iz); } else l.set(h.medya.id, { medya: h.medya, belgeler: new Map([[h.belge.id, h.belge]]), izler: new Set([k.iz]), yol, grup: grup(k) });
    }
    return [...l.values()];
  }

  private async coz(o: Oturum, sesler: readonly Ses[], iptal: AbortSignal, ilerle: (oran: number) => void): Promise<Cozumler> {
    let bellek = this.cozumler.get(o);
    if (!bellek) this.cozumler.set(o, bellek = new Map());
    const c = bellek, yolu = (m: Medya): string => path.join(o.klasor, 'onbellek', `${m.id}.cozum`), eksik: Ses[] = [];
    for (const s of sesler) {
      if (c.has(s.medya.id)) continue;
      try { const x = JSON.parse(await fs.promises.readFile(yolu(s.medya), 'utf8')) as { surum?: unknown; boy?: unknown; cozum?: SesCozumu }; if (x.surum === COZUM_SURUMU && x.boy === s.medya.boy && x.cozum && x.cozum.kare === s.medya.ses!.ornekSayisi && x.cozum.oran === s.medya.ses!.oran && [x.cozum.sessizlikler, x.cozum.dagilim, x.cozum.tinilar, x.cozum.sonum, x.cozum.sonumKisa, x.cozum.renk, x.cozum.renkFark].every(Array.isArray)) { c.set(s.medya.id, x.cozum); continue; } } catch { }
      eksik.push(s);
    }
    if (iptal.aborted) throw vazgecildi();
    await this.dagit(eksik, ilerle, async (s, her) => {
      try {
        const x = await this.isci.calistir({ t: 'cozumle', is: randomUUID(), kaynak: s.yol }, iptal, her);
        c.set(s.medya.id, x);
        await fs.promises.mkdir(path.dirname(yolu(s.medya)), { recursive: true }).then(() => fs.promises.writeFile(yolu(s.medya), JSON.stringify({ surum: COZUM_SURUMU, boy: s.medya.boy, cozum: x }))).catch((h: unknown) => console.error('Ses çözümlemesi saklanamadı:', (h as NodeJS.ErrnoException).code));
      } catch (h) { if (h instanceof KullaniciHatasi) throw h; console.error('Ses çözümlenemedi:', (h as NodeJS.ErrnoException).code); }
    });
    return c;
  }
  private async dagit<T extends { medya: Medya }>(l: readonly T[], ilerle: (oran: number) => void, f: (x: T, her: (oran: number) => void) => Promise<void>): Promise<void> {
    const toplam = sesSuresi(l.map(x => x.medya)), oranlar = l.map(() => 0), sure = l.map(x => x.medya.ses!.ornekSayisi / x.medya.ses!.oran);
    const y = await Promise.allSettled(l.map((x, i) => { const her = (oran: number): void => { oranlar[i] = oran; ilerle(oranlar.reduce((n, r, j) => n + r * sure[j]!, 0) / toplam); }; return f(x, her).then(() => her(1)); }));
    const hata = y.find(x => x.status === 'rejected');
    if (hata) throw hata.reason;
    ilerle(1);
  }

  private eskiDuzey(p: Proje, istenen: ReadonlySet<Kimlik>, grup: string, grubu: (k: Klip) => string): { disarida: number | null; iceride: number | null } {
    const belgeler = new Map(p.belgeler.map(b => [b.id, b])), medyalar = new Map(p.medya.map(m => [m.id, m])), s: { disarida: number | null; iceride: number | null } = { disarida: null, iceride: null };
    for (const k of p.klipler) {
      const b = islenmisBelge(k, belgeler), x = b && param(medyalar.get(b.kanallar[0]?.[0]?.medya ?? ''));
      if (x?.duzey && typeof x.duzeyDb === 'number' && grubu(k) === grup) s[istenen.has(k.id) ? 'iceride' : 'disarida'] ??= x.duzeyDb;
    }
    return s;
  }

  private async yurut(o: Oturum, is: Is, ayar: GuzelAyar, ilerle: (oran: number) => void): Promise<string[]> {
    const iptal = is.iptal.signal, p = o.proje, istenen = new Set(is.klipler), klipler = p.klipler.filter(k => istenen.has(k.id)), notlar: GuzelNotu[] = [], notEkle = (metin: string, s: Ses): void => { for (const iz of s.izler) notlar.push({ metin, iz, kayit: s.medya.id }); };
    const sesler = this.sesler(o, klipler), bakilan = new Set(sesler.flatMap(s => [...s.belgeler.keys()])), atlanan = klipler.filter(k => k.kaynak.tur !== 'belge' || !bakilan.has(k.kaynak.belge)), ekler = new Map(klipler.map(k => [k.id, JSON.stringify(k.ekler?.[GUZEL_EKI])]));
    if (!sesler.length) throw new KullaniciHatasi('sesYok', 'Bu ses işlenemiyor. Dosyası kayıp ya da ikiden çok kanallı.');
    for (const k of atlanan) notlar.push({ metin: 'Dosyası kayıp ya da ikiden çok kanallı, işlenemedi.', iz: k.iz, kayit: k.kaynak.tur === 'belge' ? k.kaynak.belge : k.id });
    const grubu = gruplayici(p), gruplar = new Set(sesler.map(s => s.grup)), bosMu = !ayar.duzey && (ayar.guc === 0 || !ayar.dertler.length);
    await this.artiklariSil(o);
    const hepsi = bosMu ? [] : this.sesler(o, p.klipler.filter(k => gruplar.has(grubu(k)))), cozumler = bosMu ? new Map<Kimlik, SesCozumu>() : await this.coz(o, [...new Map([...sesler, ...hepsi].map(s => [s.medya.id, s])).values()], iptal, x => ilerle(x * COZUM_PAYI));
    const grupBilgisi = new Map<string, PlanGrubu>();
    if (!bosMu) for (const g of gruplar) {
      const l = hepsi.filter(s => s.grup === g).flatMap(s => { const cozum = cozumler.get(s.medya.id); return cozum ? [{ kaynak: s.medya.id, cozum }] : []; }), c = l.map(x => x.cozum), lufs = grupYuksekligi(c), eski = this.eskiDuzey(p, istenen, g, grubu);
      let duzeyDb = duzeyKazanci(grupYuksekligi(c, p.panYasasi));
      if (ayar.duzey && eski.disarida !== null) { if (Math.abs(eski.disarida - duzeyDb) > ESKI_DUZEY_DB) for (const s of sesler) if (s.grup === g) notEkle('Bu oyuncunun öteki klipleri eski düzeyde. Hepsini seçip yeniden uygula.', s); duzeyDb = eski.disarida; } else if (eski.iceride !== null && Math.abs(eski.iceride - duzeyDb) < DUZEY_PAYI_DB) duzeyDb = eski.iceride;
      const ornek = l.filter(x => ornekOlur(x.cozum)).sort((a, b) => sessizligi(b.cozum) - sessizligi(a.cozum));
      grupBilgisi.set(g, { ...grupOzeti(c), lufs, duzeyDb, ornek: ornek[0] ?? null, panYasasi: p.panYasasi });
    }
    const sonucNotu = (x: { tizDb?: number | null; kismaDb?: number } | null, s: Ses): void => {
      const tiz = x?.tizDb ?? 0;
      if (tiz < BOGUK_DB) notEkle('Ses biraz boğuklaşmış olabilir. Öyle geldiyse Gücü azalt.', s); else if (tiz > PARLAK_DB) notEkle('İnce sesler ve nefes öne çıkmış olabilir. Öyle geldiyse Gücü azalt.', s);
      if ((x?.kismaDb ?? 0) > KISMA_NOTU_DB) notEkle('Geri gelen tepeler sığsın diye bu ses biraz kısıldı.', s);
    };
    interface Yapilacak { s: Ses; medya: Medya; param: UretimParam; hedef: string; ornek: string | null; ham: SesCozumu }
    const bos: Kimlik[] = [], hazir: IslenmisSes[] = [], l: Yapilacak[] = [], yeniler: string[] = [];
    const ekle = (s: Ses, medya: Medya): void => { for (const b of s.belgeler.values()) hazir.push({ hamBelge: b.id, medya, belge: p.belgeler.find(x => x.onceki === b.id && x.kanallar.every((k, i) => k.length === 1 && k[0]!.medya === medya.id && k[0]!.kaynakKanal === i && k[0]!.bas === b.kanallar[i]![0]!.bas && k[0]!.boy === b.kanallar[i]![0]!.boy)) ?? islenmisBelgeKur(b, medya) }); };
    for (const s of sesler) {
      const ham = cozumler.get(s.medya.id), g = grupBilgisi.get(s.grup);
      if (bosMu) { bos.push(...s.belgeler.keys()); continue; }
      if (!ham || !g) { notEkle('Okunamadı, ham hâliyle kaldı.', s); continue; }
      const ornekGrubu: PlanGrubu = g.ornek && (g.ornek.cozum.oran !== ham.oran || g.ornek.cozum.kanal !== ham.kanal) ? { ...g, ornek: hepsi.filter(x => x.grup === s.grup && x.medya.ses!.oran === ham.oran && x.medya.ses!.kanal === ham.kanal).flatMap(x => { const cozum = cozumler.get(x.medya.id); return cozum && ornekOlur(cozum) ? [{ kaynak: x.medya.id, cozum }] : []; })[0] ?? null } : g;
      const plan = guzelPlani(ayar, ham, ornekGrubu);
      for (const x of plan.notlar) notEkle(x, s);
      if (!plan.adimlar.length) { bos.push(...s.belgeler.keys()); continue; }
      const anahtar = JSON.stringify([plan.adimlar, plan.ornek, PLAN_SURUMU]), adaylar = p.medya.filter(m => { const x = param(m); return x !== null && m.uretim!.kaynaklar[0] === s.medya.id && JSON.stringify([x.adimlar, x.ornek, x.surum]) === anahtar; });
      let eski: Medya | null = null;
      for (const m of adaylar) if (!eski && await saglamMi(o.depo.yolCoz(m), m)) eski = m;
      if (iptal.aborted) throw vazgecildi();
      if (eski) { sonucNotu(param(eski), s); ekle(s, eski); continue; }
      const id = randomUUID(), goreli = `${ISLENMIS}/${id}.wav`, ornek = plan.ornek === null ? null : hepsi.find(x => x.medya.id === plan.ornek)!.yol;
      l.push({ s, ham, ornek, hedef: path.join(o.klasor, goreli), param: { dertler: ayar.dertler, guc: ayar.guc, duzey: ayar.duzey, duzeyDb: g.duzeyDb, lufsHam: ham.lufs, lufs: null, adimlar: plan.adimlar, surum: PLAN_SURUMU, ornek: plan.ornek }, medya: { id, ad: s.medya.ad, konum: { tur: 'proje', yol: goreli }, boy: 0, sha256: null, tur: 'islenmis', ses: { ...s.medya.ses!, depo: 'f32' } } });
    }
    let kaldi = false;
    try {
      if (l.length) {
        const d = await fs.promises.statfs(o.klasor), gereken = l.reduce((n, x) => n + x.s.medya.ses!.ornekSayisi * x.s.medya.ses!.kanal * 4, 0);
        if (d.bavail * d.bsize < gereken + YER_PAYI) throw new KullaniciHatasi('yerYok', `Bunun için diskte yaklaşık ${((gereken + YER_PAYI) / 1e9).toFixed(1).replace('.', ',')} GB boş yer gerekiyor. Önce yer aç.`);
      }
      await this.dagit(l, x => ilerle(COZUM_PAYI + (1 - COZUM_PAYI) * x), async (x, her) => {
        yeniler.push(x.hedef);
        try {
          const f = await this.isci.calistir({ t: 'isle', is: randomUUID(), kaynak: x.s.yol, hedef: x.hedef, adimlar: x.param.adimlar, ornek: x.ornek }, iptal, her);
          sonucNotu(f, x.s);
          ekle(x.s, { ...x.medya, boy: f.boy, sha256: f.sha256, ses: { oran: f.oran, kanal: f.kanal, ornekSayisi: f.kare, depo: 'f32' }, uretim: { islem: 'guzellestir', kaynaklar: [x.s.medya.id, ...(x.param.ornek === null ? [] : [x.param.ornek])], param: { ...x.param, lufs: f.lufs, tizDb: f.tizDb, kismaDb: f.kismaDb } as unknown as Record<string, Json> } });
        } catch (h) {
          if (h instanceof KullaniciHatasi || (h as NodeJS.ErrnoException).code === 'ENOSPC') { is.iptal.abort(h); throw h; }
          console.error('Ses işlenemedi:', h); await sil(x.hedef); notEkle('İşlenemedi, ham hâliyle kaldı.', x.s);
        }
      });
      while (this.a.kayitta() && !iptal.aborted) await new Promise(c => setTimeout(c, 200));
      if (iptal.aborted) throw vazgecildi();
      if (!hazir.length && !bos.length) throw new KullaniciHatasi('islenemedi', 'Ses işlenemedi. Kayıtların duruyor.');
      o.yazilabilir();
      const simdi = o.proje, ayni = is.klipler.filter(id => { const k = simdi.klipler.find(x => x.id === id); return k !== undefined && JSON.stringify(k.ekler?.[GUZEL_EKI]) === ekler.get(id); }), kullanilan = new Set(simdi.belgeler.map(b => b.id));
      const i = islenmisKoy(simdi, ayni, hazir.filter(x => kullanilan.has(x.hamBelge)), ayar, bos);
      if (i) await o.islemUygula(i);
      kaldi = i !== null;
      return notYazilari(notlar, sesler.flatMap(s => [...s.izler].map(iz => ({ iz, kayit: s.medya.id }))), p.izler);
    } catch (h) {
      throw iptal.aborted ? iptal.reason : h;
    } finally { if (!kaldi) await Promise.all(yeniler.map(sil)); }
  }
  private async artiklariSil(o: Oturum): Promise<void> {
    if (this.isler.size > 1) return;
    const k = path.join(o.klasor, ISLENMIS), l = await fs.promises.readdir(k).catch(() => [] as string[]);
    for (const a of l) if (a.endsWith('.wav.yarim')) { const y = path.join(k, a), s = await fs.promises.stat(y).catch(() => null); if (s && Date.now() - s.mtimeMs > ESKI_YARIM_MS) await fs.promises.unlink(y).catch(() => {}); }
  }
}
const sessizligi = (c: SesCozumu): number => c.sessizlikler.reduce((n, x) => n + x.son - x.bas, 0);
