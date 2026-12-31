import { DurableObject } from 'cloudflare:workers';
import {
  ODA_KAPANIS, ODA_SINIR, YOKLAMA, YOKLAMA_YANITI, type DosyaAlindiIstegi, type DosyaBaslatIstegi, type DosyaBaslatYaniti, type DosyaBitirYaniti, type OdaDavetIstegi,
  type OdaDosyaHali, type OdaDosyaTuru, type OdaGorunumu, type OdaKatilIstegi, type OdaKurIstegi, type OdaRolu, type SunucuDosyasi, type SunucuIletisi, type SunucuUyesi,
} from '../../src/ortak/oda.ts';
import type { Kisi, Ortam } from './index.ts';
import { ayni, BASLIK, gunluk, hataYaniti, kutuMu, parcaBoyu, parcaSayisi, Red, redOku, sifreliBoy, type Sonuc } from './ortak.ts';

const SUPURME = 120_000, TAKILI = 86_400_000, ALINAN = 600_000, ESKI = 3_600_000, YENIDEN = 60_000, TOPLU = 1000;
const SEMA = `
CREATE TABLE oda (oda TEXT NOT NULL, kurKatilma TEXT NOT NULL, katilmaOzeti TEXT NOT NULL, davetBitis INTEGER, kuruldu INTEGER NOT NULL, etkin INTEGER NOT NULL,
  uyeSirasi INTEGER NOT NULL, dosyaSirasi INTEGER NOT NULL, degisim INTEGER NOT NULL, siliniyor INTEGER NOT NULL);
CREATE TABLE uye (uye TEXT PRIMARY KEY, rol TEXT NOT NULL, sira INTEGER NOT NULL, ozet TEXT NOT NULL, kunye TEXT NOT NULL, durum TEXT,
  sonGorulme INTEGER NOT NULL, bagli INTEGER NOT NULL, cikti INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE dosya (dosya TEXT PRIMARY KEY, gonderen TEXT NOT NULL, tur TEXT NOT NULL, boy INTEGER NOT NULL, ustveri TEXT NOT NULL, sira INTEGER, degisim INTEGER NOT NULL,
  hal TEXT NOT NULL, yukleme TEXT, ilerleme INTEGER NOT NULL, sil INTEGER, nesne INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE parca (dosya TEXT NOT NULL, no INTEGER NOT NULL, etag TEXT NOT NULL, PRIMARY KEY (dosya, no)) WITHOUT ROWID;`;

type OdaSatiri = {
  oda: string; kurKatilma: string; katilmaOzeti: string; davetBitis: number | null; kuruldu: number; etkin: number;
  uyeSirasi: number; dosyaSirasi: number; degisim: number; siliniyor: number;
};
type UyeSatiri = { uye: string; rol: OdaRolu; sira: number; ozet: string; kunye: string; durum: string | null; sonGorulme: number; bagli: number; cikti: number };
type DosyaSatiri = {
  dosya: string; gonderen: string; tur: OdaDosyaTuru; boy: number; ustveri: string; sira: number | null; degisim: number; hal: OdaDosyaHali;
  yukleme: string | null; ilerleme: number; sil: number | null; nesne: number;
};
type Ek = { uye: string; bas: number };

const TUR_SINIRI = { gidis: ODA_SINIR.gidisBayt, video: ODA_SINIR.videoBayt, donus: ODA_SINIR.donusBayt };
const bitisi = (o: OdaSatiri): number => Math.min(o.etkin + ODA_SINIR.sessizMs, o.kuruldu + ODA_SINIR.omurMs);
const dosyasi = (d: DosyaSatiri): SunucuDosyasi =>
  ({ dosya: d.dosya, gonderen: d.gonderen, tur: d.tur, boy: d.boy, ustveri: d.ustveri, sira: d.sira!, degisim: d.degisim, hal: d.hal });
const gorur = (u: UyeSatiri, d: DosyaSatiri): boolean => u.rol === 'yonetmen' || d.tur !== 'donus' || d.gonderen === u.uye;

export class Oda extends DurableObject<Ortam> {
  protected kurulu: boolean;
  private bekle = 0;
  private kilitler = new Map<string, Promise<unknown>>();
  private iletiler = new Map<string, number[]>();

  constructor(ctx: DurableObjectState, env: Ortam) {
    super(ctx, env);
    this.kurulu = this.satirlar("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'oda'").length > 0;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(YOKLAMA, YOKLAMA_YANITI));
  }

  protected simdi(): number { return Date.now(); }
  protected alarmYaz(zaman: number): Promise<void> { return this.ctx.storage.setAlarm(zaman); }
  protected async alarmOku(): Promise<number | null> { return this.ctx.storage.getAlarm(); }

  protected satirlar<T>(sorgu: string, ...v: (string | number | null)[]): T[] { return this.ctx.storage.sql.exec(sorgu, ...v).toArray() as T[]; }
  protected yaz(sorgu: string, ...v: (string | number | null)[]): void { this.ctx.storage.sql.exec(sorgu, ...v); }
  private oda(): OdaSatiri {
    const o = this.kurulu ? this.satirlar<OdaSatiri>('SELECT * FROM oda')[0] : undefined;
    if (!o || o.siliniyor) throw new Red('yok');
    return o;
  }
  private uye(uye: string): UyeSatiri | undefined { return this.satirlar<UyeSatiri>('SELECT * FROM uye WHERE uye = ?', uye)[0]; }
  private dosya(dosya: string): DosyaSatiri | undefined { return this.satirlar<DosyaSatiri>('SELECT * FROM dosya WHERE dosya = ?', dosya)[0]; }
  private kim(k: Kisi, rol?: OdaRolu): UyeSatiri {
    this.oda();
    const u = this.uye(k.uye);
    if (!u || !ayni(u.ozet, k.ozet)) throw new Red('yetki');
    if (u.cikti) throw new Red('atildin');
    if (rol && u.rol !== rol) throw new Red('rol');
    return u;
  }
  private gonderilen(k: Kisi, dosya: string): DosyaSatiri {
    this.kim(k);
    const d = this.dosya(dosya);
    if (!d) throw new Red('bastan');
    if (d.gonderen !== k.uye) throw new Red('rol');
    if (d.sira === null && !d.ilerleme) throw new Red('bastan');
    return d;
  }
  private anahtar(dosya: string): string { return `o/${this.satirlar<OdaSatiri>('SELECT * FROM oda')[0]!.oda}/${dosya}`; }
  private degisim(): number { return this.satirlar<{ degisim: number }>('UPDATE oda SET degisim = degisim + 1 RETURNING degisim')[0]!.degisim; }
  private bayt(): number { return this.satirlar<{ boy: number }>('SELECT boy FROM dosya WHERE nesne = 1 AND (sira IS NOT NULL OR ilerleme > 0)').reduce((n, d) => n + sifreliBoy(d.boy), 0); }

  private async yanitla<T>(uc: string, f: () => T | Promise<T>): Promise<Sonuc<T>> {
    try { return { deger: await f() }; } catch (e) { return { hata: redOku(e, uc) }; }
  }
  private async kilitle<T>(dosya: string, f: () => Promise<T>): Promise<T> {
    const is = (this.kilitler.get(dosya) ?? Promise.resolve()).then(f), son = is.catch(() => {});
    this.kilitler.set(dosya, son);
    try { return await is; } finally { if (this.kilitler.get(dosya) === son) this.kilitler.delete(dosya); }
  }

  private soketler(uye?: string): WebSocket[] { return this.ctx.getWebSockets(uye).filter(s => s.readyState === WebSocket.OPEN); }
  private uyesi(u: UyeSatiri): SunucuUyesi {
    return { uye: u.uye, rol: u.rol, sira: u.sira, kunye: u.kunye, durum: u.durum, bagli: this.soketler(u.uye).length > 0, sonGorulme: u.sonGorulme };
  }
  private yay(ileti: SunucuIletisi, kime: (u: UyeSatiri) => boolean = () => true): void {
    const metin = JSON.stringify(ileti);
    for (const u of this.satirlar<UyeSatiri>('SELECT * FROM uye WHERE cikti = 0')) if (kime(u)) for (const s of this.soketler(u.uye)) try { s.send(metin); } catch { continue; }
  }
  private uyeYay(uye: string): void { this.yay({ t: 'uye', uye: this.uyesi(this.uye(uye)!) }); }
  private dosyaYay(dosya: string): void { const d = this.dosya(dosya)!; this.yay({ t: 'dosya', dosya: dosyasi(d) }, u => gorur(u, d)); }
  private kes(soketler: WebSocket[], kod?: number): void { for (const s of soketler) try { s.close(kod); } catch { continue; } }
  private kopanlar(son = this.simdi()): void {
    for (const { uye } of this.satirlar<UyeSatiri>('SELECT * FROM uye WHERE bagli = 1')) if (!this.soketler(uye).length) {
      this.yaz('UPDATE uye SET bagli = 0, sonGorulme = max(sonGorulme, ?) WHERE uye = ?', son, uye);
      this.iletiler.delete(uye);
      if (!this.uye(uye)!.cikti) this.uyeYay(uye);
    }
  }
  private gorunus(u: UyeSatiri, sonra: number): OdaGorunumu {
    const o = this.oda();
    return {
      saat: this.simdi(), bitis: bitisi(o), davetBitis: o.davetBitis, degisim: o.degisim, bayt: this.bayt(),
      uyeler: this.satirlar<UyeSatiri>('SELECT * FROM uye WHERE cikti = 0 ORDER BY sira').map(x => this.uyesi(x)),
      dosyalar: this.satirlar<DosyaSatiri>('SELECT * FROM dosya WHERE sira IS NOT NULL AND degisim > ? ORDER BY degisim', sonra).filter(d => gorur(u, d)).map(dosyasi),
    };
  }

  kur(oda: string, i: OdaKurIstegi): Promise<Sonuc<OdaGorunumu>> {
    return this.yanitla('kur', async () => {
      if (this.kurulu) {
        const o = this.oda(), u = this.uye(i.uye);
        if (!u || u.rol !== 'yonetmen' || u.kunye !== i.kunye || !ayni(u.ozet, i.anahtarOzeti) || !ayni(o.kurKatilma, i.katilmaOzeti)) throw new Red('farkli');
        return this.gorunus(u, 0);
      }
      const t = this.simdi();
      this.ctx.storage.transactionSync(() => {
        this.yaz(SEMA);
        this.yaz('INSERT INTO oda VALUES (?, ?, ?, ?, ?, ?, 1, 0, 0, 0)', oda, i.katilmaOzeti, i.katilmaOzeti, t + ODA_SINIR.davetMs, t, t);
        this.yaz("INSERT INTO uye VALUES (?, 'yonetmen', 1, ?, ?, NULL, 0, 0, 0)", i.uye, i.anahtarOzeti, i.kunye);
      });
      this.kurulu = true;
      await this.alarmKur();
      return this.gorunus(this.uye(i.uye)!, 0);
    });
  }
  katil(i: Omit<OdaKatilIstegi, 'katilma'>, katilmaOzeti: string): Promise<Sonuc<OdaGorunumu>> {
    return this.yanitla('katil', () => {
      const o = this.oda(), olan = this.uye(i.uye);
      if (olan && ayni(olan.ozet, i.anahtarOzeti)) return this.gorunus(this.kim({ uye: i.uye, ozet: i.anahtarOzeti }), 0);
      if (o.davetBitis === null || o.davetBitis <= this.simdi() || !ayni(o.katilmaOzeti, katilmaOzeti)) throw new Red('katilimKapali');
      if (olan) throw new Red('farkli');
      if (this.satirlar('SELECT uye FROM uye WHERE cikti = 0').length >= ODA_SINIR.uye) throw new Red('dolu');
      this.ctx.storage.transactionSync(() => {
        this.yaz('UPDATE oda SET uyeSirasi = uyeSirasi + 1');
        this.yaz("INSERT INTO uye VALUES (?, 'oyuncu', ?, ?, ?, NULL, 0, 0, 0)", i.uye, o.uyeSirasi + 1, i.anahtarOzeti, i.kunye);
      });
      this.uyeYay(i.uye);
      return this.gorunus(this.uye(i.uye)!, 0);
    });
  }
  gorunum(k: Kisi, sonra: number): Promise<Sonuc<OdaGorunumu>> { return this.yanitla('gorunum', () => this.gorunus(this.kim(k), sonra)); }
  davet(k: Kisi, i: OdaDavetIstegi): Promise<Sonuc<{ davetBitis: number }>> {
    return this.yanitla('davet', () => {
      this.kim(k, 'yonetmen');
      const o = this.oda(), t = this.simdi();
      if (o.davetBitis !== null && o.davetBitis > t && ayni(o.katilmaOzeti, i.katilmaOzeti)) return { davetBitis: o.davetBitis };
      this.yaz('UPDATE oda SET katilmaOzeti = ?, davetBitis = ?', i.katilmaOzeti, t + ODA_SINIR.davetMs);
      return { davetBitis: t + ODA_SINIR.davetMs };
    });
  }
  uyeSil(k: Kisi, uye: string): Promise<Sonuc<object>> {
    return this.yanitla('uyeSil', async () => {
      this.oda();
      const ben = this.uye(k.uye), hedef = this.uye(uye);
      if (ben?.cikti && ben.uye === uye && ayni(ben.ozet, k.ozet)) return {};
      const { rol } = this.kim(k);
      if (rol === 'yonetmen' ? uye === k.uye : uye !== k.uye) throw new Red('rol');
      if (!hedef) throw new Red('gecersiz');
      if (hedef.cikti) return {};
      this.ctx.storage.transactionSync(() => {
        this.yaz('UPDATE uye SET cikti = 1, bagli = 0, durum = NULL WHERE uye = ?', uye);
        this.yaz('UPDATE dosya SET ilerleme = 0 WHERE gonderen = ? AND sira IS NULL', uye);
        if (rol === 'yonetmen') this.yaz('UPDATE oda SET davetBitis = NULL');
      });
      this.kes(this.soketler(uye), ODA_KAPANIS.atildin);
      this.yay({ t: 'uyeGitti', uye });
      await this.alarmKur();
      return {};
    });
  }
  kapat(k: Kisi): Promise<Sonuc<object>> {
    return this.yanitla('kapat', async () => {
      this.kim(k, 'yonetmen');
      this.siliniyor();
      await this.alarmYaz(this.simdi());
      return {};
    });
  }

  baslat(k: Kisi, dosya: string, i: DosyaBaslatIstegi): Promise<Sonuc<DosyaBaslatYaniti>> {
    return this.yanitla('baslat', () => this.kilitle(dosya, async () => {
      const u = this.kim(k), d = this.dosya(dosya);
      if ((i.tur === 'donus') !== (u.rol === 'oyuncu')) throw new Red('rol');
      if (d) {
        if (d.gonderen !== k.uye || d.tur !== i.tur || d.boy !== i.boy || d.ustveri !== i.ustveri) throw new Red('farkli');
        if (d.sira !== null) return { bitti: true, sira: d.sira, var: Array.from({ length: parcaSayisi(d.boy) }, (_, n) => n + 1) };
        if (!d.ilerleme) throw new Red('bastan');
      } else {
        if (i.boy > TUR_SINIRI[i.tur]) throw new Red('buyuk');
        this.ctx.storage.transactionSync(() => {
          if (i.tur !== 'donus') this.yaz('UPDATE dosya SET ilerleme = 0 WHERE gonderen = ? AND tur = ? AND sira IS NULL', k.uye, i.tur);
          if (this.satirlar('SELECT dosya FROM dosya WHERE gonderen = ? AND sira IS NULL AND ilerleme > 0', k.uye).length >= ODA_SINIR.acikDosya) throw new Red('yavas', 60);
          if (this.satirlar("SELECT dosya FROM dosya WHERE hal <> 'silindi'").length >= ODA_SINIR.dosyaSatiri || this.bayt() + sifreliBoy(i.boy) > ODA_SINIR.odaBayt) throw new Red('kota');
          this.yaz("INSERT INTO dosya VALUES (?, ?, ?, ?, ?, NULL, 0, 'duruyor', NULL, ?, NULL, 1)", dosya, k.uye, i.tur, i.boy, i.ustveri, this.simdi());
        });
        await this.alarmKur();
      }
      if (!d?.yukleme) {
        const { uploadId } = await this.env.DEPO.createMultipartUpload(this.anahtar(dosya));
        this.yaz('UPDATE dosya SET yukleme = ? WHERE dosya = ?', uploadId, dosya);
      }
      return { bitti: false, sira: null, var: this.satirlar<{ no: number }>('SELECT no FROM parca WHERE dosya = ? ORDER BY no', dosya).map(p => p.no) };
    }));
  }
  parcaIzni(k: Kisi, dosya: string, no: number): Promise<Sonuc<{ yukleme: string | null; boy: number }>> {
    return this.yanitla('parcaIzni', () => {
      const d = this.gonderilen(k, dosya);
      if (no > parcaSayisi(d.boy)) throw new Red('gecersiz');
      if (d.sira === null && d.yukleme === null) throw new Red('bastan');
      return { yukleme: d.sira === null ? d.yukleme : null, boy: parcaBoyu(d.boy, no) };
    });
  }
  parcaYaz(k: Kisi, dosya: string, no: number, yukleme: string, etag: string): Promise<Sonuc<object>> {
    return this.yanitla('parcaYaz', () => {
      const d = this.gonderilen(k, dosya);
      if (d.sira !== null) return {};
      if (d.yukleme !== yukleme) throw new Red('bastan');
      this.yaz('INSERT OR REPLACE INTO parca VALUES (?, ?, ?)', dosya, no, etag);
      this.yaz('UPDATE dosya SET ilerleme = ? WHERE dosya = ?', this.simdi(), dosya);
      return {};
    });
  }
  bitir(k: Kisi, dosya: string): Promise<Sonuc<DosyaBitirYaniti>> {
    return this.yanitla('bitir', () => this.kilitle(dosya, async () => {
      const d = this.gonderilen(k, dosya);
      if (d.sira !== null) return { sira: d.sira };
      if (d.yukleme === null) throw new Red('bastan');
      const parcalar = this.satirlar<{ no: number; etag: string }>('SELECT no, etag FROM parca WHERE dosya = ? ORDER BY no', dosya);
      if (parcalar.length !== parcaSayisi(d.boy)) throw new Red('gecersiz');
      const anahtar = this.anahtar(dosya), y = this.env.DEPO.resumeMultipartUpload(anahtar, d.yukleme);
      try { await y.complete(parcalar.map(p => ({ partNumber: p.no, etag: p.etag }))); } catch {
        if ((await this.env.DEPO.head(anahtar))?.size !== sifreliBoy(d.boy)) {
          const { uploadId } = await this.env.DEPO.createMultipartUpload(anahtar);
          this.ctx.storage.transactionSync(() => {
            this.yaz('DELETE FROM parca WHERE dosya = ?', dosya);
            this.yaz('UPDATE dosya SET yukleme = ?, ilerleme = iif(ilerleme, ?, 0) WHERE dosya = ?', uploadId, this.simdi(), dosya);
          });
          await y.abort().catch(() => {});
          throw new Red('bastan');
        }
      }
      const t = this.simdi(), sira = this.ctx.storage.transactionSync(() => {
        const { dosyaSirasi } = this.satirlar<OdaSatiri>('UPDATE oda SET dosyaSirasi = dosyaSirasi + 1, etkin = ? RETURNING *', t)[0]!;
        this.yaz('UPDATE dosya SET sira = ?, degisim = ?, yukleme = NULL WHERE dosya = ?', dosyaSirasi, this.degisim(), dosya);
        this.yaz('DELETE FROM parca WHERE dosya = ?', dosya);
        if (d.tur !== 'donus') this.yaz('UPDATE dosya SET sil = ? WHERE tur = ? AND sira < ? AND nesne = 1 AND sil IS NULL', t + ESKI, d.tur, dosyaSirasi);
        return dosyaSirasi;
      });
      this.dosyaYay(dosya);
      await this.alarmKur();
      return { sira };
    }));
  }
  parcaOku(k: Kisi, dosya: string, no: number): Promise<Sonuc<{ bas: number; boy: number }>> {
    return this.yanitla('parcaOku', () => {
      const u = this.kim(k), d = this.dosya(dosya);
      if (!d) throw new Red('silindi');
      if (!gorur(u, d)) throw new Red('rol');
      if (d.sira === null || no > parcaSayisi(d.boy)) throw new Red('gecersiz');
      if (!d.nesne) throw new Red('silindi');
      return { bas: (no - 1) * ODA_SINIR.parca, boy: parcaBoyu(d.boy, no) };
    });
  }
  alindi(k: Kisi, dosya: string, i: DosyaAlindiIstegi): Promise<Sonuc<object>> {
    return this.yanitla('alindi', async () => {
      this.kim(k, 'yonetmen');
      const d = this.dosya(dosya);
      if (!d) throw new Red('silindi');
      if (d.tur !== 'donus' || d.sira === null) throw new Red('gecersiz');
      if (d.hal !== 'duruyor') return {};
      this.yaz('UPDATE dosya SET hal = ?, sil = ?, degisim = ? WHERE dosya = ?', i.sonuc === 'tamam' ? 'alindi' : 'bozuk', this.simdi() + ALINAN, this.degisim(), dosya);
      this.dosyaYay(dosya);
      await this.alarmKur();
      return {};
    });
  }

  override async fetch(i: Request): Promise<Response> {
    try {
      const { uye } = this.kim({ uye: i.headers.get('uye') ?? '', ozet: i.headers.get('ozet') ?? '' });
      if (this.soketler().length >= ODA_SINIR.baglanti) throw new Red('yavas', 10);
      const { 0: istemci, 1: soket } = new WebSocketPair(), eski = this.soketler(uye), t = this.simdi();
      this.ctx.acceptWebSocket(soket, [uye]);
      soket.serializeAttachment({ uye, bas: t } satisfies Ek);
      this.kes(eski, ODA_KAPANIS.baskaYerde);
      this.iletiler.delete(uye);
      this.yaz('UPDATE oda SET etkin = ?', t);
      this.yaz('UPDATE uye SET bagli = 1, sonGorulme = ? WHERE uye = ?', t, uye);
      this.uyeYay(uye);
      await this.alarmKur();
      return new Response(null, { status: 101, webSocket: istemci, headers: BASLIK });
    } catch (e) { return hataYaniti(redOku(e, 'bag')); }
  }
  override webSocketMessage(s: WebSocket, ileti: string | ArrayBuffer): void {
    if (!this.kurulu || s.readyState !== WebSocket.OPEN) return;
    const { uye } = s.deserializeAttachment() as Ek, t = this.simdi(), son = (this.iletiler.get(uye) ?? []).filter(x => t - x < ODA_SINIR.iletiMs);
    this.iletiler.set(uye, [...son, t]);
    if (son.length >= ODA_SINIR.iletiSayisi || typeof ileti !== 'string' || ileti.length > ODA_SINIR.ws || new TextEncoder().encode(ileti).byteLength > ODA_SINIR.ws) return this.kural(s);
    let v: { t?: unknown; durum?: unknown } | null;
    try { v = JSON.parse(ileti) as typeof v; } catch { return; }
    if (v?.t !== 'durum' || typeof v.durum !== 'string') return;
    if (v.durum.length > ODA_SINIR.durum) return this.kural(s);
    if (!kutuMu(v.durum, ODA_SINIR.durum)) return;
    this.yaz('UPDATE uye SET durum = ?, sonGorulme = ? WHERE uye = ?', v.durum, t, uye);
    this.uyeYay(uye);
  }
  private kural(s: WebSocket): void { this.kes([s], ODA_KAPANIS.kural); this.kopanlar(); }
  override webSocketClose(s: WebSocket): void { this.kes([s]); if (this.kurulu) this.kopanlar(); }
  override webSocketError(): void { if (this.kurulu) this.kopanlar(); }

  private siliniyor(): void {
    this.yaz('UPDATE oda SET siliniyor = 1');
    this.kes(this.soketler(), ODA_KAPANIS.silindi);
  }
  protected async alarmKur(): Promise<void> {
    if (!this.kurulu) return;
    const o = this.satirlar<OdaSatiri>('SELECT * FROM oda')[0]!, t = this.simdi();
    const { sil, ilerleme } = this.satirlar<{ sil: number | null; ilerleme: number | null }>('SELECT min(sil) AS sil, min(CASE WHEN sira IS NULL THEN ilerleme END) AS ilerleme FROM dosya')[0]!;
    const bagli = this.soketler().length > 0 || this.satirlar('SELECT uye FROM uye WHERE bagli = 1').length > 0;
    const hedef = Math.max(this.bekle, t, o.siliniyor ? t : Math.min(bitisi(o), sil ?? Infinity, ilerleme === null ? Infinity : ilerleme + TAKILI, bagli ? t + SUPURME : Infinity));
    const kurulan = await this.alarmOku();
    if (kurulan === null || hedef < kurulan) await this.alarmYaz(hedef);
  }
  override async alarm(): Promise<void> {
    if (!this.kurulu) return;
    this.bekle = 0;
    try { await this.supur(); } catch { this.bekle = this.simdi() + YENIDEN; gunluk('alarm', 'ic'); }
    await this.alarmKur();
  }
  private async supur(): Promise<void> {
    const t = this.simdi(), o = this.satirlar<OdaSatiri>('SELECT * FROM oda')[0]!;
    if (!o.siliniyor && bitisi(o) <= t) this.siliniyor();
    if (o.siliniyor || bitisi(o) <= t) return this.odaSil();
    for (const s of this.soketler()) {
      const son = this.ctx.getWebSocketAutoResponseTimestamp(s)?.getTime() ?? (s.deserializeAttachment() as Ek).bas;
      if (t - son > SUPURME) { this.kes([s], 1000); this.kopanlar(son); }
    }
    this.kopanlar();
    const silinecek = this.satirlar<DosyaSatiri>('SELECT * FROM dosya WHERE sil <= ? AND nesne = 1 LIMIT ?', t, TOPLU);
    if (silinecek.length) {
      await this.env.DEPO.delete(silinecek.map(d => this.anahtar(d.dosya)));
      for (const d of silinecek) {
        this.yaz('UPDATE dosya SET nesne = 0, sil = NULL WHERE dosya = ?', d.dosya);
        if (d.tur === 'donus') continue;
        this.yaz("UPDATE dosya SET hal = 'silindi', degisim = ? WHERE dosya = ?", this.degisim(), d.dosya);
        this.dosyaYay(d.dosya);
      }
    }
    for (const { dosya } of this.satirlar<DosyaSatiri>('SELECT * FROM dosya WHERE sira IS NULL AND ilerleme <= ?', t - TAKILI)) await this.kilitle(dosya, async () => {
      const d = this.dosya(dosya);
      if (!d || d.sira !== null || d.ilerleme > t - TAKILI) return;
      await this.birak(d);
      await this.env.DEPO.delete(this.anahtar(dosya));
      this.yaz('DELETE FROM parca WHERE dosya = ?', dosya);
      this.yaz('DELETE FROM dosya WHERE dosya = ?', dosya);
    });
  }
  private async birak(d: DosyaSatiri): Promise<void> {
    if (d.yukleme === null) return;
    try { await this.env.DEPO.resumeMultipartUpload(this.anahtar(d.dosya), d.yukleme).abort(); } catch (e) {
      if (!/10024|does not exist/.test(e instanceof Error ? e.message : '')) throw e;
    }
  }
  private async odaSil(): Promise<void> {
    await Promise.all(this.kilitler.values());
    for (const d of this.satirlar<DosyaSatiri>('SELECT * FROM dosya WHERE sira IS NULL')) await this.birak(d);
    for (const on = this.anahtar(''); ;) {
      const { objects, truncated } = await this.env.DEPO.list({ prefix: on, limit: TOPLU });
      if (objects.length) await this.env.DEPO.delete(objects.map(n => n.key));
      if (!truncated) break;
    }
    this.kes(this.soketler(), ODA_KAPANIS.silindi);
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.kurulu = false;
  }
}
