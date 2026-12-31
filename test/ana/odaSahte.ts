import { createHash, timingSafeEqual } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Duplex } from 'node:stream';
import { ODA_KAPANIS, ODA_PROTOKOL, ODA_SINIR, YOKLAMA, YOKLAMA_YANITI, type DosyaBaslatYaniti, type OdaDosyaTuru, type OdaGorunumu, type OdaHataKodu, type OdaHatasi, type SunucuDosyasi, type SunucuIletisi, type SunucuUyesi } from '../../src/ortak/oda.ts';

const SAAT = 3_600_000, GUN = 24 * SAAT, HEX32 = /^[0-9a-f]{32}$/, HEX64 = /^[0-9a-f]{64}$/, KUTU = /^(?=.)(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const DURUM: Record<OdaHataKodu, number> = { gecersiz: 400, yetki: 401, rol: 403, atildin: 403, katilimKapali: 403, yok: 404, farkli: 409, bastan: 409, dolu: 409, silindi: 410, buyuk: 413, surum: 426, yavas: 429, ic: 500, kota: 507 };
const TUR_BOYU: Record<OdaDosyaTuru, number> = { gidis: ODA_SINIR.gidisBayt, video: ODA_SINIR.videoBayt, donus: ODA_SINIR.donusBayt };
const ozet = (hex: string): string => createHash('sha256').update(Buffer.from(hex, 'hex')).digest('hex');
const esit = (a: string, b: string): boolean => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const parcaSayisi = (boy: number): number => Math.ceil(boy / ODA_SINIR.parcaDuz);
const parcaBoyu = (boy: number, no: number): number => no < parcaSayisi(boy) ? ODA_SINIR.parca : boy - (no - 1) * ODA_SINIR.parcaDuz + ODA_SINIR.etiket;
const sifreliBoy = (boy: number): number => boy + parcaSayisi(boy) * ODA_SINIR.etiket;

export type Ariza =
  | { ne: 'kopar' } | { ne: 'yanitKayip' } | { ne: 'gecik'; ms: number } | { ne: 'basliksiz404' } | { ne: 'html'; durum?: number } | { ne: 'yarim' } | { ne: 'bitBoz' }
  | { ne: 'hata'; kod: OdaHataKodu; bekleSn?: number };
export interface ArizaKurali { ariza: Ariza; yontem?: string; yol?: RegExp; atla?: number; kac?: number }
export interface SahteIstek { yontem: string; yol: string; durum: number | null; ariza: Ariza['ne'] | null; basliklar: http.IncomingHttpHeaders }

class Hata extends Error { readonly hata: OdaHatasi; constructor(kod: OdaHataKodu, bekleSn?: number) { super(kod); this.hata = { kod, tekrar: kod === 'yavas' || kod === 'ic', ...(bekleSn === undefined ? {} : { bekleSn }) }; } }
const ret = (kod: OdaHataKodu): never => { throw new Hata(kod); };

interface Uye extends SunucuUyesi { ozet: string; cikti: 'atildi' | 'ayrildi' | null }
interface Dosya extends Omit<SunucuDosyasi, 'sira'> { sira: number | null; parcalar: Map<number, Buffer>; silinecek: number | null; ilerleme: number }
interface Oda { kuran: string; davet: string | null; davetBitis: number | null; kuruldu: number; etkin: number; degisim: number; sira: number; uyeSirasi: number; uyeler: Map<string, Uye>; dosyalar: Map<string, Dosya> }

class Soket {
  private readonly s: Duplex;
  private tampon: Buffer = Buffer.alloc(0);
  private parcali: Buffer[] = [];
  private kapandi = false;
  suskun = false;
  readonly zamanlar: number[] = [];
  constructor(s: Duplex, bas: Buffer, ileti: (metin: string | null, boy: number) => void, bitti: () => void) {
    this.s = s;
    s.on('data', (b: Buffer) => this.al(b, ileti)); s.on('error', () => s.destroy()); s.on('close', () => { this.kapandi = true; bitti(); });
    if (bas.length) s.unshift(bas);
  }
  private al(b: Buffer, ileti: (metin: string | null, boy: number) => void): void {
    this.tampon = Buffer.concat([this.tampon, b]);
    for (;;) {
      const t = this.tampon;
      if (t.length < 2) return;
      const son = (t[0]! & 0x80) !== 0, tur = t[0]! & 15, kisa = t[1]! & 127;
      let k = 2, boy = kisa;
      if ((t[0]! & 0x70) !== 0 || (t[1]! & 0x80) === 0) return this.kapat(1002);
      if (kisa === 126) { if (t.length < 4) return; boy = t.readUInt16BE(2); k = 4; }
      if (kisa === 127) { if (t.length < 10) return; boy = Number(t.readBigUInt64BE(2)); k = 10; }
      if (tur >= 8 && (boy > 125 || !son)) return this.kapat(1002);
      if (boy > 2 ** 20) return this.kapat(ODA_KAPANIS.kural);
      if (t.length < k + 4 + boy) return;
      const maske = t.subarray(k, k + 4), veri = Buffer.from(t.subarray(k + 4, k + 4 + boy));
      for (let i = 0; i < boy; i++) veri[i]! ^= maske[i & 3]!;
      this.tampon = t.subarray(k + 4 + boy);
      if (tur === 8) { this.cerceve(8, veri.subarray(0, 2)); this.s.end(); return; }
      if (tur === 9) { this.cerceve(10, veri); continue; }
      if (tur === 10) continue;
      if (tur === 2) { ileti(null, boy); continue; }
      if (tur !== 1 && !(tur === 0 && this.parcali.length)) return this.kapat(1002);
      this.parcali.push(veri);
      if (!son) continue;
      const tam = Buffer.concat(this.parcali);
      this.parcali = [];
      ileti(tam.toString('utf8'), tam.length);
    }
  }
  private cerceve(tur: number, veri: Buffer): void {
    if (this.kapandi || this.s.destroyed || !this.s.writable) return;
    const n = veri.length, bas = n < 126 ? Buffer.of(0x80 | tur, n) : n < 65_536 ? Buffer.of(0x80 | tur, 126, n >> 8, n & 255) : Buffer.concat([Buffer.of(0x80 | tur, 127), (() => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(n)); return b; })()]);
    this.s.write(Buffer.concat([bas, veri]));
  }
  gonder(metin: string): void { if (!this.suskun) this.cerceve(1, Buffer.from(metin)); }
  kapat(kod: number): void { this.cerceve(8, Buffer.of(kod >> 8, kod & 255)); this.kapandi = true; setTimeout(() => this.s.destroy(), 200).unref(); }
  kopar(): void { this.kapandi = true; this.s.destroy(); }
}

export class OdaSahte {
  readonly istekler: SahteIstek[] = [];
  readonly odalar = new Map<string, Oda>();
  kapi = 0;
  private readonly kurmaOzeti: string;
  private readonly kurallar: ArizaKurali[] = [];
  private readonly soketler = new Map<string, Soket>();
  private readonly baglar = new Set<Duplex>();
  private sunucuNesnesi: http.Server | null = null;
  private kayma = 0;
  constructor(kurma: string) { this.kurmaOzeti = ozet(kurma); }

  get sunucu(): string { return `127.0.0.1:${this.kapi}`; }
  get simdi(): number { return Date.now() + this.kayma; }
  async basla(): Promise<this> {
    const h = http.createServer({ requestTimeout: 0 }, (q, y) => { void this.istek(q, y); });
    h.on('connection', s => { this.baglar.add(s); s.on('close', () => this.baglar.delete(s)); });
    h.on('upgrade', (q, s, bas) => this.yukselt(q, s, bas));
    await new Promise<void>((tamam, hata) => { h.once('error', hata); h.listen(this.kapi, '127.0.0.1', tamam); });
    this.kapi = (h.address() as AddressInfo).port; this.sunucuNesnesi = h;
    return this;
  }
  async dur(): Promise<void> {
    const h = this.sunucuNesnesi;
    this.sunucuNesnesi = null;
    if (!h) return;
    const bitti = new Promise<void>(c => h.close(() => c()));
    for (const s of this.baglar) s.destroy();
    await bitti;
  }
  boz(ariza: Ariza, k: Omit<ArizaKurali, 'ariza'> = {}): void { this.kurallar.push({ kac: 1, atla: 0, ...k, ariza }); }
  duzelt(): void { this.kurallar.length = 0; }
  soketleriKopar(uye?: string): void { for (const [k, s] of this.soketler) if (!uye || k.endsWith(uye)) s.kopar(); }
  soketKapat(uye: string, kod: number): void { for (const [k, s] of this.soketler) if (k.endsWith(uye)) s.kapat(kod); }
  sustur(uye: string): void { for (const [k, s] of this.soketler) if (k.endsWith(uye)) s.suskun = true; }
  soketGonder(uye: string, metin: string): void { for (const [k, s] of this.soketler) if (k.endsWith(uye)) s.gonder(metin); }
  bagliMi(uye: string): boolean { return [...this.soketler.keys()].some(k => k.endsWith(uye)); }
  ilerlet(ms: number): void { this.kayma += ms; this.alarm(); }
  alarm(): void {
    const t = this.simdi;
    for (const [id, o] of [...this.odalar]) {
      if (t >= Math.min(o.etkin + ODA_SINIR.sessizMs, o.kuruldu + ODA_SINIR.omurMs)) { this.odaSil(id); continue; }
      for (const [k, d] of [...o.dosyalar]) {
        if (d.sira === null) { if (t - d.ilerleme >= GUN) o.dosyalar.delete(k); continue; }
        if (d.silinecek === null || t < d.silinecek) continue;
        d.silinecek = null; d.parcalar.clear();
        if (d.tur !== 'donus') { d.hal = 'silindi'; this.dosyaYay(id, o, d); }
      }
    }
  }

  private arizaBul(yontem: string, yol: string): Ariza | null {
    const k = this.kurallar.find(x => (!x.yontem || x.yontem === yontem) && (!x.yol || x.yol.test(yol)));
    if (!k) return null;
    if (k.atla) { k.atla--; return null; }
    if (--k.kac! <= 0) this.kurallar.splice(this.kurallar.indexOf(k), 1);
    return k.ariza;
  }
  private async istek(q: http.IncomingMessage, y: http.ServerResponse): Promise<void> {
    const yontem = q.method ?? 'GET', yol = q.url ?? '/', ariza = this.arizaBul(yontem, yol), kayit: SahteIstek = { yontem, yol, durum: null, ariza: ariza?.ne ?? null, basliklar: q.headers };
    this.istekler.push(kayit);
    const yaz = (durum: number, govde: Buffer, tur: string, basliklar: Record<string, string> = { 'Resona-Protokol': String(ODA_PROTOKOL) }): void => {
      if (y.destroyed) return;
      kayit.durum = durum;
      y.writeHead(durum, { ...basliklar, 'Cache-Control': 'no-store', 'Content-Type': tur, 'Content-Length': govde.length });
      if (ariza?.ne === 'yarim') y.write(govde.subarray(0, govde.length >> 1), () => q.socket.destroy()); else y.end(govde);
    };
    q.on('error', () => {}); y.on('error', () => {});
    if (ariza?.ne === 'kopar') { q.socket.destroy(); return; }
    if (ariza?.ne === 'basliksiz404') { q.resume(); yaz(404, Buffer.from(JSON.stringify({ kod: 'yok', tekrar: false })), 'application/json', {}); return; }
    if (ariza?.ne === 'html') { q.resume(); yaz(ariza.durum ?? 200, Buffer.from('<!doctype html><title>Oturum aç</title>'), 'text/html', {}); return; }
    let durum = 200, govde: unknown;
    try {
      if (ariza?.ne === 'hata') { if (ariza.kod === 'bastan') this.bastan(yol); throw new Hata(ariza.kod, ariza.bekleSn); }
      govde = await this.isle(q, yontem, yol);
    } catch (h) { const e = h instanceof Hata ? h.hata : { kod: 'ic', tekrar: true } satisfies OdaHatasi; if (!(h instanceof Hata) && !q.destroyed) console.error('Sahte sunucu:', h); durum = DURUM[e.kod]; govde = e; q.resume(); }
    if (ariza?.ne === 'yanitKayip') { q.socket.destroy(); return; }
    if (ariza?.ne === 'gecik') await new Promise(c => setTimeout(c, ariza.ms));
    if (!Buffer.isBuffer(govde)) { yaz(durum, Buffer.from(JSON.stringify(govde)), 'application/json'); return; }
    const b = Buffer.from(govde);
    if (ariza?.ne === 'bitBoz') b[b.length >> 1]! ^= 1;
    yaz(durum, b, 'application/octet-stream');
  }
  private bastan(yol: string): void { const [, , , oda, , dosya] = yol.split('/'); this.odalar.get(oda ?? '')?.dosyalar.get(dosya ?? '')?.parcalar.clear(); }

  private async govdeOku(q: http.IncomingMessage, enCok: number): Promise<Buffer> {
    const l: Buffer[] = [];
    let n = 0;
    for await (const b of q as AsyncIterable<Buffer>) { n += b.length; if (n > enCok) ret('buyuk'); l.push(b); }
    return Buffer.concat(l);
  }
  private async json(q: http.IncomingMessage): Promise<Record<string, unknown>> {
    const b = await this.govdeOku(q, ODA_SINIR.json);
    try { const x: unknown = JSON.parse(b.toString('utf8')); if (typeof x === 'object' && x !== null && !Array.isArray(x)) return x as Record<string, unknown>; } catch { return ret('gecersiz'); }
    return ret('gecersiz');
  }
  private uyesi(q: http.IncomingMessage, o: Oda, ayrilan = false): Uye {
    const m = /^Resona ([0-9a-f]{32})\.([0-9a-f]{64})$/.exec(q.headers.authorization ?? ''), u = m && o.uyeler.get(m[1]!);
    if (!m || !u || !esit(ozet(m[2]!), u.ozet)) return ret('yetki');
    return u.cikti && !(ayrilan && u.cikti === 'ayrildi') ? ret('atildin') : u;
  }
  private gorunum(o: Oda, u: Uye, sonra = 0): OdaGorunumu {
    return { saat: this.simdi, bitis: Math.min(o.etkin + ODA_SINIR.sessizMs, o.kuruldu + ODA_SINIR.omurMs), davetBitis: this.davetGecerli(o) ? o.davetBitis : null, degisim: o.degisim, bayt: this.bayt(o),
      uyeler: [...o.uyeler.values()].filter(x => !x.cikti).map(x => this.uyeGorunumu(x)), dosyalar: [...o.dosyalar.values()].filter(d => d.sira !== null && d.degisim > sonra && this.gorur(u, d)).map(d => this.dosyaGorunumu(d)) };
  }
  private bayt(o: Oda): number { return [...o.dosyalar.values()].reduce((n, d) => n + (d.sira === null || d.parcalar.size ? sifreliBoy(d.boy) : 0), 0); }
  private uyeGorunumu({ uye, rol, sira, kunye, durum, bagli, sonGorulme }: Uye): SunucuUyesi { return { uye, rol, sira, kunye, durum, bagli, sonGorulme }; }
  private dosyaGorunumu({ dosya, gonderen, tur, boy, ustveri, sira, degisim, hal }: Dosya): SunucuDosyasi { return { dosya, gonderen, tur, boy, ustveri, sira: sira!, degisim, hal }; }
  private gorur(u: Uye, d: Dosya): boolean { return u.rol === 'yonetmen' || d.tur !== 'donus' || d.gonderen === u.uye; }
  private davetGecerli(o: Oda): boolean { return o.davet !== null && o.davetBitis !== null && this.simdi < o.davetBitis; }
  private yay(id: string, o: Oda, ileti: SunucuIletisi, kime: (u: Uye) => boolean = () => true): void { for (const u of o.uyeler.values()) if (!u.cikti && kime(u)) this.soketler.get(`${id}/${u.uye}`)?.gonder(JSON.stringify(ileti)); }
  private uyeYay(id: string, o: Oda, u: Uye): void { this.yay(id, o, { t: 'uye', uye: this.uyeGorunumu(u) }); }
  private dosyaYay(id: string, o: Oda, d: Dosya): void { d.degisim = ++o.degisim; this.yay(id, o, { t: 'dosya', dosya: this.dosyaGorunumu(d) }, u => this.gorur(u, d)); }
  private odaSil(id: string): void { this.odalar.delete(id); for (const [k, s] of this.soketler) if (k.startsWith(`${id}/`)) s.kapat(ODA_KAPANIS.silindi); }

  private async isle(q: http.IncomingMessage, yontem: string, adres: string): Promise<unknown> {
    if (q.headers['resona-protokol'] !== String(ODA_PROTOKOL)) ret('surum');
    const u = new URL(adres, 'http://x'), [, v, ne, id = '', alt, kim = '', is, no, fazla] = u.pathname.split('/');
    if (v !== 'v1' || ne !== 'oda' || !HEX32.test(id) || fazla !== undefined) return ret('yok');
    if (yontem === 'POST' && alt === undefined) return this.kur(id, q);
    const o = this.odalar.get(id) ?? ret('yok');
    if (yontem === 'POST' && alt === 'uye' && !kim) return this.katil(id, o, q);
    const ben = this.uyesi(q, o, yontem === 'DELETE' && alt === 'uye' && (q.headers.authorization ?? '').startsWith(`Resona ${kim}.`));
    if (alt === undefined) {
      if (yontem === 'GET') { const s = u.searchParams.get('sonra') ?? '0'; return /^\d{1,15}$/.test(s) ? this.gorunum(o, ben, Number(s)) : ret('gecersiz'); }
      if (yontem !== 'DELETE') return ret('gecersiz');
      if (ben.rol !== 'yonetmen') ret('rol');
      this.odaSil(id);
      return {};
    }
    if (alt === 'davet' && yontem === 'POST') {
      if (ben.rol !== 'yonetmen') ret('rol');
      const { katilmaOzeti } = await this.json(q);
      if (typeof katilmaOzeti !== 'string' || !HEX64.test(katilmaOzeti)) return ret('gecersiz');
      if (o.davet !== katilmaOzeti || !this.davetGecerli(o)) { o.davet = katilmaOzeti; o.davetBitis = this.simdi + ODA_SINIR.davetMs; }
      return { davetBitis: o.davetBitis };
    }
    if (alt === 'uye' && yontem === 'DELETE') return this.cikar(id, o, ben, kim);
    if (alt !== 'dosya' || !HEX32.test(kim)) return ret('gecersiz');
    if (is === undefined && yontem === 'PUT') return this.baslat(o, ben, kim, await this.json(q));
    const d = o.dosyalar.get(kim);
    if (!d || !this.gorur(ben, d)) return ret('yok');
    if (is === 'parca' && yontem === 'GET') return d.sira === null ? ret('yok') : !d.parcalar.size ? ret('silindi') : d.parcalar.get(Number(no)) ?? ret('gecersiz');
    if (is === 'alindi' && yontem === 'POST') {
      if (ben.rol !== 'yonetmen') ret('rol');
      const { sonuc } = await this.json(q);
      if (d.tur !== 'donus' || d.sira === null || (sonuc !== 'tamam' && sonuc !== 'bozuk')) return ret('gecersiz');
      if (d.hal === 'duruyor') { d.hal = sonuc === 'tamam' ? 'alindi' : 'bozuk'; d.silinecek = this.simdi + 600_000; this.dosyaYay(id, o, d); }
      return {};
    }
    if (d.gonderen !== ben.uye) ret('rol');
    if (is === 'parca' && yontem === 'PUT') {
      const n = Number(no);
      if (d.sira !== null || !Number.isInteger(n) || n < 1 || n > parcaSayisi(d.boy) || q.headers['content-length'] !== String(parcaBoyu(d.boy, n))) return ret('gecersiz');
      const b = await this.govdeOku(q, ODA_SINIR.parca);
      if (b.length !== parcaBoyu(d.boy, n)) return ret('gecersiz');
      d.parcalar.set(n, b); d.ilerleme = this.simdi;
      return {};
    }
    if (is !== 'bitir' || yontem !== 'POST') return ret('gecersiz');
    if (d.sira !== null) return { sira: d.sira };
    if (d.parcalar.size !== parcaSayisi(d.boy)) return ret('gecersiz');
    d.sira = ++o.sira; o.etkin = this.simdi;
    if (d.tur !== 'donus') for (const e of o.dosyalar.values()) if (e !== d && e.tur === d.tur && e.sira !== null && e.hal !== 'silindi') e.silinecek ??= this.simdi + SAAT;
    this.dosyaYay(id, o, d);
    return { sira: d.sira };
  }
  private async kur(id: string, q: http.IncomingMessage): Promise<OdaGorunumu> {
    const m = /^ResonaKur ([0-9a-f]{64})$/.exec(q.headers.authorization ?? '');
    if (!m || !esit(ozet(m[1]!), this.kurmaOzeti)) return ret('yetki');
    const { uye, anahtarOzeti, katilmaOzeti, kunye } = await this.json(q);
    if (typeof uye !== 'string' || !HEX32.test(uye) || typeof anahtarOzeti !== 'string' || !HEX64.test(anahtarOzeti) || typeof katilmaOzeti !== 'string' || !HEX64.test(katilmaOzeti) || !this.kutuMu(kunye, ODA_SINIR.kunye)) return ret('gecersiz');
    const kuran = JSON.stringify([uye, anahtarOzeti, katilmaOzeti, kunye]), var_ = this.odalar.get(id), t = this.simdi;
    if (var_) return var_.kuran === kuran ? this.gorunum(var_, var_.uyeler.get(uye)!) : ret('farkli');
    const u: Uye = { uye, rol: 'yonetmen', sira: 1, kunye, durum: null, bagli: false, sonGorulme: 0, ozet: anahtarOzeti, cikti: null };
    const o: Oda = { kuran, davet: katilmaOzeti, davetBitis: t + ODA_SINIR.davetMs, kuruldu: t, etkin: t, degisim: 0, sira: 0, uyeSirasi: 1, uyeler: new Map([[uye, u]]), dosyalar: new Map() };
    this.odalar.set(id, o);
    return this.gorunum(o, u);
  }
  private kutuMu(x: unknown, enCok: number): x is string { return typeof x === 'string' && x.length <= enCok && KUTU.test(x); }
  private async katil(id: string, o: Oda, q: http.IncomingMessage): Promise<OdaGorunumu> {
    const { uye, anahtarOzeti, katilma, kunye } = await this.json(q);
    if (typeof uye !== 'string' || !HEX32.test(uye) || typeof anahtarOzeti !== 'string' || !HEX64.test(anahtarOzeti) || typeof katilma !== 'string' || !HEX32.test(katilma) || !this.kutuMu(kunye, ODA_SINIR.kunye)) return ret('gecersiz');
    const e = o.uyeler.get(uye);
    if (e) return !esit(e.ozet, anahtarOzeti) ? ret('farkli') : e.cikti ? ret('atildin') : this.gorunum(o, e);
    if (!this.davetGecerli(o) || !esit(ozet(katilma), o.davet!)) return ret('katilimKapali');
    if ([...o.uyeler.values()].filter(x => !x.cikti).length >= ODA_SINIR.uye) return ret('dolu');
    const u: Uye = { uye, rol: 'oyuncu', sira: ++o.uyeSirasi, kunye, durum: null, bagli: false, sonGorulme: 0, ozet: anahtarOzeti, cikti: null };
    o.uyeler.set(uye, u); this.uyeYay(id, o, u);
    return this.gorunum(o, u);
  }
  private cikar(id: string, o: Oda, ben: Uye, kim: string): object {
    if (ben.rol !== 'yonetmen' && kim !== ben.uye) return ret('rol');
    const u = o.uyeler.get(kim) ?? ret('gecersiz');
    if (u.rol === 'yonetmen') return ret('rol');
    if (u.cikti) return {};
    u.cikti = kim === ben.uye ? 'ayrildi' : 'atildi';
    if (u.cikti === 'atildi') { o.davet = null; o.davetBitis = null; }
    this.soketler.get(`${id}/${kim}`)?.kapat(ODA_KAPANIS.atildin);
    this.yay(id, o, { t: 'uyeGitti', uye: kim });
    return {};
  }
  private baslat(o: Oda, ben: Uye, dosya: string, g: Record<string, unknown>): DosyaBaslatYaniti {
    const { tur, boy, ustveri } = g;
    if ((tur !== 'gidis' && tur !== 'video' && tur !== 'donus') || typeof boy !== 'number' || !Number.isSafeInteger(boy) || boy < 1 || !this.kutuMu(ustveri, ODA_SINIR.ustveri)) return ret('gecersiz');
    if ((tur === 'donus') !== (ben.rol === 'oyuncu')) return ret('rol');
    if (boy > TUR_BOYU[tur]) return ret('buyuk');
    const e = o.dosyalar.get(dosya);
    if (e) return e.gonderen !== ben.uye || e.tur !== tur || e.boy !== boy || e.ustveri !== ustveri ? ret('farkli') : { bitti: e.sira !== null, sira: e.sira, var: [...e.parcalar.keys()].sort((a, b) => a - b) };
    if (o.dosyalar.size >= ODA_SINIR.dosyaSatiri || this.bayt(o) + sifreliBoy(boy) > ODA_SINIR.odaBayt) return ret('kota');
    if ([...o.dosyalar.values()].filter(d => d.sira === null).length >= ODA_SINIR.acikDosya) return ret('yavas');
    o.dosyalar.set(dosya, { dosya, gonderen: ben.uye, tur, boy, ustveri, sira: null, degisim: 0, hal: 'duruyor', parcalar: new Map(), silinecek: null, ilerleme: this.simdi });
    return { bitti: false, sira: null, var: [] };
  }

  private yukselt(q: http.IncomingMessage, s: Duplex, bas: Buffer): void {
    const yol = q.url ?? '/', ariza = this.arizaBul('GET', yol), kayit: SahteIstek = { yontem: 'GET', yol, durum: null, ariza: ariza?.ne ?? null, basliklar: q.headers };
    this.istekler.push(kayit); s.on('error', () => s.destroy());
    const reddet = (durum: number, govde: string, basliklar = `Resona-Protokol: ${ODA_PROTOKOL}\r\n`): void => { kayit.durum = durum; s.end(`HTTP/1.1 ${durum} ${http.STATUS_CODES[durum]}\r\n${basliklar}Content-Length: ${Buffer.byteLength(govde)}\r\nConnection: close\r\n\r\n${govde}`); };
    if (ariza?.ne === 'kopar' || ariza?.ne === 'yanitKayip' || ariza?.ne === 'yarim') { s.destroy(); return; }
    if (ariza?.ne === 'basliksiz404') return reddet(404, '{"kod":"yok","tekrar":false}', '');
    if (ariza?.ne === 'html') return reddet(ariza.durum ?? 200, '<!doctype html>', '');
    try {
      if (ariza?.ne === 'hata') throw new Hata(ariza.kod, ariza.bekleSn);
      if (q.headers['resona-protokol'] !== String(ODA_PROTOKOL)) ret('surum');
      const m = /^\/v1\/oda\/([0-9a-f]{32})\/bag$/.exec(yol), anahtar = q.headers['sec-websocket-key'], o = this.odalar.get(m?.[1] ?? '') ?? ret('yok'), u = this.uyesi(q, o), id = m![1]!, k = `${id}/${u.uye}`;
      if (!anahtar || q.headers['sec-websocket-version'] !== '13') return reddet(400, '');
      const ac = (): void => {
        if (s.destroyed || this.odalar.get(id) !== o || u.cikti) { s.destroy(); return; }
        kayit.durum = 101;
        s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nResona-Protokol: ${ODA_PROTOKOL}\r\nSec-WebSocket-Accept: ${createHash('sha1').update(`${anahtar}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')}\r\n\r\n`);
        const eski = this.soketler.get(k), yeni: Soket = new Soket(s, bas, (metin, boy) => this.ileti(id, o, u, yeni, metin, boy), () => { if (this.soketler.get(k) !== yeni) return; this.soketler.delete(k); u.bagli = false; u.sonGorulme = this.simdi; if (!u.cikti) this.uyeYay(id, o, u); });
        this.soketler.set(k, yeni); eski?.kapat(ODA_KAPANIS.baskaYerde);
        u.bagli = true; u.sonGorulme = o.etkin = this.simdi; this.uyeYay(id, o, u);
      };
      if (ariza?.ne === 'gecik') setTimeout(ac, ariza.ms); else ac();
    } catch (h) { if (!(h instanceof Hata)) throw h; reddet(DURUM[h.hata.kod], JSON.stringify(h.hata)); }
  }
  private ileti(id: string, o: Oda, u: Uye, s: Soket, metin: string | null, boy: number): void {
    if (metin === YOKLAMA) { s.gonder(YOKLAMA_YANITI); return; }
    const t = this.simdi;
    while (s.zamanlar.length && t - s.zamanlar[0]! >= ODA_SINIR.iletiMs) s.zamanlar.shift();
    if (metin === null || boy > ODA_SINIR.ws || s.zamanlar.push(t) > ODA_SINIR.iletiSayisi) { s.kapat(ODA_KAPANIS.kural); return; }
    let x: { t?: unknown; durum?: unknown } | null;
    try { x = JSON.parse(metin) as typeof x; } catch { s.kapat(ODA_KAPANIS.kural); return; }
    if (x?.t !== 'durum') return;
    if (!this.kutuMu(x.durum, ODA_SINIR.durum)) { s.kapat(ODA_KAPANIS.kural); return; }
    u.durum = x.durum; this.uyeYay(id, o, u);
  }
}
export const odaSahteAc = (kurma: string): Promise<OdaSahte> => new OdaSahte(kurma).basla();
