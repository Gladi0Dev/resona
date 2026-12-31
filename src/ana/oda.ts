import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ODA_SURE, type DavetBilgisi, type OdaAcAyari, type OdaHatasi, type OdaKatilimi, type OdaKurulumu, type OdaNedeni } from '../ortak/oda.ts';
import type { GidisManifesti } from '../ortak/paket.ts';
import type { Kimlik, Proje } from '../ortak/proje.ts';
import type { KopruOlay } from '../ortak/sozlesme.ts';
import { anahtarlariTuret, davetMetni, davetOku, gidisUyarla, kunyeKutula, odaAdi, OdaMetniHatasi, ozetHex, sunucuGecerli, sunucuKoduOku, yeniOdaKimligi, YANIT, type Davet, type OdaYaniti, type SunucuKodu } from '../cekirdek/oda.ts';
import { geriGelenSahipsizler, paketBagi } from '../cekirdek/paket.ts';
import { KullaniciHatasi } from './ipc.ts';
import { Durduruldu, type OdaTasiyici } from './oda-ag.ts';
import { Canli, EN_COK_VIDEO, type OdaOrtami, type OdaSureleri } from './oda-canli.ts';
import { Defter, defterOku, odaKaydiOku, odaKaydiYaz, odaKayitlari, odaKlasoru, odaSil, sirlariAc, sirlariKapat, sunucuKaydiOku, sunucuKaydiYaz, videoKlasoru, type Kasa, type OdaKaydi, type OdaSirlari } from './oda-dosya.ts';
import { projeKunyesi, type Oturum } from './oturum.ts';
import { paketiIsle } from './paket.ts';
import { klasorYoluVar } from './video-yolu.ts';

export interface OdaDis {
  kok: string; tasiyici: () => OdaTasiyici; kasa: Kasa; yerel: boolean; hiz: number; pano: { oku(): Promise<string>; yaz(metin: string): Promise<void> };
  yay(o: KopruOlay): void; oturum(): Oturum | null; engel(o: Oturum, kendi: number): boolean; caliyor(): boolean; kayitta(): boolean; ayniKlasor(a: string, b: string): boolean;
  hedefAc(m: GidisManifesti): Promise<{ o: Oturum; yeni: boolean; uygula: boolean }>; bosuKaldir(o: Oturum): Promise<void>;
}
const DAVET_PAYI = 86_400_000, IS_MS = 120_000, EN_COK_PANO = 4_000_000, EN_COK_DAVET = 20, YINE_MS = 60_000, EN_COK_YOGUN_SN = 15, BITEN: readonly (OdaNedeni | null)[] = ['kapandi', 'atildin', 'anahtarYok'];
const ILETI: Record<string, string> = {
  davetYok: 'Davet bulunamadı. Daveti yapıştır.', davetBozuk: 'Davet eksik kopyalanmış. İletinin tamamını kopyalayıp yeniden yapıştır.', kodBozuk: 'Sunucu kodu eksik ya da yanlış. Tamamını kopyalayıp yeniden yapıştır.', katilimKapali: 'Bu davetin süresi dolmuş. Yönetmenden yenisini iste.',
  yok: 'Bu oda kapatılmış.', dolu: 'Oda dolu. Yönetmene haber ver.', ulasilamadi: 'Sunucuya ulaşılamadı. İnternetini denetle, yeniden dene.', yetki: 'Sunucu bu kodu kabul etmedi. Kodu yeniden yapıştır.', benim: 'Bu odayı sen açtın.', surum: 'Bu oda daha yeni bir Resona istiyor. Önce Resona’yı güncelle.',
  replikYok: 'Projede henüz replik yok. Önce altyazıyı ekle.', paketYok: 'Yönetmen daha replikleri göndermedi. Biraz sonra yeniden dene.', baskaOda: 'Bu proje zaten bir odada.', buyuk: 'Video 6 GB’tan büyük. Daha küçük bir kopya ekle ya da videosuz aç.',
  rol: 'Bunu yalnız odayı açan kişi yapabilir.', odaYok: 'Bu proje bir odada değil.', karakterYok: 'En az bir karakter seç.', kota: 'Odadaki yer doldu. Yönetmen gelen kayıtları alınca açılır.', atildin: 'Yönetmen seni odadan çıkardı. Kayıtların bu bilgisayarda duruyor.', gonderilemedi: 'Replikler odaya gönderilemedi. Yeniden dene.', videoYok: 'Projede video yok.',
  yogun: 'Sunucu şu anda yoğun. Birazdan yeniden dene.', yer: 'Diskte yer kalmadı. Yer açıp yeniden dene.', eklenmedi: 'Gelen kayıtlar daha projeye eklenmedi. Birazdan yeniden dene.',
};
const hata = (kod: keyof typeof ILETI): KullaniciHatasi => new KullaniciHatasi(kod, ILETI[kod]!);
const sunucuHatasi = (h: OdaHatasi | null): KullaniciHatasi => hata(h && ['katilimKapali', 'yok', 'dolu', 'surum', 'kota', 'atildin', 'rol'].includes(h.kod) ? h.kod : h?.kod === 'yavas' ? 'yogun' : 'ulasilamadi');
const nedenHatasi = (n: OdaNedeni | null): KullaniciHatasi => hata(n === 'kapandi' ? 'yok' : n === 'atildin' ? 'atildin' : n === 'eskiSurum' ? 'surum' : 'ulasilamadi');
const kesik = <T>(y: Promise<OdaYaniti<T>>): Promise<OdaYaniti<T>> => y.catch(e => { if (e instanceof Durduruldu) return { tamam: false, hata: null }; throw e; });
const sabirla = async <T>(f: () => Promise<OdaYaniti<T>>): Promise<OdaYaniti<T>> => {
  const y = await f(), sn = !y.tamam && y.hata?.kod === 'yavas' ? y.hata.bekleSn ?? 1 : Infinity;
  if (sn > EN_COK_YOGUN_SN) return y;
  await new Promise(c => setTimeout(c, sn * 1000));
  return f();
};
const metniOku = <T>(f: () => T): T => { try { return f(); } catch (e) { if (e instanceof OdaMetniHatasi) throw hata(e.kod); throw e; } };

export function yeriBosalan(once: Proje, sonra: Proje): number {
  const duyulan = (p: Proje): Set<Kimlik> => new Set(p.klipler.flatMap(k => k.kaynak.tur === 'belge' && !k.sustur ? [k.kaynak.belge] : [])), a = duyulan(once), b = duyulan(sonra), dolu = new Set(sonra.alimlar.flatMap(x => x.replik !== null && b.has(x.belge) ? [x.replik] : []));
  return once.alimlar.filter(x => x.paket !== null && x.replik !== null && a.has(x.belge) && !dolu.has(x.replik)).length;
}

export class Oda {
  private readonly d: OdaDis; private readonly t: OdaOrtami; private c: Canli | null = null; private aday: Canli | null = null; private kurma: SunucuKodu | null = null; private isMs = IS_MS; private yineZ: NodeJS.Timeout | null = null; private ulasilamadi: { c: Canli; an: number } | null = null;
  private readonly sirlar = new Map<string, OdaSirlari>(); private readonly davetler = new Map<Kimlik, Davet>(); private bagSirasi: Promise<unknown> = Promise.resolve(); private isSirasi: Promise<unknown> = Promise.resolve();
  constructor(d: OdaDis) {
    this.d = d;
    let tasiyici: OdaTasiyici | null = null;
    const al = (): OdaTasiyici => tasiyici ??= d.tasiyici(), sure = Object.fromEntries(Object.entries(ODA_SURE).map(([k, v]) => [k, k === 'degisiklikEsigi' ? v : v * d.hiz])) as OdaSureleri;
    this.t = { kok: d.kok, sure, tasiyici: { fetch: (a, i) => al().fetch(a, i), soket: (a, b) => al().soket(a, b) }, yay: oda => d.yay({ t: 'oda', oda }), engel: d.engel, caliyor: d.caliyor, kayitta: d.kayitta };
  }
  private bagla<T>(f: () => Promise<T>): Promise<T> { const is = this.bagSirasi.then(f); this.bagSirasi = is.catch(() => {}); return is; }
  private sirayla<T>(f: () => Promise<T>): Promise<T> { const is = this.isSirasi.then(f); this.isSirasi = is.catch(() => {}); return is; }
  private async sirAl(k: OdaKaydi): Promise<OdaSirlari | null> {
    const e = this.sirlar.get(k.oda) ?? await sirlariAc(this.d.kasa, k.sifreli), s = e && anahtarlariTuret(e.odaSirri).oda === k.oda && sunucuGecerli(k.sunucu, this.d.yerel) ? e : null;
    if (s) this.sirlar.set(k.oda, s);
    return s;
  }
  private kayitlari(o: Oturum): OdaKaydi[] { return odaKayitlari(this.d.kok).filter(k => k.proje === o.proje.id && k.klasor !== null && (this.d.ayniKlasor(k.klasor, o.klasor) || projeKunyesi(k.klasor)?.id !== k.proje)).sort((a, b) => Number(a.bitti !== null) - Number(b.bitti !== null)); }
  private async birak_(): Promise<void> { const { c } = this; this.c = null; await c?.birak(); }

  projeAcildi(o: Oturum, ilk = true): Promise<void> {
    if (this.yineZ) { clearTimeout(this.yineZ); this.yineZ = null; }
    return this.bagla(async () => {
      await this.birak_();
      let k = this.kayitlari(o).find(x => defterOku(odaKlasoru(this.d.kok, x.oda)).ek.kuruldu);
      if (this.d.oturum() !== o) return;
      if (!k) { this.d.yay({ t: 'oda', oda: null }); return; }
      if (this.aday?.k.oda === k.oda) { const a = this.aday; this.aday = null; await a.birak(); k = odaKaydiOku(odaKlasoru(this.d.kok, k.oda)) ?? k; }
      if (!this.d.ayniKlasor(k.klasor!, o.klasor)) { k = { ...k, klasor: o.klasor }; await odaKaydiYaz(odaKlasoru(this.d.kok, k.oda), k); }
      const c = await Canli.ac(this.t, k, await this.sirAl(k));
      if (this.d.oturum() !== o) { await c.birak(); return; }
      this.c = c; c.basla(o);
    }).catch(e => {
      if (this.d.oturum() === o) {
        if (ilk) o.uyar('uyari', (e as NodeJS.ErrnoException).code === 'ENOSPC' ? 'Diskte yer kalmadı, odaya bağlanılamadı. Yer açınca kendiliğinden bağlanır.' : 'Odaya bağlanılamadı. Birazdan yeniden denenecek.');
        if (this.yineZ) clearTimeout(this.yineZ);
        this.yineZ = setTimeout(() => { this.yineZ = null; if (this.d.oturum() === o && !this.c) this.projeAcildi(o, false).catch(() => {}); }, this.t.sure.geriEnCok);
      }
      throw e;
    });
  }
  projeKapaniyor(): Promise<void> { return this.bagla(() => this.birak_()); }
  yenidenYay(): void { if (this.c) this.c.yayla(); else this.d.yay({ t: 'oda', oda: null }); }
  degisti(): void { this.c?.degisti(); }
  kayitDegisti(): void { this.c?.kayitDegisti(); }
  uyandi(): void { this.c?.uyandi(); }
  async yolVer(): Promise<void> { await this.c?.yolVer(); }
  get odada(): boolean { return this.c !== null; }
  geriSar(o: Oturum, ne: 'geriAl' | 'yinele'): void {
    const once = o.proje;
    o[ne]();
    const { dusen } = o.depo;
    if (paketBagi(o.proje)) { if (dusen && this.c?.o === o) this.c.sonGidisiKoy(); return; }
    if (dusen) o.uyar('uyari', `${dusen} kayıt çizelgeye konamadı. Tekrarlar’da duruyor.`);
    const sahipsiz = geriGelenSahipsizler(once, o.proje).length;
    if (sahipsiz) o.uyar('uyari', `Geri gelen ${sahipsiz > 1 ? 'repliklerin' : 'repliğin'} ${sahipsiz} kaydı Sahipsiz kayıtlar’da. “Bağla” ile yerine koyabilirsin.`);
  }
  noktayaDon(o: Oturum, kimlik: string): void {
    const once = o.proje;
    o.noktayaDon(kimlik);
    const n = this.odada ? yeriBosalan(once, o.proje) : 0;
    if (this.c?.o === o && !this.c.yonetmen) this.c.sonGidisiKoy();
    if (n) o.uyar('uyari', `${n} kayıt bu noktadan sonra gelmişti. Tekrarlar’da duruyor.`);
  }
  async kapanis(sor: (ileti: string, ayrinti: string, dugmeler: string[]) => Promise<number>): Promise<boolean> {
    const { c } = this, n = c && !c.yonetmen && c.bagli ? c.gitmeyen() : 0;
    if (!c || !n) return false;
    const s = await sor(`${n} kaydın daha gitmedi.`, 'Şimdi kapatırsan projeyi bir sonraki açışında gider. Hiçbir şey kaybolmaz.', ['Gönder, sonra kapat', 'Şimdi kapat', 'Geri dön']);
    if (s === 2) throw new KullaniciHatasi('vazgecildi', 'Vazgeçildi.');
    return s === 0;
  }
  async gonderipBekle(): Promise<void> { await this.c?.gonderipBekle(); }
  gitmeyenler(): { klasor: string; sayi: number }[] {
    return odaKayitlari(this.d.kok).flatMap(k => {
      if (k.rol !== 'oyuncu' || k.bitti || !k.klasor) return [];
      if (this.c?.k.oda === k.oda) return [{ klasor: k.klasor, sayi: this.c.gitmeyen() }];
      const { giden, ek } = defterOku(odaKlasoru(this.d.kok, k.oda));
      return [{ klasor: k.klasor, sayi: ek.gitmeyen + [...giden.values()].filter(g => g.tur === 'donus' && (g.hal === 'hazir' || g.hal === 'yukleniyor')).length }];
    }).filter(x => x.sayi > 0);
  }

  private acik(): Oturum { const o = this.d.oturum(); if (!o) throw new KullaniciHatasi('projeYok', 'Açık proje yok.'); return o; }
  private odasi(yonetmen?: boolean): Canli { const { c } = this; if (!c) throw hata('odaYok'); if (yonetmen !== undefined && c.yonetmen !== yonetmen) throw hata('rol'); return c; }
  private calisan(yonetmen?: boolean): Canli { const c = this.odasi(yonetmen); if (c.baglanti === 'bitti' && c.neden !== 'baskaYerde') throw nedenHatasi(c.neden); return c; }

  async kurulum(): Promise<OdaKurulumu> {
    const s = sunucuKaydiOku(this.d.kok), o = this.d.oturum(), v = o?.proje.videolar.find(x => x.goster), m = v && o!.proje.medya.find(x => x.id === v.medya), yol = m && o!.depo.yolCoz(m), kod = await this.kurmaAl();
    return { sunucu: kod?.sunucu ?? null, ad: s.ad, video: !!yol, videoUyarisi: !!yol && await klasorYoluVar(yol) };
  }
  private async kurmaAl(): Promise<SunucuKodu | null> {
    if (this.kurma) return this.kurma;
    const s = sunucuKaydiOku(this.d.kok), hex = s.sunucu && sunucuGecerli(s.sunucu, this.d.yerel) && s.sifreli ? await this.d.kasa.coz(s.sifreli) : null;
    return hex && /^[0-9a-f]{64}$/.test(hex) ? this.kurma = { sunucu: s.sunucu!, kurma: Buffer.from(hex, 'hex') } : null;
  }
  private async kurmaKoy(k: SunucuKodu | null, ad: string): Promise<void> { this.kurma = k; const sifreli = k && await this.d.kasa.sifrele(k.kurma.toString('hex')); await sunucuKaydiYaz(this.d.kok, { sunucu: sifreli ? k!.sunucu : null, ad, sifreli }); }

  ac(ayar: OdaAcAyari): Promise<void> { return this.sirayla(() => this.ac_(ayar)); }
  private async ac_(ayar: OdaAcAyari): Promise<void> {
    const dur = AbortSignal.timeout(this.isMs), o = this.acik(), p = o.proje, eski = this.kayitlari(o)[0];
    o.yazilabilir();
    if (paketBagi(p) || (eski && (eski.rol !== 'yonetmen' || eski.bitti))) throw hata('baskaOda');
    if (!p.replikler.some(r => r.metin.trim())) throw hata('replikYok');
    const v = p.videolar.find(x => x.goster), m = v && p.medya.find(x => x.id === v.medya);
    if (ayar.video && m && m.boy > EN_COK_VIDEO) throw hata('buyuk');
    if (!this.c && eski && defterOku(odaKlasoru(this.d.kok, eski.oda)).ek.kuruldu) await this.projeAcildi(o);
    if (!this.c) await this.kur(o, ayar, eski ?? null, ayar.video ? null : v?.medya ?? null, dur);
    const c = this.calisan(true);
    c.gidisiGonder();
    for (;;) {
      const s = c.gidisBekliyor();
      if (s === null) break;
      if (s === 'gonderilemedi') throw hata('gonderilemedi');
      const sorun = c.sorun();
      if (sorun === 'yer' || sorun === 'kota') throw hata(sorun);
      if (c.baglanti === 'bitti') throw nedenHatasi(c.neden);
      if (this.c !== c || c.baglanti === 'koptu' || dur.aborted) throw hata('ulasilamadi');
      await new Promise(b => setTimeout(b, 25));
    }
    if (ayar.video && v && c.defter.ek.video !== v.medya) c.videoKoy(v.medya);
  }
  private async kur(o: Oturum, ayar: OdaAcAyari, eski: OdaKaydi | null, atlananVideo: Kimlik | null, dur: AbortSignal): Promise<void> {
    const kod = ayar.sunucuKodu?.trim() ? metniOku(() => sunucuKoduOku(ayar.sunucuKodu!, this.d.yerel)) : await this.kurmaAl(), ad = odaAdi(ayar.ad);
    if (!kod) throw hata('kodBozuk');
    let sir = eski && eski.sunucu === kod.sunucu ? await this.sirAl(eski) : null, k = eski;
    if (!sir || !k) {
      if (eski) await odaSil(odaKlasoru(this.d.kok, eski.oda));
      sir = { odaSirri: randomBytes(16), katilma: randomBytes(16), anahtar: randomBytes(32) };
      k = { surum: 1, oda: anahtarlariTuret(sir.odaSirri).oda, uye: yeniOdaKimligi(), rol: 'yonetmen', sunucu: kod.sunucu, ad, proje: o.proje.id, klasor: o.klasor, karakterler: [], kendiliginden: true, bitti: null, sifreli: await sirlariKapat(this.d.kasa, sir) };
      this.sirlar.set(k.oda, sir);
      await odaKaydiYaz(odaKlasoru(this.d.kok, k.oda), k);
    }
    const c = await Canli.ac(this.t, k, sir), klasor = c.klasor;
    try {
      const kunye = c.defter.ek.kunye ?? kunyeKutula(c.a!, k.uye, k.ad);
      if (!c.defter.ek.kunye) await c.defter.yaz({ ek: { kunye } });
      let y = await kesik(sabirla(() => c.ag!.iste('POST', '', YANIT.gorunum, { uye: k.uye, anahtarOzeti: ozetHex(sir.anahtar), katilmaOzeti: ozetHex(sir.katilma!), kunye }, dur, `ResonaKur ${kod.kurma.toString('hex')}`)));
      if (!y.tamam && y.hata?.kod === 'farkli') y = await kesik(c.ag!.iste('GET', '?sonra=0', YANIT.gorunum, null, dur));
      if (!y.tamam) {
        await c.birak();
        if (y.hata && !y.hata.tekrar) { this.sirlar.delete(k.oda); await odaSil(klasor); }
        if (y.hata?.kod === 'yetki') { if (!ayar.sunucuKodu?.trim()) await this.kurmaKoy(null, ad); throw hata('yetki'); }
        throw sunucuHatasi(y.hata);
      }
      await c.defter.yaz({ ek: { kuruldu: true, yonetmen: k.uye, ...(atlananVideo ? { video: atlananVideo } : {}) } });
    } finally { await c.birak(); }
    await this.kurmaKoy(kod, ad);
    await this.projeAcildi(o);
  }

  davetKopyala(): Promise<void> {
    return this.sirayla(async () => {
      const c = this.calisan(true), sir = await this.sirAl(c.k), o = this.acik();
      if (!sir?.katilma) throw hata('ulasilamadi');
      if (c.davetBitis === null) { const y = await sabirla(() => c.gorunumAl()); if (!y.tamam) throw sunucuHatasi(y.hata); }
      let { katilma } = sir;
      if (!c.defter.ek.davetGitti || c.davetBitis === null || c.davetBitis - (Date.now() + c.saatFarki) < DAVET_PAYI) {
        if (c.defter.ek.davetGitti) {
          const yeni = { ...sir, katilma: randomBytes(16) };
          await c.defter.yaz({ ek: { davetGitti: false } });
          await c.kaydet({ sifreli: await sirlariKapat(this.d.kasa, yeni) });
          this.sirlar.set(c.k.oda, yeni); katilma = yeni.katilma;
        }
        const y = await c.sunucudan(sabirla(() => c.ag!.iste('POST', '/davet', YANIT.davet, { katilmaOzeti: ozetHex(katilma) }, new AbortController().signal)));
        if (!y.tamam) throw sunucuHatasi(y.hata);
        c.davetBitis = y.deger.davetBitis;
        await c.defter.yaz({ ek: { davetGitti: true } });
      }
      await this.d.pano.yaz(davetMetni(o.proje.ad, { odaSirri: sir.odaSirri, katilma, sunucu: c.k.sunucu }));
    });
  }
  async davetOku(metin: string | null): Promise<DavetBilgisi> {
    const m = metin ?? (await this.d.pano.oku().catch(() => '')).slice(-EN_COK_PANO), davet = metniOku(() => davetOku(m, this.d.yerel)), id = randomUUID();
    this.davetler.set(id, davet);
    if (this.davetler.size > EN_COK_DAVET) this.davetler.delete(this.davetler.keys().next().value!);
    return { davet: id, sunucu: davet.sunucu };
  }

  katil(davet: Kimlik, ad: string): Promise<OdaKatilimi> { return this.sirayla(() => this.katil_(davet, odaAdi(ad))); }
  private async katil_(davetId: Kimlik, ad: string): Promise<OdaKatilimi> {
    const d = this.davetler.get(davetId), dur = AbortSignal.timeout(this.isMs);
    if (!d) throw hata('davetBozuk');
    const { oda } = anahtarlariTuret(d.odaSirri), klasor = odaKlasoru(this.d.kok, oda), k = odaKaydiOku(klasor);
    if (k?.rol === 'yonetmen') throw hata('benim');
    const sir = k && k.bitti !== 'atildin' ? await this.sirAl(k) : null;
    let c = await this.uyeOl(d, ad, k, sir, dur);
    if (c === 'atildin') c = await this.uyeOl(d, ad, k, null, dur);
    if (c === 'atildin') throw hata('atildin');
    await sunucuKaydiYaz(this.d.kok, { ...sunucuKaydiOku(this.d.kok), ad });
    const y = await kesik(sabirla(() => c.gorunumAl(dur)));
    if (!y.tamam) throw sunucuHatasi(y.hata);
    const m = (await c.gidisGetir(dur))?.manifest;
    if (m?.tur !== 'gidis') throw hata('paketYok');
    const sayi = new Map<Kimlik, number>();
    for (const r of m.replikler) if (!r.gerekmez) sayi.set(r.karakter, (sayi.get(r.karakter) ?? 0) + 1);
    const karakterler = m.karakterler.flatMap(x => { const replik = sayi.get(x.id); return replik ? [{ id: x.id, ad: x.ad, replik }] : []; }), var_ = new Set(karakterler.map(x => x.id));
    return { proje: m.proje.ad, karakterler, secili: c.k.karakterler.filter(x => var_.has(x)) };
  }
  private async uyeOl(d: Davet, ad: string, eski: OdaKaydi | null, eskiSir: OdaSirlari | null, dur: AbortSignal): Promise<Canli | 'atildin'> {
    const { oda } = anahtarlariTuret(d.odaSirri), klasor = odaKlasoru(this.d.kok, oda), suren = this.c?.k.oda === oda;
    if (this.aday) { const a = this.aday; this.aday = null; await a.birak(); }
    if (suren && (!eskiSir || this.c!.baglanti === 'bitti')) await this.projeKapaniyor();
    const sir = eskiSir ?? { odaSirri: d.odaSirri, katilma: null, anahtar: randomBytes(32) };
    let k = eski;
    if (!eskiSir || !k) {
      k = { surum: 1, oda, uye: yeniOdaKimligi(), rol: 'oyuncu', sunucu: d.sunucu, ad, proje: eski?.proje ?? null, klasor: eski?.klasor ?? null, karakterler: eski?.karakterler ?? [], kendiliginden: eski?.kendiliginden ?? true, bitti: null, sifreli: await sirlariKapat(this.d.kasa, sir) };
      if (eski) { const df = await Defter.ac(klasor); try { await df.yaz({ sil: [...df.giden.values()].filter(g => g.hal !== 'alindi').map(g => g.dosya) }); } finally { await df.kapat(); } }
      this.sirlar.set(oda, sir);
      await odaKaydiYaz(klasor, k);
    } else if (k.bitti) { k = { ...k, bitti: null }; await odaKaydiYaz(klasor, k); }
    const c = this.c?.k.oda === oda ? this.c : await Canli.ac(this.t, k, sir);
    const y = await kesik(sabirla(() => c.ag!.iste('POST', '/uye', YANIT.gorunum, { uye: k.uye, anahtarOzeti: ozetHex(sir.anahtar), katilma: d.katilma.toString('hex'), kunye: kunyeKutula(c.a!, k.uye, k.ad) }, dur, null)));
    if (!y.tamam) {
      const kurulmamis = !c.defter.ek.kuruldu;
      if (c !== this.c) await c.birak();
      if (y.hata?.kod === 'atildin' && eskiSir) return 'atildin';
      if (y.hata && !y.hata.tekrar && kurulmamis && !eski) { this.sirlar.delete(oda); await odaSil(klasor); } else if (y.hata?.kod === 'yok') await odaKaydiYaz(klasor, { ...k, bitti: 'kapandi' });
      throw sunucuHatasi(y.hata);
    }
    await c.defter.yaz({ ek: { kuruldu: true } });
    if (c !== this.c) this.aday = c;
    return c;
  }
  basla(karakterler: Kimlik[]): Promise<void> { return this.sirayla(() => this.basla_(karakterler)); }
  private async basla_(karakterler: Kimlik[]): Promise<void> {
    const c = this.aday ?? this.odasi(false), { oda } = c.k, klasor = c.klasor;
    if (!karakterler.length) throw hata('karakterYok');
    const pk = await c.gidisGetir(AbortSignal.timeout(this.isMs)), m = pk?.manifest.tur === 'gidis' ? gidisUyarla<GidisManifesti>({ ...pk.manifest, kisi: c.k.ad, video: null }, karakterler) : null;
    if (!pk) throw hata('paketYok');
    if (!m) throw hata('karakterYok');
    await c.kaydet({ karakterler });
    const { o, yeni, uygula } = await this.d.hedefAc(m), baska = this.kayitlari(o).filter(k => k.oda !== oda);
    if (baska.some(k => !k.bitti)) throw hata('baskaOda');
    for (const k of baska) await odaSil(odaKlasoru(this.d.kok, k.oda));
    if (uygula) try { await paketiIsle(o, { ...pk, manifest: m }, yeni ? undefined : { canli: true, iptal: new AbortController().signal, uygunMu: () => this.d.oturum() === o && !this.d.kayitta() }); } catch (e) { if (yeni) await this.d.bosuKaldir(o); throw e; }
    if (this.c?.k.oda === oda) await this.c.kaydet({ proje: o.proje.id, klasor: o.klasor }); else await odaKaydiYaz(klasor, { ...odaKaydiOku(klasor)!, proje: o.proje.id, klasor: o.klasor });
    if (this.c?.k.oda !== oda || this.c.o !== o) await this.projeAcildi(o);
    await (this.c as Canli | null)?.gidisIslendi(pk);
  }
  async karakterler(l: Kimlik[]): Promise<void> { const c = this.odasi(false); if (!l.length) throw hata('karakterYok'); await c.karakterleriKoy(l); }
  async kendiliginden(acik: boolean): Promise<void> { const c = this.odasi(false); await c.kaydet({ kendiliginden: acik }); c.kendiligindenDegisti(); }
  async simdi(): Promise<void> { this.calisan().simdi(); }
  async videoGonder(): Promise<void> {
    const c = this.calisan(true), v = c.etkinVideo(), m = v && this.acik().proje.medya.find(x => x.id === v.medya);
    if (!v || !m) throw hata('videoYok');
    if (m.boy > EN_COK_VIDEO) throw hata('buyuk');
    c.videoKoy(v.medya);
  }
  cikar(uye: string): Promise<void> {
    return this.sirayla(async () => {
      const c = this.calisan(true);
      if (uye === c.k.uye) throw hata('rol');
      const y = await c.sunucudan(sabirla(() => c.ag!.iste('DELETE', `/uye/${uye}`, YANIT.bos, null, new AbortController().signal)));
      if (!y.tamam && y.hata?.kod !== 'gecersiz') throw sunucuHatasi(y.hata);
      c.davetBitis = null; await c.uyeCikti(uye);
    });
  }
  private yerelKalsin(c: Canli, h: OdaHatasi | null, ileti: string): boolean {
    if (h || c.bagli) return false;
    const e = this.ulasilamadi, t = performance.now();
    if (e?.c === c && t - e.an < YINE_MS) return true;
    this.ulasilamadi = { c, an: t };
    throw new KullaniciHatasi('ulasilamadi', ileti);
  }
  kapat(): Promise<void> {
    return this.sirayla(async () => {
      const c = this.calisan(true), y = await sabirla(() => c.ag!.iste('DELETE', '', YANIT.bos, null, new AbortController().signal));
      if (!y.tamam && y.hata?.kod !== 'yok' && !this.yerelKalsin(c, y.hata, 'Sunucuya ulaşılamadı. Yine basarsan oda yalnız bu bilgisayarda kapanır, sunucudaki dosyalar en geç 90 günde silinir.')) throw sunucuHatasi(y.hata);
      await c.bitir('kapandi');
    });
  }
  ayril(): Promise<void> {
    return this.sirayla(async () => {
      const c = this.odasi(), { oda, uye } = c.k;
      if (c.eklenecek) throw hata('eklenmedi');
      if (!(c.baglanti === 'bitti' && BITEN.includes(c.neden))) {
        if (c.yonetmen) throw hata('rol');
        c.sessiz = true;
        try {
          const y = await sabirla(() => c.ag!.iste('DELETE', `/uye/${uye}`, YANIT.bos, null, new AbortController().signal));
          if (!y.tamam && !['yok', 'atildin', 'gecersiz'].includes(y.hata?.kod ?? '') && !this.yerelKalsin(c, y.hata, 'Sunucuya ulaşılamadı. Yine basarsan oda yalnız bu bilgisayardan kaldırılır.')) throw sunucuHatasi(y.hata);
        } catch (e) { c.sessiz = false; c.yayla(); throw e; }
      }
      const videolar = c.o ? [...c.defter.gelen.values()].filter(g => g.tur === 'video').map(g => videoKlasoru(c.o!.klasor, g.dosya)) : [];
      await this.projeKapaniyor();
      for (const y of videolar) await fs.promises.rm(y, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
      this.sirlar.delete(oda); await odaSil(path.join(this.d.kok, oda));
      this.d.yay({ t: 'oda', oda: null });
    });
  }
}
