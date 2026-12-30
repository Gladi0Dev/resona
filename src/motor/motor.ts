import net from 'node:net';
import { BORU_BASLIK, BORU_SIHIR, type MiksGoruntusu, type MotorKomut, type MotorOlay, type ZincirKismasi } from '../ortak/sozlesme.ts';
import { donguBol, gercekKonum, kaynakEkle, MiksAkisi, type AkisAyari, type IzKanali, type Takim } from './akis.ts';
import type { Efektler } from './efekt.ts';
import { gerekenler } from './karistir.ts';
import { Okuyucu } from './okuyucu.ts';
import { sarmaAraligi, Tarama, taramaAraligi, taramaKat } from './sarma.ts';
import { aktar } from './aktar.ts';
import { ayir } from './ayir.ts';
import { Vazgecildi } from './yaz.ts';

const BLOK = 512;
const ILK_DOLUM_MS = 260;
const EN_COK_UFUK_MS = 170;
const ONDEN_SN = 3;
const ILERI_MS = 120, HAZIR_MS = 60, HALKA_SN = 1.2, ISIT_MS = 3, ILERI_IS_MS = 3, EN_COK_BEKLE_MS = 1500, YOL_PARCA = 1024;

interface Calma { nesil: number; konum: number; uretilen: number; tuketilen: number; ufuk: number; basladi: boolean; dongu: [number, number] | null; onden: number; kayit: boolean; hiz: number; tarama: Tarama | null; akis: MiksAkisi | null; kuruluyor: boolean }

export class Motor {
  private olay: (o: MotorOlay) => void;
  private okuyucu = new Okuyucu();
  private soket: net.Socket | null = null;
  private bagli = false;
  private artik: Buffer = Buffer.alloc(0);
  private g: MiksGoruntusu | null = null;
  private gelecek: MiksGoruntusu | null = null;
  private efektler: Efektler | null;
  private soylenen = new Set<string>();
  private c: Calma | null = null;
  private zamanlayici: NodeJS.Timeout | null = null;
  private olcerler = new Float32Array(2);
  private sonOlcer = 0;
  private kismalar: { konum: number; kisma: ZincirKismasi }[] = [];
  private eksikKare = 0;
  private goruntuSira = 0;
  private aktarSayisi = 0;
  private ileride = false;
  private vazgecilen = new Set<string>();
  private sonYollar = new Set<string>();

  constructor(olay: (o: MotorOlay) => void, efektler: Efektler | null = null) { this.olay = olay; this.efektler = efektler; }

  komut(k: MotorKomut): void {
    switch (k.t) {
      case 'baglan': this.baglan(k.boru, k.sir); break;
      case 'goruntu': void this.goruntu(k.goruntu).catch((h: unknown) => { console.error('Değişiklik işlenemedi:', h); this.olay({ t: 'hata', kod: 'goruntu', ileti: 'Son değişiklik sese yansımadı. Durdurup yeniden çal.' }); }); break;
      case 'cal': void this.cal(k); break;
      case 'sarma': void this.cal({ t: 'cal', nesil: k.nesil, konum: k.konum, ufukMs: 60, dongu: null }, k.hiz); break;
      case 'tara': this.tara(k); break;
      case 'dur': this.dur(); break;
      case 'aktar': void this.aktar(k); break;
      case 'ayir': void this.ayir(k); break;
      case 'aktarVazgec': this.vazgecilen.add(k.is); break;
    }
  }

  private baglan(boru: string, sir: string): void {
    this.soket?.destroy();
    this.bagli = false; this.artik = Buffer.alloc(0);
    const s = net.connect(`\\\\.\\pipe\\resona-${boru}`);
    this.soket = s;
    s.on('connect', () => { s.write(Buffer.from(sir, 'hex')); this.bagli = true; this.olay({ t: 'baglandi' }); });
    s.on('data', d => { if (this.soket === s) this.gelen(d as Buffer); });
    s.on('drain', () => this.tik());
    s.on('error', e => { if (this.soket === s) this.olay({ t: 'hata', kod: 'boru', ileti: e.message }); });
    s.on('close', () => { if (this.soket === s) { this.bagli = false; this.soket = null; } });
  }

  private gelen(d: Buffer): void {
    let b = this.artik.length ? Buffer.concat([this.artik, d]) : d;
    while (b.length >= BORU_BASLIK) {
      const tur = b.readUInt16LE(4), kare = b.readUInt32LE(8), nesil = b.readUInt32LE(12), konum = Number(b.readBigInt64LE(16));
      if (b.readUInt32LE(0) !== BORU_SIHIR || tur !== 2) { this.soket?.destroy(); this.olay({ t: 'hata', kod: 'boruCerceve', ileti: 'Ses aygıtından bozuk veri geldi.' }); return; }
      b = b.subarray(BORU_BASLIK);
      const c = this.c;
      if (!c || nesil !== c.nesil) continue;
      if (konum > c.tuketilen) c.tuketilen = konum;
      c.basladi = true;
      if (kare > 0) {
        this.olay({ t: 'eksik', konum, kare, neden: 'islemci' });
        const enCok = Math.round((this.g?.oran ?? 48000) * EN_COK_UFUK_MS / 1000);
        if (c.ufuk < enCok) c.ufuk = Math.min(enCok, Math.round(c.ufuk * 1.5));
      }
    }
    this.artik = Buffer.from(b);
    this.tik();
  }

  private yolu(g: MiksGoruntusu, i: number): string { return g.kaynaklar[i]!.yol; }

  private aralik(c: Calma, v: number, n: number): [number, number] { const r = gercekKonum(c.dongu, v); return c.hiz !== 1 ? sarmaAraligi(c.konum + (v - c.konum) * c.hiz, c.hiz, n) : [r, r + n]; }

  private onden(g: MiksGoruntusu, bas: number, son: number): Promise<void> {
    const isler: Promise<void>[] = [];
    const ekle = (a: number, b: number): void => gerekenler(g, a, b, (k, x, y) => { const p = this.okuyucu.onOku(this.yolu(g, k), x, y); if (p) isler.push(p); });
    const c = this.c;
    if (c?.tarama) ekle(c.tarama.hedef - g.oran, c.tarama.hedef + g.oran);
    else if (c && c.hiz !== 1) ekle(...this.aralik(c, bas, son - bas));
    else donguBol(c?.dongu, bas, son, (r, _v, n) => ekle(r, r + n));
    return Promise.all(isler).then(() => {});
  }

  private async goruntu(g: MiksGoruntusu): Promise<void> {
    const sira = ++this.goruntuSira;
    this.gelecek = g;
    const hatalar = await Promise.all(g.kaynaklar.map(k => this.okuyucu.ac(k)));
    const i = hatalar.findIndex(h => h);
    if (i >= 0) this.olay({ t: 'hata', kod: 'kaynak', ileti: `Bir ses dosyası açılamadı: ${hatalar[i]}` });
    const once = this.c;
    if (once && this.g) await this.onden(g, once.tuketilen, (Number.isFinite(once.uretilen) ? Math.max(once.uretilen, once.tuketilen) : once.tuketilen) + g.oran);
    if (sira !== this.goruntuSira) return;
    let hazir: { akis: MiksAkisi; t: Takim } | null = null;
    for (let c = this.c; c?.akis && hazir?.akis !== c.akis; c = this.c) {
      const bu: Calma = c, akis: MiksAkisi = c.akis, t = akis.isinacakTakim(g);
      if (await this.isit(bu, akis, t, () => this.gecisYeri(bu, akis, g.oran), () => sira === this.goruntuSira && this.c === bu)) hazir = { akis, t };
      if (sira !== this.goruntuSira) return;
    }
    const eski = this.g, c = this.c;
    this.g = g;
    if (this.olcerler.length !== g.izler.length + 2) this.olcerler = new Float32Array(g.izler.length + 2);
    if (c?.akis && hazir) {
      const { akis } = c;
      let g0: number | null = null;
      if (c.uretilen > c.konum && !(akis.zincirli && akis.yalnizAyar(hazir.t))) {
        g0 = this.gecisYeri(c, akis, g.oran);
        if (c.uretilen > g0) c.uretilen = g0;
        c.onden = c.uretilen;
      }
      akis.gec(hazir.t, g0, c.uretilen);
    }
    this.sonYollar = new Set([...g.kaynaklar, ...(c ? eski?.kaynaklar ?? [] : [])].map(k => k.yol));
    this.birak();
    if (c && !c.akis && !c.tarama && !c.kuruluyor) void this.akisKur(c);
    this.tik();
  }
  private birak(): void { if (!this.aktarSayisi) this.okuyucu.birak(new Set([...this.sonYollar, ...this.gelecek?.kaynaklar.map(k => k.yol) ?? []])); }
  private gecisYeri(c: Calma, akis: MiksAkisi, oran: number): number { const basla = c.tuketilen + Math.round(oran / 10); return c.uretilen > basla ? basla : c.uretilen + akis.anaGecikme; }

  private akisAyari(c: Calma, oran: number): AkisAyari {
    return {
      e: this.efektler, oku: this.okuCanli, kati: false, dongu: c.dongu, boy: Math.round(oran * HALKA_SN) + Math.max(c.ufuk, Math.round(oran * ILK_DOLUM_MS / 1000)),
      ...(c.hiz === 1 ? {} : { sarma: { konum: c.konum, hiz: c.hiz } }),
      sorun: ileti => { if (!this.soylenen.has(ileti)) { this.soylenen.add(ileti); this.olay({ t: 'hata', kod: 'efekt', ileti }); } },
    };
  }
  private async akisKur(c: Calma): Promise<void> {
    c.kuruluyor = true;
    let akis: MiksAkisi | null = null;
    try {
      while (this.c === c && this.g && akis?.g !== this.g) {
        const g = this.g;
        akis?.sil(); akis = null;
        await this.onden(g, c.konum, c.konum + c.ufuk + g.oran);
        if (this.c !== c) return;
        const yeni = akis = new MiksAkisi(this.akisAyari(c, g.oran), g, c.konum);
        await this.isit(c, yeni, yeni.takim, () => c.konum + yeni.anaGecikme + BLOK, () => this.c === c);
      }
      if (this.c !== c || !akis) return;
      c.akis = akis; akis = null;
      c.uretilen = c.konum;
      this.calBasla();
    } finally { akis?.sil(); c.kuruluyor = false; }
  }
  private async isit(c: Calma, akis: MiksAkisi, t: Takim, hedef: () => number, gecerli: () => boolean): Promise<boolean> {
    const bas = performance.now();
    for (;;) {
      if (!gecerli()) return false;
      const calan = c.akis;
      if (calan && performance.now() - bas < EN_COK_BEKLE_MS && calan.geride(calan.takim, c.uretilen + calan.anaGecikme + Math.round(t.g.oran * ILERI_MS / 2000))) {
        this.tik();
        await new Promise(b => setImmediate(b));
        continue;
      }
      const oran = t.g.oran, h = hedef();
      for (const k of t.izler) if (k?.kopuk(h)) k.basla(h - akis.anaGecikme);
      if (!akis.geride(t, h)) return true;
      const var_ = h + Math.round(oran * HAZIR_MS / 1000), k = akis.geride(t, var_)!, veri = this.kanalOku(k, Math.min(var_, k.son + YOL_PARCA));
      if (veri) { await veri; continue; }
      const son = performance.now() + ISIT_MS;
      while (k.geride(var_) && performance.now() < son) { if (this.kanalOku(k, Math.min(var_, k.son + YOL_PARCA))) break; k.adim(var_); }
      if (this.c === c) this.tik();
      await new Promise(b => setImmediate(b));
    }
  }
  private kanalOku(k: IzKanali, hedef: number): Promise<unknown> | null {
    const isler: Promise<void>[] = [];
    k.gerek(hedef, (g, iz, bas, son) => kaynakEkle(g, iz, bas, son, (yol, x, y) => { const p = this.okuyucu.onOku(yol, x, y); if (p) isler.push(p); }));
    return isler.length ? Promise.all(isler) : null;
  }

  private tara(k: Extract<MotorKomut, { t: 'tara' }>): void {
    if (this.c?.tarama && this.c.nesil === k.nesil) { this.c.tarama.git(k.konum); if (this.g) void this.onden(this.g, 0, 0); return; }
    void this.cal({ t: 'cal', nesil: k.nesil, konum: 0, ufukMs: 40, dongu: null }, 1, new Tarama(k.konum, k.once, this.g?.oran ?? 48000));
  }

  private async cal(k: Extract<MotorKomut, { t: 'cal' }>, hiz = 1, tarama: Tarama | null = null): Promise<void> {
    const oran = this.g?.oran ?? 48000;
    this.kismalar = [];
    this.c?.akis?.sil();
    const dongu = k.dongu && k.dongu[1] - k.dongu[0] >= oran / 20 && k.konum < k.dongu[1] ? k.dongu : null;
    const c: Calma = { nesil: k.nesil, konum: k.konum, uretilen: Infinity, tuketilen: k.konum, ufuk: Math.round(oran * k.ufukMs / 1000), basladi: false, dongu, onden: k.konum, kayit: k.ufukMs >= 1000, hiz, tarama, akis: null, kuruluyor: false };
    this.c = c;
    if (!tarama) return this.akisKur(c);
    if (this.g) await this.onden(this.g, k.konum, k.konum + c.ufuk + oran);
    if (this.c !== c) return;
    c.uretilen = k.konum;
    this.calBasla();
  }
  private calBasla(): void {
    this.eksikKare = 0;
    this.zamanlayici ??= setInterval(() => this.tik(), 5);
    this.tik();
  }

  private dur(): void {
    this.kismalar = [];
    this.c?.akis?.sil();
    this.c = null;
    if (this.zamanlayici) clearInterval(this.zamanlayici);
    this.zamanlayici = null;
    this.olcerler.fill(0);
    this.olay({ t: 'olcer', izler: Array.from(this.olcerler.subarray(0, -2)), ana: [0, 0] });
  }

  private okunuyor(g: MiksGoruntusu, bas: number, son: number): boolean {
    const isler: Promise<void>[] = [];
    gerekenler(g, bas, son, (k, x, y) => { const p = this.okuyucu.onOku(this.yolu(g, k), x, y); if (p) isler.push(p); });
    if (!isler.length) return false;
    void Promise.all(isler).then(() => this.tik());
    return true;
  }

  private vakitVar(c: Calma, g: MiksGoruntusu): boolean { return !c.basladi || c.uretilen - c.tuketilen > g.oran * 0.03; }

  private okuCanli = (g: MiksGoruntusu) => (kaynak: number, bas: number, kare: number): Float32Array | null => {
    const v = this.okuyucu.al(this.yolu(g, kaynak), bas, kare, false);
    if (!v) this.eksikKare = Math.max(this.eksikKare, kare);
    return v;
  };

  private zincirBekle(akis: MiksAkisi, v: number, n: number): boolean {
    const isler: Promise<void>[] = [];
    akis.gerekler(v, n, (g, iz, bas, son) => kaynakEkle(g, iz, bas, son, (yol, x, y) => { const p = this.okuyucu.onOku(yol, x, y); if (p) isler.push(p); }));
    if (!isler.length) return false;
    void Promise.all(isler).then(() => this.tik());
    return true;
  }
  private ileriSur(): void {
    if (this.ileride) return;
    this.ileride = true;
    setImmediate(() => {
      this.ileride = false;
      const { c, g } = this;
      if (c?.akis && g && this.ileriUret(c, c.akis, g.oran)) this.ileriSur();
    });
  }
  private ileriUret(c: Calma, akis: MiksAkisi, oran: number): boolean {
    const hedef = c.uretilen + akis.anaGecikme + Math.round(oran * ILERI_MS / 1000), son = performance.now() + ILERI_IS_MS;
    for (let k = akis.geride(akis.takim, hedef); k && performance.now() < son; k = akis.geride(akis.takim, hedef)) {
      const veri = this.kanalOku(k, Math.min(hedef, k.son + YOL_PARCA));
      if (veri) { void veri.then(() => this.tik()); return false; }
      k.adim(hedef);
    }
    return akis.geride(akis.takim, hedef) !== null;
  }
  private taramaBlogu(c: Calma, t: Tarama, g: MiksGoruntusu, s: net.Socket): void {
    const { cer, f } = cerceve(c, BLOK), a = t.adim(BLOK);
    if (a) {
      taramaKat(g, a, BLOK, this.okuCanli(g), f);
      if (this.eksikKare) this.okunuyor(g, ...taramaAraligi(a, BLOK));
      this.eksikKare = 0;
    } else f.fill(0);
    s.write(cer);
    c.uretilen += BLOK;
  }

  private tik(): void {
    const c = this.c, g = this.g, s = this.soket;
    if (!c || !g || !s || !this.bagli || !(c.tarama || c.akis)) return;
    if (c.basladi && c.uretilen < c.tuketilen) c.uretilen = c.tuketilen;
    const hedef = c.basladi ? c.tuketilen + c.ufuk : c.konum + Math.max(c.ufuk, Math.round(g.oran * ILK_DOLUM_MS / 1000));
    const son = performance.now() + 20;
    s.cork();
    try {
      while (c.uretilen < hedef && s.writableLength < 4 * 1024 * 1024) {
        if (c.tarama) { this.taramaBlogu(c, c.tarama, g, s); continue; }
        const akis = c.akis!, v = c.uretilen, n = Math.min(BLOK, akis.sinir(v)), vakit = this.vakitVar(c, g);
        if (akis.zincirli && vakit && this.zincirBekle(akis, v, n)) break;
        const { cer, f } = cerceve(c, n), ar = this.aralik(c, v, n);
        this.eksikKare = 0;
        akis.uret(v, n, f, this.olcerler);
        if (this.eksikKare && !akis.anaVar && vakit && akis.gorunumler.map(x => this.okunuyor(x, ...ar)).includes(true)) break;
        if (akis.bitti(v + n)) { this.sonYollar = new Set(g.kaynaklar.map(k => k.yol)); this.birak(); }
        if (this.eksikKare) this.olay({ t: 'eksik', konum: ar[0], kare: this.eksikKare, neden: 'disk' });
        s.write(cer);
        c.uretilen += n;
        if (performance.now() > son) break;
      }
    } finally { s.uncork(); }
    if (c.akis?.zincirli) this.ileriSur();
    const onSn = c.hiz === 1 ? ONDEN_SN : 1;
    if (!c.tarama && c.uretilen + onSn * g.oran * 0.75 > c.onden) {
      const yeni = c.uretilen + onSn * g.oran;
      void this.onden(g, Math.max(c.onden, c.uretilen), yeni);
      c.onden = yeni;
    }
    const simdi = performance.now();
    if (simdi - this.sonOlcer >= 50) {
      this.sonOlcer = simdi;
      const o = this.olcerler, n = o.length;
      const kisma = this.kismaAl(c, g.oran);
      this.olay({ t: 'olcer', izler: Array.from(o.subarray(0, n - 2)), ana: [o[n - 2]!, o[n - 1]!], ...(kisma ? { kisma } : {}) });
      o.fill(0);
    }
  }

  private kismaAl(c: Calma, oran: number): ZincirKismasi | null {
    const l = this.kismalar, yeni = c.akis?.kisma();
    if (yeni) l.push({ konum: c.uretilen + Math.round(oran * ILERI_MS / 1000), kisma: yeni });
    let hazir: ZincirKismasi | null = null;
    while (l.length && l[0]!.konum <= c.tuketilen) hazir = l.shift()!.kisma;
    return hazir;
  }

  private async aktar(k: Extract<MotorKomut, { t: 'aktar' }>): Promise<void> {
    this.aktarSayisi++;
    try {
      const s = await aktar(k.goruntu, k, this.okuyucu, this.efektler, () => this.c !== null, oran => this.olay({ t: 'aktarIlerleme', is: k.is, oran }), () => this.vazgecilen.has(k.is));
      this.olay({ t: 'aktarBitti', is: k.is, tamam: true, ...s });
    } catch (e) {
      this.olay(aktarHatasi(k.is, e));
    } finally { this.aktarSayisi--; this.vazgecilen.delete(k.is); }
  }

  private async ayir(k: Extract<MotorKomut, { t: 'ayir' }>): Promise<void> {
    this.aktarSayisi++;
    try {
      const s = await ayir(k, this.okuyucu, this.efektler, () => this.vazgecilen.has(k.is), () => this.c !== null, oran => this.olay({ t: 'aktarIlerleme', is: k.is, oran }));
      this.olay({ t: 'aktarBitti', is: k.is, tamam: true, ...s });
    } catch (e) {
      this.olay(aktarHatasi(k.is, e));
    } finally { this.aktarSayisi--; this.vazgecilen.delete(k.is); }
  }

  kapat(): void { this.dur(); this.soket?.destroy(); this.okuyucu.kapat(); }
}

function cerceve(c: Calma, n: number): { cer: Buffer; f: Float32Array } {
  const cer = Buffer.allocUnsafeSlow(BORU_BASLIK + n * 8);
  cer.writeUInt32LE(BORU_SIHIR, 0); cer.writeUInt16LE(1, 4); cer.writeUInt16LE(2, 6); cer.writeUInt32LE(n, 8);
  cer.writeUInt32LE(c.nesil, 12); cer.writeBigInt64LE(BigInt(c.uretilen), 16); cer.writeUInt32LE(0, 24); cer.writeUInt32LE(0, 28);
  return { cer, f: new Float32Array(cer.buffer, cer.byteOffset + BORU_BASLIK, n * 2) };
}

function aktarHatasi(is: string, e: unknown): MotorOlay {
  if (e instanceof Vazgecildi) return { t: 'aktarBitti', is, tamam: false, kod: 'vazgecildi', ileti: 'Vazgeçildi.' };
  const h = e as NodeJS.ErrnoException;
  const ileti = h.code === 'ENOSPC' ? 'Diskte yer kalmadı. WAV yazılmadı.'
    : h.code === 'EPERM' || h.code === 'EACCES' || h.code === 'EBUSY' ? 'Dosya yazılamadı. Aynı adlı dosya başka bir programda açık olabilir.'
    : `WAV yazılamadı: ${h.message}`;
  return { t: 'aktarBitti', is, tamam: false, ...(h.code ? { kod: h.code } : {}), ileti };
}
