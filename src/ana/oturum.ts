import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Kimlik, Klip, Medya, Proje, Video } from '../ortak/proje.ts';
import type { DonusNoktasi, Durum, Islem, Karsilastirma, KopruOlay, MiksGoruntusu, ProjeOzeti, VideoBilgisi } from '../ortak/sozlesme.ts';
import { Depo, DepoHatasi } from '../cekirdek/depo.ts';
import { belgeKur, IslemHatasi, islemKur, sesEkle, srtBirlestir, uygula, videoEkle, yalnizIsaret } from '../cekirdek/islemler.ts';
import { miksEksikleri, miksGoruntusu, type AralikOlcusu } from '../cekirdek/miks.ts';
import { islenmisBelge } from '../cekirdek/guzellestir.ts';
import { paketBagi } from '../cekirdek/paket.ts';
import { islemOku, SemaHatasi } from '../cekirdek/sema.ts';
import { srtOku } from '../cekirdek/srt.ts';
import { tepeOku, tepeSorgu, tepeYaz, type TepePiramidi } from '../cekirdek/tepe.ts';
import { Sirali } from '../cekirdek/sirali.ts';
import { WavDosya } from '../cekirdek/wavDosya.ts';
import { donusecekVideo, donusturIletisi, dosyaAdi, projeDosyasiMi } from '../cekirdek/yol.ts';
import { KullaniciHatasi } from './ipc.ts';
import { bekleyenKayit, kurtar } from './kayit.ts';
import { bayrakla, kopyala, mp4Ac, muhurle, sesBoyu, sesiAc, turBul, wavBilgisi } from './medya.ts';
import { sunumSn, type Mp4 } from './mp4.ts';
import { zamanBul, jetonVer, jetonlariSil } from './protokol.ts';
import { araSupur } from './temizlik.ts';
import { yetis } from './yetis.ts';

export interface OturumAyari { mainKlasor: string; yedek: string | null; sor?(ileti: string, ayrinti: string, evet: string): Promise<boolean>; yay(o: KopruOlay): void; miks(g: MiksGoruntusu): void; karsilastirma?(): Karsilastirma | null; olcu?: AralikOlcusu; miksKur?(p: Proje, kur: (p: Proje) => MiksGoruntusu): MiksGoruntusu }
const VIDEO_KOD = new Set(['avc1', 'avc3', 'hvc1', 'hev1', 'av01', 'vp09', 'vp08']);
const RESIM_KOD = new Set(['jpeg', 'mjpg', 'mjpa', 'mjpb', 'png']);
const EN_COK_SRT = 10 * 1024 * 1024, EN_COK_TEPE = 256, EN_COK_OTO = 500, IS_BEKLE_MS = 4000;
const VIDEO_ADI = /\.(mp4|m4v|mov)$/i;
const tabanAd = (yol: string): string => path.basename(yol, path.extname(yol)).normalize('NFC').slice(0, 200) || 'Ses';

export interface VideoHazirligi { kur(p: Proje): Islem | null; soyle(once: Proje): () => void; birak(): Promise<void> }

export class Oturum {
  readonly depo: Depo; private a: OturumAyari; kurtarilan = 0; paketten = false; private kapandi = false;
  private isler = new Set<Promise<unknown>>();
  private tepeAcma = new Sirali(16);
  private tepeler_ = new Map<Kimlik, Promise<{ t: TepePiramidi; w: WavDosya } | null>>();
  private yazmaUyarildi = false; private acildi = false; private yenidenYaz: NodeJS.Timeout | null = null;
  private eklenen = 0; private iptal = new AbortController(); private kuruldu = false;
  private constructor(depo: Depo, a: OturumAyari) { this.depo = depo; this.a = a; }

  static yeni(kok: string, ad: string, a: OturumAyari, oran: Proje['oran'] = 48000): Oturum {
    fs.mkdirSync(kok, { recursive: true });
    const taban = dosyaAdi(ad);
    let k = path.join(kok, taban);
    for (let i = 2; fs.existsSync(k) && fs.readdirSync(k).length; i++) k = path.join(kok, `${taban} ${i}`);
    const yok = !fs.existsSync(k);
    const o = new Oturum(Depo.olustur(k, ad.trim().slice(0, 200) || 'Yeni dublaj', oran), a);
    o.acildi = true; o.kuruldu = yok;
    return o;
  }
  static oku(klasor: string, a: OturumAyari): Oturum { return new Oturum(Depo.ac(klasor), a); }
  async basla(): Promise<void> {
    if (this.acildi) return;
    try { if (this.depo.salt === null) this.kurtarilan = await kurtar(this, this.a.yedek); } catch (e) { console.error('Kurtarma tamamlanamadı:', e); this.uyar('uyari', 'Yarım kalan kayıtlar şimdi kurtarılamadı. Dosyaları duruyor; proje yeniden açılınca bir daha denenir.'); }
    await araSupur(this.depo).catch(e => console.error('Yarım kalan paket dosyaları ayıklanamadı:', e));
    for (const u of this.depo.rapor.uyarilar.slice(0, 3)) this.uyar('uyari', u);
    const islenmis = this.kayipSes().length, eksik = this.proje.medya.filter(m => m.ses && m.tur !== 'islenmis' && this.depo.yolCoz(m) === null).length;
    if (islenmis) this.uyar('uyari', `${islenmis} güzelleştirilmiş ses dosyası kayıp ya da yarım. O kayıtlar ham çalar. Düzeltmek için “Sesi güzelleştir”de Uygula’ya bas.`);
    if (eksik) this.uyar('uyari', `${eksik} ses dosyası projenin klasöründe bulunamadı. O bölümler sessiz çalar.`);
    for (const u of miksEksikleri(this.proje)) this.uyar('uyari', u);
    this.acildi = true;
  }
  birak(): void { this.kapandi = true; try { this.depo.kapat(); } catch (e) { console.error('Vazgeçilen proje kapatılamadı:', e); } }

  get dokunulmadi(): boolean { return this.kuruldu && !this.kapandi && this.depo.surum === 0 && this.depo.diskte && !this.depo.noktalar().length; }
  get bosKuruldu(): boolean { return this.dokunulmadi && !this.ekleniyor; }
  get proje(): Proje { return this.depo.proje; }
  get klasor(): string { return this.depo.klasor; }
  uyar(duzey: 'bilgi' | 'uyari' | 'hata', ileti: string, ek: { oneri?: 'kayitlariTasi'; konu?: 'altyazi' } = {}): void { this.a.yay({ t: 'uyari', duzey, ileti, ...ek }); }
  yazilabilir(): void { if (this.depo.salt !== null) throw new KullaniciHatasi('salt', this.depo.salt); if (this.kapandi) throw new KullaniciHatasi('kapali', 'Proje kapandı.'); }

  private kayipSes(): Kimlik[] {
    const { proje: p } = this.depo, belgeler = new Map(p.belgeler.map(b => [b.id, b])), kullanilan = new Set(p.klipler.map(k => islenmisBelge(k, belgeler)?.kanallar[0]?.[0]?.medya));
    return p.medya.filter(m => m.tur === 'islenmis' && kullanilan.has(m.id) && this.depo.yolCoz(m) === null && !this.depo.coptenAl(m)).map(m => m.id);
  }
  durum(): Durum {
    const d = this.depo, kayip = this.kayipSes();
    return { proje: d.proje, surum: d.surum, geriAd: d.geriAd, yineleAd: d.yineleAd, diskte: d.diskte, kurtarilan: this.kurtarilan, salt: d.salt !== null, ...(d.salt === null ? {} : { saltNedeni: d.salt }), ...(kayip.length ? { kayipSes: kayip } : {}) };
  }
  private degisti(sesDegisti = true): void {
    if (this.kapandi || !this.acildi) return;
    this.a.yay({ t: 'durum', durum: this.durum() });
    if (!this.depo.diskte && !this.yazmaUyarildi) { this.yazmaUyarildi = true; this.uyar('hata', 'Değişiklikler diske yazılamıyor. Diskte yer aç; program yeniden deneyecek.'); }
    if (this.depo.diskte) this.yazmaUyarildi = false; else this.yazmayiYinele();
    if (sesDegisti) this.miksYolla();
  }
  private yazmayiYinele(): void {
    this.yenidenYaz ??= setTimeout(() => {
      this.yenidenYaz = null;
      if (this.kapandi || this.depo.diskte) return;
      if (!this.depo.bosalt()) return this.yazmayiYinele();
      this.yazmaUyarildi = false;
      this.a.yay({ t: 'durum', durum: this.durum() });
      this.uyar('bilgi', 'Bekleyen değişiklikler diske yazıldı.');
    }, 3000);
  }
  miksYolla(): void {
    const kur = (p: Proje): MiksGoruntusu => miksGoruntusu(p, this.depo.surum, this.depo.yolCoz, { karsilastirma: this.a.karsilastirma?.() ?? null, olcu: this.a.olcu });
    this.a.miks(this.a.miksKur ? this.a.miksKur(this.proje, kur) : kur(this.proje));
  }
  async islemUygula(i: Islem, gelen = false): Promise<void> { this.depo.uygula(i, gelen); this.degisti(!yalnizIsaret(i)); }
  geriAl(): void { if (this.depo.geriAl()) this.degisti(); }
  yinele(): void { if (this.depo.yinele()) this.degisti(); }
  nokta(ad: string): boolean { const yeni = this.depo.nokta(ad); if (yeni) this.degisti(); return yeni; }
  otoNokta(neden: string): void { this.depo.otoNokta(neden); }
  noktalar(): DonusNoktasi[] { let oto = 0; return this.depo.noktalar().reverse().filter(n => !n.oto || ++oto <= EN_COK_OTO).map(n => ({ ad: n.ad, zaman: n.zaman, kimlik: n.dosya, oto: n.oto ?? false })); }
  noktayaDon(kimlik: string): void {
    if (!this.depo.noktalar().some(n => n.dosya === kimlik)) throw new KullaniciHatasi('noktaYok', 'Bu dönüş noktası artık yok.');
    if (!this.depo.noktayaDon(kimlik)) throw new KullaniciHatasi('ayni', 'Proje zaten bu noktadaki hâlinde.');
    this.degisti();
  }

  klasorDenetle(alt: string): void {
    for (const y of ['medya', `medya/${alt}`]) {
      let s: fs.Stats;
      try { s = fs.lstatSync(path.join(this.klasor, y)); } catch { throw new KullaniciHatasi('klasorYok', `Projenin ${y} klasörü bulunamadı.`); }
      if (s.isSymbolicLink() || !s.isDirectory()) throw new KullaniciHatasi('bag', `Projenin ${y} klasörü başka bir yere yönlendirilmiş. Ses orada güvenle saklanamaz; klasörü projenin içine geri al.`);
    }
  }

  get ekleniyor(): boolean { return this.eklenen > 0; }
  get eklemeSayisi(): number { return this.eklenen; }
  private izle<T>(p: Promise<T>): Promise<T> { this.isler.add(p); const b = (): void => { this.isler.delete(p); }; p.then(b, b); return p; }
  ekle(yol: string, tur: 'video' | 'ses' | 'srt' | null, yeniIz = false): Promise<void> { return this.eklerken(() => this.ekle_(yol, tur, yeniIz)); }
  private birlesik(iptal?: AbortSignal): AbortSignal { return iptal ? AbortSignal.any([this.iptal.signal, iptal]) : this.iptal.signal; }
  eklerken<T>(f: (iptal: AbortSignal) => Promise<T>, iptal?: AbortSignal): Promise<T> {
    this.eklenen++;
    return this.izle(f(this.birlesik(iptal)).catch((e: unknown) => { throw (e as NodeJS.ErrnoException)?.code === 'ENOSPC' ? new KullaniciHatasi('yerYok', 'Diskte yer kalmadı, dosya eklenemedi. Yer açıp yeniden dene.') : e; }).finally(() => { this.eklenen--; }));
  }

  private async ekle_(yol: string, tur: 'video' | 'ses' | 'srt' | null, yeniIz: boolean): Promise<void> {
    this.yazilabilir();
    if (!path.isAbsolute(yol) || /^\\\\[.?]\\/.test(yol)) throw new KullaniciHatasi('yol', 'Bu dosya açılamıyor.');
    const s = await fs.promises.stat(yol);
    if (!s.isFile()) throw new KullaniciHatasi('dosyaDegil', 'Klasör eklenemez, dosyanın kendisini seç.');
    if (!s.size) throw new KullaniciHatasi('bos', 'Bu dosya boş.');
    if (tur === 'srt' || (tur === null && /\.srt$/i.test(yol))) return this.srt(yol);
    const bas = await bayrakla(yol, oku => oku(0, 4096)), t = turBul(bas);
    if (t === 'mp4') {
      const m = await bayrakla(yol, mp4Ac);
      const v = m.izler.find(i => i.tur === 'video' && i.kareSayisi > 1);
      const resim = v && !VIDEO_KOD.has(v.kod) && RESIM_KOD.has(v.kod.trim().toLowerCase()) && m.izler.some(i => i.tur === 'ses');
      if (tur !== 'ses' && v && !(resim && tur === null)) return this.video(yol, m);
      if (tur === 'video') throw new KullaniciHatasi('goruntuYok', 'Bu dosyada görüntü yok.');
    } else if (VIDEO_ADI.test(yol) && (t === 'baska' || tur === 'video')) throw new KullaniciHatasi('tur', `Adı ${path.extname(yol).toLowerCase()} ama içi başka türde. Videoyu MP4’e (H.264) dönüştürüp ekle.`);
    else if (donusecekVideo(yol) && (t === 'baska' || tur === 'video')) throw new KullaniciHatasi('tur', donusturIletisi(path.basename(yol)));
    else if (tur === 'video') throw new KullaniciHatasi('tur', 'Şimdilik yalnız MP4 ve MOV videolar açılıyor.');
    return this.sesDosyasi(yol, t, yeniIz);
  }

  private async srt(yol: string): Promise<void> {
    this.klasorDenetle('altyazi');
    if ((await fs.promises.stat(yol)).size > EN_COK_SRT) throw new KullaniciHatasi('buyuk', 'Altyazı dosyası çok büyük.');
    const { satirlar, uyarilar } = srtOku(await fs.promises.readFile(yol));
    if (!satirlar.length) throw new KullaniciHatasi('srt', 'Bu altyazıda okunabilen satır yok. Dosya SRT olmalı.');
    const id = randomUUID(), goreli = `medya/altyazi/${id}.srt`, k = await kopyala(yol, path.join(this.klasor, goreli));
    await muhurle(path.join(this.klasor, goreli));
    const { islem: i, atlanan, eklenen, kalanKayit, ezilen, disSes, ileti } = srtBirlestir(this.proje, satirlar, { id, ad: tabanAd(yol), konum: { tur: 'proje', yol: goreli }, boy: k.boy, sha256: k.sha256, tur: 'altyazi' });
    if (i && this.proje.replikler.length) this.otoNokta('Altyazı eklemeden önce');
    const soyle = (): void => kalanKayit ? this.uyar('uyari', ileti, { oneri: 'kayitlariTasi' }) : this.uyar(ezilen || disSes ? 'uyari' : 'bilgi', ileti, { konu: 'altyazi' });
    if (!i) {
      await this.sil(path.join(this.klasor, goreli));
      if (!atlanan) throw new KullaniciHatasi('srt', 'Replikler eklenemedi. Altyazı çok uzun olabilir.');
      return soyle();
    }
    const ilkMi = !this.proje.replikler.length;
    await this.islemUygula(i);
    if (!ilkMi || eklenen !== satirlar.length) soyle();
    if (uyarilar.length) this.uyar('uyari', uyarilar.length > 3 ? `${uyarilar.slice(0, 3).join(' ')} (${uyarilar.length - 3} uyarı daha)` : uyarilar.join(' '));
  }

  private async video(yol: string, m: Mp4): Promise<void> {
    const h = await this.videoHazirla(yol, m), i = h.kur(this.proje);
    if (!i) { await h.birak(); throw new KullaniciHatasi('eklenemedi', 'Video projeye eklenemedi.'); }
    const soyle = h.soyle(this.proje);
    await this.islemUygula(i);
    soyle();
  }
  async videoHazirla(yol: string, m: Mp4, hazir: { ad: string; boy: number; sha256: string; bas: number; ilkKare: number; id?: Kimlik } | null = null, iptal?: AbortSignal): Promise<VideoHazirligi> {
    const dur = this.birlesik(iptal);
    this.klasorDenetle('video'); this.klasorDenetle('islenmis');
    const v = m.izler.find(i => i.tur === 'video' && VIDEO_KOD.has(i.kod)) ?? m.izler.find(i => i.tur === 'video' && i.kareSayisi > 1)!, iz = m.izler.find(i => i.tur === 'ses' && i.paketler.length);
    if (!VIDEO_KOD.has(v.kod)) throw new KullaniciHatasi('goruntuTuru', `Bu videonun görüntü türü (${v.kod.trim()}) açılamıyor. H.264 MP4 olarak dışa aktarıp ekle.`);
    const id = hazir?.id ?? randomUUID(), goreli = `medya/video/${id}.${/\.mov$/i.test(yol) ? 'mov' : 'mp4'}`, hedef = path.join(this.klasor, goreli);
    const boy = (await fs.promises.stat(yol)).size;
    await this.yerDenetle((hazir ? 0 : boy) + (iz ? sesBoyu(sunumSn(iz), iz.kanal, this.proje.oran) : 0));
    const k = hazir ?? await kopyala(yol, hedef, dur), geriVer = (): Promise<void> => hazir && iptal ? fs.promises.chmod(hedef, 0o666).then(() => fs.promises.rename(hedef, yol)) : this.sil(hedef);
    if (hazir) await fs.promises.rename(yol, hedef);
    await muhurle(hedef);
    const sureSn = sunumSn(v);
    const medya: Medya = { id, ad: hazir?.ad ?? tabanAd(yol), konum: { tur: 'proje', yol: goreli }, boy: k.boy, sha256: k.sha256, tur: 'video', video: { en: v.en, boy: v.boy, hiz: v.hiz, kareSayisi: v.kareSayisi } };
    let ses: { m: Medya; bas: number } | null = null, sesHatasi: string | null = null;
    try { ses = await this.sesiCoz(hedef, id, medya.ad, !m.yarim, dur); if (dur.aborted) throw new KullaniciHatasi('vazgecildi', 'Vazgeçildi.'); } catch (e) { if (dur.aborted) { const acilan = ses as { m: Medya } | null; if (acilan?.m.konum.tur === 'proje') await this.sil(path.join(this.klasor, acilan.m.konum.yol)); await geriVer(); throw e; } sesHatasi = e instanceof KullaniciHatasi ? e.message : (e as NodeJS.ErrnoException).code === 'ENOSPC' ? 'Diskte yer kalmadı.' : 'Videonun sesi alınamadı.'; if (!(e instanceof KullaniciHatasi)) console.error(e); }
    this.yazilabilir();
    const { oran } = this.proje, kayma = hazir ? hazir.bas - (v.hiz ? Math.round(hazir.ilkKare * v.hiz.payda / v.hiz.pay * oran) : 0) : 0;
    const kurulum = (p: Proje): Islem | null => {
      const iv = videoEkle(p, medya, Math.round(sureSn * oran));
      if (!iv) return null;
      const ileri = hazir ? iv.ileri.map(d => d.tablo === 'videolar' && d.alan === undefined && d.deger ? { ...d, deger: { ...d.deger as Video, bas: hazir.bas, ilkKare: hazir.ilkKare } } : d) : iv.ileri;
      const eskiVideolar = new Set(p.videolar.map(x => x.medya)), eskiSes = new Set(p.medya.filter(x => x.uretim?.kaynaklar.some(y => eskiVideolar.has(y))).map(x => x.id));
      const eskiBelge = new Set(p.belgeler.filter(b => b.kanallar[0]?.some(x => x.medya && eskiSes.has(x.medya))).map(b => b.id));
      const cikan = p.klipler.filter(x => x.kaynak.tur === 'belge' && eskiBelge.has(x.kaynak.belge)).reverse().map(x => ({ tablo: 'klipler' as const, id: x.id, deger: null }));
      const temel = islemKur(p, 'Video ekle', [...ileri, ...cikan]), konum = (ses?.bas ?? 0) + kayma, kes = Math.max(0, -konum);
      const is = ses ? sesEkle(uygula(p, temel, 'ileri'), ses.m, belgeKur(ses.m), 'Özgün ses', 'kilavuz', konum) : null;
      return is ? islemKur(p, 'Video ekle', [...temel.ileri, ...is.ileri.map(d => kes && d.tablo === 'klipler' && d.deger ? { ...d, deger: { ...d.deger as Klip, icerikBas: kes, uzunluk: Math.max(1, (d.deger as Klip).uzunluk - kes) } } : d)]) : temel;
    };
    const kur = (p: Proje): Islem | null => { try { const i = kurulum(p); if (i) islemOku(i); return i; } catch (e) { if (e instanceof SemaHatasi || e instanceof IslemHatasi) return null; throw e; } };
    return { kur, birak: async () => { await geriVer(); if (ses?.m.konum.tur === 'proje') await this.sil(path.join(this.klasor, ses.m.konum.yol)); }, soyle: once => { const eskiVar = once.videolar.some(x => x.goster); return () => this.videoyuSoyle(m, v, iz, medya.ad, eskiVar, !!ses, sesHatasi); } };
  }
  private videoyuSoyle(m: Mp4, v: Mp4['izler'][number], iz: Mp4['izler'][number] | undefined, ad: string, eskiVar: boolean, ses: boolean, sesHatasi: string | null): void {
    if (eskiVar) this.uyar('bilgi', 'Yeni video öncekinin yerine geçti. Geri al ile eskisine dönersin.');
    if (sesHatasi) this.uyar('uyari', `Video eklendi ama sesi yok: ${sesHatasi}`);
    else if (!ses) this.uyar('bilgi', 'Bu videoda ses yok.');
    else this.izleriSoyle(ad, m);
    if (m.yarim) this.uyar('uyari', 'Bu video yarım kalmış görünüyor (yarım inmiş ya da kopyalanmış). Eksik yerine gelince görüntü durur; dosyanın tamamını bulup yeniden ekle.');
    else if (v.cokParca || iz?.cokParca) this.uyar('uyari', 'Bu video birden çok parçadan kurgulanmış. Yalnız ilk parçanın zamanı kesin; dosyayı yeniden dışa aktarıp ekle.');
    else if (!v.hiz) this.uyar('uyari', 'Videonun kare hızı değişken. Dudak eşlemesinde kayma görürsen sabit kare hızlı bir kopya kullan.');
  }

  private async sor(yanit: Promise<boolean>): Promise<boolean> { return await yetis(yanit, 0, this.iptal.signal) && await yanit; }
  private async sil(kopya: string): Promise<void> { await fs.promises.chmod(kopya, 0o666).then(() => fs.promises.unlink(kopya)).catch(() => {}); }
  async yerDenetle(gereken: number): Promise<void> {
    const d = await fs.promises.statfs(this.klasor);
    if (d.bavail * d.bsize < gereken + 200e6) throw new KullaniciHatasi('yerYok', `Bu dosyayı eklemek için diskte yaklaşık ${(gereken / 1e9 + 0.2).toFixed(1).replace('.', ',')} GB boş yer gerekiyor. Önce yer aç.`);
  }

  private izleriSoyle(ad: string, m: Mp4): void {
    const n = m.izler.filter(i => i.tur === 'ses' && i.paketler.length).length;
    if (n > 1) this.uyar('uyari', `“${ad}” içinde ${n} ses izi var, yalnız ilki alındı. Başkası gerekirse onu WAV yapıp ekle.`);
  }
  private async sesiCoz(kaynak: string, kaynakId: Kimlik, ad: string, soyle = true, iptal: AbortSignal = this.iptal.signal): Promise<{ m: Medya; bas: number } | null> {
    const id = randomUUID(), goreli = `medya/islenmis/${id}.wav`, s = await sesiAc(kaynak, path.join(this.klasor, goreli), this.proje.oran, this.a.mainKlasor, iptal);
    if (s?.eksik && soyle) this.uyar('uyari', `“${ad}” yarım kalmış görünüyor: ${s.eksik}`);
    const bas = s ? Math.max(0, Math.round(s.basSn * this.proje.oran)) : 0;
    return s && { bas, m: { id, ad, konum: { tur: 'proje', yol: goreli }, boy: s.boy, sha256: s.sha256, tur: 'acilmis', ses: { oran: this.proje.oran, kanal: s.kanal, ornekSayisi: s.kare, depo: 'f32' }, uretim: { islem: 'sesAc', kaynaklar: [kaynakId], param: bas ? { bas } : {} } } };
  }

  private async sesDosyasi(yol: string, t: ReturnType<typeof turBul>, yeniIz: boolean): Promise<void> {
    if (t === 'baska') throw new KullaniciHatasi('tur', 'Bu dosya türü açılamıyor. WAV, MP3, FLAC, M4A, OGG, MP4 ya da SRT ekle.');
    this.klasorDenetle('ice-alinan'); this.klasorDenetle('islenmis');
    const uz = { wav: 'wav', mp4: 'm4a', mp3: 'mp3', flac: 'flac', ogg: 'ogg' }[t], id = randomUUID(), goreli = `medya/ice-alinan/${id}.${uz}`, hedef = path.join(this.klasor, goreli), ad = tabanAd(yol);
    let b: Awaited<ReturnType<typeof wavBilgisi>> | null = null;
    if (t === 'wav') { try { b = await wavBilgisi(yol); } catch (e) { throw new KullaniciHatasi('wav', e instanceof Error && e.name === 'WavHatasi' ? e.message : 'Bu WAV açılamadı.'); } if (!b.kare) throw new KullaniciHatasi('bos', 'Bu WAV dosyasında ses yok.'); }
    const boy = (await fs.promises.stat(yol)).size, mp4 = t === 'mp4' ? await bayrakla(yol, mp4Ac) : null, z = mp4?.izler.find(i => i.tur === 'ses' && i.paketler.length);
    await this.yerDenetle(boy + (z ? sesBoyu(sunumSn(z), z.kanal, this.proje.oran) : 0));
    const k = await kopyala(yol, hedef, this.iptal.signal);
    const ikiz = this.proje.medya.find(m => m.sha256 === k.sha256 && m.tur === 'iceAlinan');
    if (ikiz && this.a.sor && !await this.sor(this.a.sor('Bu ses zaten ekli.', `“${ikiz.ad}” ile aynı dosya. Bir kopyası daha eklensin mi?`, 'Yine de ekle'))) { await this.sil(hedef); throw new KullaniciHatasi('vazgecildi', 'Vazgeçildi.'); }
    await muhurle(hedef);
    const asil: Medya = { id, ad, konum: { tur: 'proje', yol: goreli }, boy: k.boy, sha256: k.sha256, tur: 'iceAlinan', ...(b ? { ses: { oran: b.oran, kanal: b.kanal, ornekSayisi: b.kare, depo: b.depo } } : {}) };
    const cozulen = b ? { m: asil, bas: 0 } : await this.sesiCoz(hedef, id, ad).catch(async (e: unknown) => { await this.sil(hedef); throw e; });
    if (!cozulen) throw new KullaniciHatasi('bos', 'Bu dosyada ses bulunamadı.');
    this.yazilabilir();
    const i = sesEkle(this.proje, cozulen.m, belgeKur(cozulen.m), ad, 'diger', cozulen.bas, yeniIz);
    if (!i) throw new KullaniciHatasi('eklenemedi', 'Ses projeye eklenemedi.');
    await this.islemUygula(b ? i : islemKur(this.proje, i.ad, [{ tablo: 'medya', id, deger: asil }, ...i.ileri]));
    if (b?.uyarilar.length) this.uyar('uyari', b.uyarilar.join(' '));
    if (mp4) this.izleriSoyle(ad, mp4);
  }

  async videoAdresi(id: Kimlik): Promise<VideoBilgisi> {
    const v = this.proje.videolar.find(x => x.id === id), m = v && this.proje.medya.find(x => x.id === (v.vekil ?? v.medya)), yol = m && this.depo.yolCoz(m);
    if (!v || !m?.video || !yol) throw new KullaniciHatasi('videoYok', 'Video dosyası projenin klasöründe bulunamadı.');
    const { en, boy, hiz } = m.video, sureSn = v.uzunluk / this.proje.oran, adres = `resona://uygulama/medya/${jetonVer(yol)}`;
    return { adres, en, boy, hiz, sureSn, ...await zamanBul(yol) };
  }

  private onbellekYolu(m: Kimlik): string { return path.join(this.klasor, 'onbellek', `${m}.tepe`); }
  tepeKoy(m: Kimlik, t: TepePiramidi): void { try { fs.mkdirSync(path.dirname(this.onbellekYolu(m)), { recursive: true }); fs.writeFileSync(this.onbellekYolu(m), tepeYaz(t)); } catch (e) { console.error('Tepe önbelleği yazılamadı:', e); } }
  private piramit(m: Medya): Promise<{ t: TepePiramidi; w: WavDosya } | null> {
    let p = this.tepeler_.get(m.id);
    if (!p) {
      p = this.tepeAcma.calistir(async () => {
        const yol = this.depo.yolCoz(m);
        if (!yol) return null;
        const w = await WavDosya.ac(yol);
        let t: TepePiramidi | null = null;
        try { t = tepeOku(await fs.promises.readFile(this.onbellekYolu(m.id))); } catch { }
        if (!t || t.kare !== w.bilgi.kare || t.kanal !== w.bilgi.kanal) { t = await w.tepeUret(); if (this.kapandi) { w.kapat(); return null; } this.tepeKoy(m.id, t); }
        return { t, w };
      });
      p.catch(() => this.tepeler_.delete(m.id));
    }
    this.tepeler_.delete(m.id); this.tepeler_.set(m.id, p);
    if (this.tepeler_.size > EN_COK_TEPE) { const [id, eski] = this.tepeler_.entries().next().value!; this.tepeler_.delete(id); eski.then(x => { if (x) setImmediate(() => x.w.kapat()); }, () => {}); }
    return p;
  }
  async tepeler(belge: Kimlik, kanal: number, bas: number, son: number, sutun: number): Promise<Float32Array> {
    const b = this.proje.belgeler.find(x => x.id === belge), parca = b?.kanallar[kanal]?.[0], m = parca && this.proje.medya.find(x => x.id === parca.medya);
    if (!parca || !m || b.kanallar[kanal]!.length !== 1) throw new KullaniciHatasi('belgeYok', 'Bu ses projede yok.');
    if (!(son > bas)) throw new KullaniciHatasi('gecersiz', 'Geçersiz aralık.');
    const p = await this.izle(this.piramit(m));
    if (!p || this.kapandi) throw new KullaniciHatasi('dosyaYok', 'Ses dosyası bulunamadı.');
    return p.w.tepeler(p.t, parca.kaynakKanal, bas + parca.bas, son + parca.bas, sutun);
  }

  async kapat(): Promise<void> {
    this.kuruldu = false;
    this.iptal.abort();
    if (!await yetis(Promise.allSettled([...this.isler]), IS_BEKLE_MS)) console.error('Proje kapanırken bitmeyen dosya işi bırakıldı.');
    const { proje } = this;
    try { this.depo.kapat(); } catch (e) { this.iptal = new AbortController(); throw e; }
    this.kapandi = true;
    if (this.yenidenYaz) clearTimeout(this.yenidenYaz);
    if (this.depo.salt === null) ozetYaz(this.klasor, proje);
    jetonlariSil();
    for (const p of this.tepeler_.values()) p.then(x => x?.w.kapat(), () => {});
    this.tepeler_.clear();
  }
}

export function bosProjeyiSil(klasor: string): boolean {
  const kendi = (g: string): boolean => /^(nesil|islem|onbellek)\/[^/]+$/.test(g) || g === 'resona.kilit' || (projeDosyasiMi(g) && !g.includes('/'));
  if (fs.readdirSync(klasor, { recursive: true, withFileTypes: true }).some(e => !e.isDirectory() && !(e.isFile() && kendi(path.relative(klasor, path.join(e.parentPath, e.name)).replaceAll('\\', '/'))))) return false;
  fs.rmSync(klasor, { recursive: true, maxRetries: 4, retryDelay: 50 });
  return true;
}

type Ozet = Omit<ProjeOzeti, 'kimlik'>;
const EN_COK_NESIL = 8 * 1024 * 1024, EN_COK_GUNLUK = 8 * 1024 * 1024, EN_COK_GUNLUK_SAYISI = 200, OZET_SURE_MS = 1500, TEK_SURE_MS = 500;
const ozetOnbellek = new Map<string, { imza: string; o: Ozet }>();
const ozetYolu = (k: string): string => path.join(k, 'onbellek', 'ozet.json');
interface Bakis { imza: string; son: number; kucuk: boolean }
function bak(klasor: string): Bakis {
  let son = 0, kucuk = true;
  const imza = ['nesil', 'islem', 'medya/kayit'].map(k => {
    try {
      const y = path.join(klasor, k), l = fs.readdirSync(y).sort(), s = (k === 'islem' ? l.slice(-3) : l.slice(-1)).map(a => fs.statSync(path.join(y, a))), t = Math.max(0, ...s.map(x => Math.floor(x.mtimeMs)));
      if (k === 'nesil' && l.filter(a => a.endsWith('.json')).slice(-2).some(a => fs.statSync(path.join(y, a)).size > EN_COK_NESIL)) kucuk = false;
      if (k === 'islem' && (l.length > EN_COK_GUNLUK_SAYISI || l.slice(-20).reduce((n, a) => n + fs.statSync(path.join(y, a)).size, 0) > EN_COK_GUNLUK)) kucuk = false;
      son = Math.max(son, t);
      return `${l.length}:${t}`;
    } catch { return '-'; }
  }).join('|');
  return { imza, son, kucuk };
}
const ozetle = (klasor: string, son: number, p: Proje, kurtarilan: number): Ozet => ({ ad: p.ad, yol: klasor, degisti: new Date(son || Date.now()).toISOString(), replik: p.replikler.filter(r => r.durum !== 'gereksiz').length, tamam: p.replikler.filter(r => r.durum !== 'bos' && r.durum !== 'yeniden' && r.durum !== 'gereksiz').length, kurtarilan });
function ozetYaz(klasor: string, p: Proje): void {
  try { const { imza, son } = bak(klasor), y = `${ozetYolu(klasor)}.${randomUUID().slice(0, 8)}`; fs.mkdirSync(path.dirname(y), { recursive: true }); fs.writeFileSync(y, JSON.stringify({ imza, id: p.id, bag: paketBagi(p)?.proje ?? null, o: { ...ozetle(klasor, son, p, 0), yol: undefined } }), { flag: 'wx' }); fs.renameSync(y, ozetYolu(klasor)); } catch (e) { console.error('Proje özeti yazılamadı:', (e as NodeJS.ErrnoException).code); }
}
function ozetOku(klasor: string, b: Bakis): Ozet | null {
  try {
    const y = ozetYolu(klasor);
    if (fs.lstatSync(y).size > 65536 || !fs.lstatSync(y).isFile()) return null;
    const x = JSON.parse(fs.readFileSync(y, 'utf8')) as { imza?: unknown; o?: Partial<Ozet> }, o = x.o, sayi = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;
    return x.imza === b.imza && o && typeof o.ad === 'string' && sayi(o.replik) && sayi(o.tamam) ? { ad: o.ad.slice(0, 200), yol: klasor, degisti: new Date(b.son || Date.now()).toISOString(), replik: o.replik, tamam: o.tamam, kurtarilan: 0 } : null;
  } catch { return null; }
}
export function projeOzeti(klasor: string, yedek: string | null, sure: { kalan: number } = { kalan: OZET_SURE_MS }): Ozet | null {
  try {
    const d = fs.readdirSync(klasor).find(projeDosyasiMi);
    if (!d && !fs.existsSync(path.join(klasor, 'nesil'))) return null;
    const b = bak(klasor), e = ozetOnbellek.get(klasor);
    if (e?.imza === b.imza) return e.o;
    let o = ozetOku(klasor, b);
    if (!o) {
      o = { ad: path.basename(klasor), yol: klasor, degisti: new Date(b.son || Date.now()).toISOString(), replik: 0, tamam: 0, kurtarilan: 0 };
      if (!b.kucuk || sure.kalan <= 0) return o;
      const t0 = performance.now(), izin = Math.min(TEK_SURE_MS, sure.kalan);
      try {
        const x = Depo.ac(klasor, { salt: true, sure: izin }), p = x.proje;
        x.kapat();
        o = ozetle(klasor, b.son, p, bekleyenKayit(klasor, yedek, p));
      } catch (h) {
        if (h instanceof DepoHatasi && h.kod === 'uzun' && izin < TEK_SURE_MS) { sure.kalan -= performance.now() - t0; return o; }
        console.error('Proje özeti okunamadı:', path.basename(klasor), h instanceof Error ? h.message : h);
      }
      sure.kalan -= performance.now() - t0;
    }
    ozetOnbellek.set(klasor, { imza: b.imza, o });
    return o;
  } catch { return null; }
}

export interface ProjeKunyesi { id: Kimlik; bag: Kimlik | null; son: number }
const kunyeler = new Map<string, { imza: string; k: ProjeKunyesi | null }>();
export function projeKunyesi(klasor: string): ProjeKunyesi | null {
  try {
    if (!fs.readdirSync(klasor).some(projeDosyasiMi) && !fs.existsSync(path.join(klasor, 'nesil'))) return null;
    const { imza, son } = bak(klasor), e = kunyeler.get(klasor);
    if (e?.imza === imza) return e.k;
    let k: ProjeKunyesi | null = null;
    try {
      const s = fs.lstatSync(ozetYolu(klasor)), x = s.isFile() && s.size <= 65536 ? JSON.parse(fs.readFileSync(ozetYolu(klasor), 'utf8')) as { imza?: unknown; id?: unknown; bag?: unknown } : null;
      if (x?.imza === imza && typeof x.id === 'string' && (x.bag === null || typeof x.bag === 'string')) k = { id: x.id, bag: x.bag, son };
    } catch { }
    if (!k) try { const d = Depo.ac(klasor, { salt: true }), p = d.proje; d.kapat(); k = { id: p.id, bag: paketBagi(p)?.proje ?? null, son }; } catch (h) { console.error('Proje kimliği okunamadı:', path.basename(klasor), h instanceof Error ? h.message : h); }
    kunyeler.set(klasor, { imza, k });
    return k;
  } catch { return null; }
}
