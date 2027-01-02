import { app, BrowserWindow, clipboard, dialog, Menu, powerMonitor, safeStorage, session, shell, type WebContents } from 'electron';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { KAYNAK_ADRESI, URUN_ADI, UYGULAMA_KIMLIGI, type AktarSonu, type AyirAyari, type KopruOlay, type ProjeOzeti, type SesDurumu, type Sonuc } from '../ortak/sozlesme.ts';
import { alimDinleme, yalnizIsaret } from '../cekirdek/islemler.ts';
import type { Kimlik, Medya, Proje } from '../ortak/proje.ts';
import { PAKET_UZANTISI, type GidisManifesti, type PaketOnizleme, type PaketSonucu, type PaketTuru } from '../ortak/paket.ts';
import { DepoHatasi } from '../cekirdek/depo.ts';
import { dahaYenisiAcilmis, paketDosyaAdi } from '../cekirdek/paket.ts';
import { sesxYaz } from '../cekirdek/sesx.ts';
import { dosyaAdi, projeDosyasiMi } from '../cekirdek/yol.ts';
import { istenenDosya, projeYeri, tekDosyaIletisi } from './acilan.ts';
import { Ayirici } from './ayir.ts';
import { Guzellestirici } from './guzellestir.ts';
import { SINAMA_DERLEMESI } from './derleme.ts';
import { islenmisTemizle } from './temizlik.ts';
import { kirpmaNotu, ondalik, yankiNotu, youtubeNotu } from './aktarNotu.ts';
import { bitmisVideo, hedefDenetle } from './bitmis-video.ts';
import { cozucuyuKur } from './cozucu.ts';
import { kaydet, kisaIleti, KullaniciHatasi } from './ipc.ts';
import { Kayit } from './kayit.ts';
import { Prova } from './prova.ts';
import { kodlayiciyiKur } from './kodlayici.ts';
import { hedefBul, donusYazisi, gidisYazisi, onizle, paketAc, paketBoyu, paketDurdu, paketHedefi, paketiIsle, paketTani, paketYaz, type AcikPaket, type PaketYazisi } from './paket.ts';
import { Oda } from './oda.ts';
import { odaOturumu } from './oda-ag.ts';
import { bosProjeyiSil, Oturum, projeOzeti, type OturumAyari } from './oturum.ts';
import { KOKEN, protokoluKur, semayiTanit } from './protokol.ts';
import { ayirAyari, bosOlur, davetMetni, dilim, dizge, donusAyari, gidisAyari, guzelAyari, islem, kanallar, karsilastirma, kimlik, kimlikListesi, kip, klipListesi, mantik, odaAcAyari, odaAdi, odaUyesi, ornek, sarmaHizi, sayi, secenek, tam, type Denet } from './sema.ts';
import { Ses } from './ses.ts';
import { BOS_TERCIH, sesTercihiOku, type SesTercihi } from './ses-tercihi.ts';
import { yetis } from './yetis.ts';

const TASLAK = !app.isPackaged || SINAMA_DERLEMESI;
const ortam = (ad: string): string | undefined => TASLAK ? process.env[ad] : undefined;

const UZAKTAN = ['remote-debugging-port', 'remote-debugging-pipe'];
if (!TASLAK && [...UZAKTAN, 'no-sandbox', 'disable-web-security', 'load-extension', 'inspect', 'inspect-brk', 'gpu-launcher', 'renderer-cmd-prefix', 'utility-cmd-prefix', 'browser-subprocess-path', 'js-flags'].some(a => app.commandLine.hasSwitch(a))) app.exit(1);
if (UZAKTAN.some(a => app.commandLine.hasSwitch(a))) app.exit(1);
if (ortam('RESONA_CDP') === '1') app.commandLine.appendSwitch('remote-debugging-port', '0');

if (ortam('RESONA_GIZLI')) app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.enableSandbox();
semayiTanit();
const GECICI = path.join(app.getPath('temp'), 'resona-sinama-derlemesi'), SAHTE = SINAMA_DERLEMESI || !!ortam('RESONA_SAHTE');
const veri = ortam('RESONA_VERI') ?? (SINAMA_DERLEMESI ? path.join(GECICI, 'veri') : undefined);
if (veri) app.setPath('userData', path.resolve(veri));
app.setName(URUN_ADI);
app.setAppUserModelId(UYGULAMA_KIMLIGI);
const ILK = app.isPackaged ? 1 : 2;
let istenen = istenenDosya(process.argv.slice(ILK), process.cwd());
if (!app.requestSingleInstanceLock({ dosya: istenen })) app.exit(0);

const MAIN = __dirname;
let pencere: BrowserWindow | null = null, oturum: Oturum | null = null, kapaniyor = false, hazirlaniyor = false, asama = '';
const wc = (): WebContents | null => pencere && !pencere.isDestroyed() ? pencere.webContents : null;
let sayfaVar = false;
const yay = (o: KopruOlay): void => { const w = wc(); if (sayfaVar && w && !w.isDestroyed()) w.send('resona:olay', o); if (o.t === 'durum') oda?.degisti(); else if (o.t === 'kayit') setImmediate(() => oda?.kayitDegisti()); };
const OLAY_MS = 1000, olaylarUlassin = async (): Promise<void> => { const w = wc(); if (sayfaVar && w && !w.isDestroyed()) await yetis(w.executeJavaScript('0').catch(() => {}), OLAY_MS); };
let oda: Oda | null = null;

interface Ayar { ses: SesTercihi; projeler: string[] }
const ayarYolu = (): string => path.join(app.getPath('userData'), 'ayar.json');
function ayarOku(): Ayar {
  const v: Ayar = { ses: BOS_TERCIH, projeler: [] };
  try {
    const x = JSON.parse(fs.readFileSync(ayarYolu(), 'utf8')) as Partial<Ayar>;
    const yazi = (s: unknown): string | null => typeof s === 'string' && s.length < 1000 ? s : null;
    v.ses = sesTercihiOku(x.ses);
    if (Array.isArray(x.projeler)) v.projeler = x.projeler.filter((p): p is string => yazi(p) !== null && path.isAbsolute(p)).slice(0, 100);
  } catch { }
  return v;
}
let ayar: Ayar;
function ayarYaz(): void {
  try { const g = `${ayarYolu()}.yeni`; fs.writeFileSync(g, JSON.stringify(ayar)); fs.renameSync(g, ayarYolu()); } catch (e) { console.error('Ayar yazılamadı:', e); }
}

let ses: Ses, kayit: Kayit, ayirici: Ayirici, prova: Prova, guzel: Guzellestirici;
const kok = (): string => path.resolve(ortam('RESONA_KLASOR') ?? (SINAMA_DERLEMESI ? path.join(GECICI, 'projeler') : path.join(app.getPath('documents'), 'Resona')));
const yedekKlasoru = (): string => path.join(app.getPath('userData'), 'yedek');
let dinlenen: Kimlik | null = null;
const oturumAyari: OturumAyari = {
  mainKlasor: MAIN, yay, get yedek() { return yedekKlasoru(); }, miks: g => ses.goruntuKoy(g), karsilastirma: () => guzel.karsilastirma, olcu: (medya, bas, son) => guzel.olcu(medya, bas, son),
  miksKur: (p, kur) => { const d = dinlenen === null ? null : alimDinleme(p, dinlenen); return d ? kur(d.proje) : kayit.goruntu(p, kur); },
  sor: async (ileti, ayrinti, evet) => await soru(ileti, ayrinti, ['Vazgeç', evet], 0, 1) === 1,
};
function dinlemeyiBirak(): void { if (dinlenen !== null) { dinlenen = null; oturum?.miksYolla(); } }

const klasorKimligi = (k: string): string => createHash('sha256').update(path.resolve(k).toLowerCase()).digest('hex').slice(0, 32);
const gercekYol = (k: string): string => { try { return fs.realpathSync.native(k); } catch { return k; } };
const ayniKlasor = (a: string, b: string): boolean => klasorKimligi(gercekYol(a)) === klasorKimligi(gercekYol(b));
function projeKlasorleri(): string[] {
  let l: string[] = [];
  try { l = fs.readdirSync(kok(), { withFileTypes: true }).filter(e => e.isDirectory()).slice(0, 5000).map(e => path.join(kok(), e.name)); } catch { }
  const var_ = new Set(l.map(klasorKimligi));
  return [...l, ...ayar.projeler.filter(p => !var_.has(klasorKimligi(p)) && !p.startsWith('\\\\') && fs.existsSync(p))];
}
function sonProjeler(): ProjeOzeti[] {
  const sure = { kalan: 1500 }, gitmeyenler = new Map(oda?.gitmeyenler().map(x => [klasorKimligi(gercekYol(x.klasor)), x.sayi]));
  return projeKlasorleri().flatMap(k => { const o = projeOzeti(k, yedekKlasoru(), sure), gitmeyen = gitmeyenler.size ? gitmeyenler.get(klasorKimligi(gercekYol(k))) : undefined; return o ? [{ kimlik: klasorKimligi(k), ...o, ...(gitmeyen ? { gitmeyen } : {}) }] : []; }).sort((a, b) => a.degisti < b.degisti ? 1 : -1).slice(0, 100);
}
const acik = (): Oturum => { if (!oturum) throw new KullaniciHatasi('projeYok', 'Açık proje yok.'); return oturum; };
const kayitsiz = (): Oturum => { const o = acik(); if (kayit.suruyor) throw new KullaniciHatasi('kayitta', 'Kayıt sürüyor. Önce kaydı durdur.'); return o; };

const TEMIZLIK_MS = 4000, TEMIZLIK_ARA_MS = 60_000, TEMIZLIK_DENEME = 5;
async function temizle(o: Oturum, kalan = TEMIZLIK_DENEME): Promise<void> {
  const mesgul = (): boolean => oturum !== o || guzel.calisiyor || o.ekleniyor || aktarimda || kayit.suruyor;
  const sonra = (): void => { if (oturum === o && kalan > 1 && o.depo.taranabilir) setTimeout(() => void temizle(o, kalan - 1), TEMIZLIK_ARA_MS); };
  if (mesgul()) return sonra();
  try { const s = await islenmisTemizle(o.depo, mesgul, (y, iptal) => guzel.tara(y, iptal)); if (!s) return sonra(); if (s.tasinan + s.silinen + s.donen) console.log(`Kullanılmayan işlenmiş ses: ${s.tasinan} çöpe, ${s.silinen} silindi, ${s.donen} geri geldi.`); } catch (e) { console.error('Kullanılmayan sesler ayıklanamadı:', e); }
}
async function projeyiAc(oku: () => Oturum | Promise<Oturum>): Promise<Sonuc> {
  if (hazirlaniyor) throw new KullaniciHatasi('mesgul', 'Bir proje zaten açılıyor.');
  hazirlaniyor = true;
  try {
    const o = await oku();
    try { await projeyiKapat(); } catch (e) { o.birak(); throw e; }
    await o.basla();
    if (kapaniyor) { o.birak(); return vazgecildi; }
    oturum = o;
    if (path.dirname(o.klasor).toLowerCase() !== kok().toLowerCase() && !ayar.projeler.includes(o.klasor)) { ayar.projeler = [o.klasor, ...ayar.projeler].slice(0, 100); ayarYaz(); }
    o.miksYolla();
    yay({ t: 'durum', durum: o.durum() });
    odayaBagla(o);
    void ses.ac(o.proje.oran).catch(e => console.error('Ses açılamadı:', e));
    setTimeout(() => { void temizle(o); }, TEMIZLIK_MS);
    return { tamam: true, deger: null };
  } finally { hazirlaniyor = false; setImmediate(istegiHatirlat); }
}
const odayaBagla = (o: Oturum): void => { oda?.projeAcildi(o).catch(e => console.error('Oda bağlanamadı:', (e as NodeJS.ErrnoException).code ?? 'bilinmiyor')); };
const istegiHatirlat = (): void => { if (istenen !== null && !hazirlaniyor && !kapaniyor) yay({ t: 'projeIstendi' }); };
function projeyiOku(klasor: string, ad: string): Oturum {
  try { return Oturum.oku(klasor, oturumAyari); } catch (e) {
    if (!(e instanceof DepoHatasi)) console.error('Proje okunamadı:', e);
    throw new KullaniciHatasi(e instanceof DepoHatasi ? e.kod : 'ic', `“${ad.length > 80 ? `${ad.slice(0, 80)}…` : ad}” açılamadı. ${kisaIleti(e)}${oturum ? ' Açık projen olduğu gibi duruyor.' : ''}`);
  }
}
let bekleyenPaket: { onizleme: PaketOnizleme; paket: AcikPaket } | null = null, paketAliniyor = false;
function paketEngeli(): string | null {
  return kayit.suruyor ? 'Kayıt sürüyor. Önce kaydı durdur, sonra paketi aç.' : aktarimda ? 'Bir dosya yazılıyor. Bitince paketi aç.' : paketAliniyor ? 'Bir paket zaten açılıyor. Bitince yeniden dene.' : oturum?.ekleniyor ? 'Dosya ekleniyor. Bitince paketi aç.' : guzel.calisiyor ? 'Ses işleniyor. Bitince paketi aç.' : hazirlaniyor ? 'Proje açılıyor. Bitince paketi aç.' : null;
}
async function paketseGoster(yol: string): Promise<boolean> {
  const t = await paketTani(yol);
  if (t === null) return false;
  if (t !== 'paket') throw new KullaniciHatasi('dosya', t.ileti);
  await oda?.yolVer();
  const engel = paketEngeli();
  if (engel) throw new KullaniciHatasi('mesgul', engel);
  const paket = await paketAc(yol), onizleme = onizle(paket, await hedefBul(paket.manifest, oturum, projeKlasorleri), randomUUID());
  bekleyenPaket = { onizleme, paket };
  yay({ t: 'paket', onizleme });
  return true;
}
async function paketiAl(kimligi: Kimlik): Promise<Sonuc<PaketSonucu>> {
  const b = bekleyenPaket;
  if (b?.onizleme.kimlik !== kimligi) throw new KullaniciHatasi('paketYok', 'Bu paket artık açık değil. Dosyayı yeniden aç.');
  await oda?.yolVer();
  const engel = paketEngeli();
  if (engel) throw new KullaniciHatasi('mesgul', engel);
  paketAliniyor = true;
  try {
    if (!await paketDurdu(b.paket)) throw new KullaniciHatasi('paketDegisti', 'Paket dosyası yerinde değil ya da değişti. Yeniden aç.');
    const { manifest: m } = b.paket, h = await hedefBul(m, oturum, projeKlasorleri);
    if (h.engel) throw new KullaniciHatasi('paketEngel', h.engel);
    if (h.hedef === 'yeni') onizle(b.paket, h, kimligi);
    if (h.hedef !== 'acik') {
      const y = await projeyiAc(h.hedef === 'yeni' ? async () => { await projeyiKapat(); const o = projeKur(m.proje.ad, m.proje.oran); o.paketten = true; return o; } : () => projeyiOku(h.klasor!, path.basename(h.klasor!)));
      if (!y.tamam) return { tamam: false, kod: y.kod, ileti: y.ileti };
    }
    const o = acik();
    if (kayit.suruyor) throw new KullaniciHatasi('mesgul', 'Kayıt sürüyor. Önce kaydı durdur, sonra paketi aç.');
    let deger: PaketSonucu;
    try { deger = await paketiIsle(o, b.paket); } catch (e) { if (h.hedef === 'yeni') await bosProjeyiKaldir(o); throw e; }
    if (bekleyenPaket === b) bekleyenPaket = null;
    return { tamam: true, deger };
  } finally { paketAliniyor = false; }
}
async function odaHedefi(m: GidisManifesti): Promise<{ o: Oturum; yeni: boolean; uygula: boolean }> {
  const h = await hedefBul(m, oturum, projeKlasorleri), eski = h.proje !== null && h.proje.oran === m.proje.oran && dahaYenisiAcilmis(h.proje, m), yeni = h.hedef === 'yeni';
  if (h.engel && !eski) throw new KullaniciHatasi('paketEngel', h.engel);
  if (h.hedef !== 'acik') {
    const y = await projeyiAc(yeni ? async () => { await projeyiKapat(); const o = projeKur(m.proje.ad, m.proje.oran); o.paketten = true; return o; } : () => projeyiOku(h.klasor!, path.basename(h.klasor!)));
    if (!y.tamam) throw new KullaniciHatasi(y.kod, y.ileti);
  }
  return { o: acik(), yeni, uygula: !eski };
}
async function odayaBasla(karakterler: Kimlik[]): Promise<void> {
  await oda!.yolVer();
  const engel = paketEngeli();
  if (engel) throw new KullaniciHatasi('mesgul', engel);
  paketAliniyor = true;
  try { await oda!.basla(karakterler); } finally { paketAliniyor = false; }
}
function odaEngeli(o: Oturum, kendi: number): boolean { return oturum !== o || kayit.suruyor || kayit.prova !== null || aktarimda || paketAliniyor || guzel.calisiyor || hazirlaniyor || kapaniyor || cikan !== null || o.depo.salt !== null || o.eklemeSayisi > kendi; }
function acmaEngeli(ad: string): string | null {
  return kayit.suruyor ? `Kayıt sürüyor. Önce kaydı durdur, sonra “${ad}” projesini aç.` : oturum?.ekleniyor ? `Dosya ekleniyor. Bitince “${ad}” projesini aç.` : guzel.calisiyor ? `Ses işleniyor. Bitince “${ad}” projesini aç.` : null;
}
async function istenenProjeyiAc(): Promise<Sonuc> {
  const dosya = istenen;
  if (dosya === null || cikan || hazirlaniyor) return vazgecildi;
  istenen = null;
  if (!projeDosyasiMi(dosya)) {
    if (await paketseGoster(dosya)) return vazgecildi;
    if (cikan || hazirlaniyor) { istenen ??= dosya; return vazgecildi; }
  }
  const y = projeYeri(dosya);
  if ('ileti' in y) throw new KullaniciHatasi('dosya', y.ileti);
  if (oturum && ayniKlasor(oturum.klasor, y.klasor)) return { tamam: true, deger: null };
  await oda?.yolVer();
  const engel = acmaEngeli(y.ad);
  if (engel) { yay({ t: 'uyari', duzey: 'uyari', ileti: engel }); return vazgecildi; }
  return projeyiAc(() => projeyiOku(y.klasor, path.basename(dosya)));
}
const KAYIT_BITER_MS = 4000, KAYIT_TOPARLA_MS = 20_000, GUZEL_BITER_MS = 3000, AKTAR_BITER_MS = 5000, CIKIS_MS = 3000;
let kapatiliyor = false;
const kapanmasin = (): void => { if (kapatiliyor) throw new KullaniciHatasi('mesgul', 'Proje kapanıyor. Yeniden açınca sürdürebilirsin.'); };
async function projeyiKapat(bosuSil = false): Promise<void> { try { await projeyiKapat_(bosuSil); } finally { kapatiliyor = false; } }
async function projeyiKapat_(bosuSil: boolean): Promise<void> {
  if (!oturum) return;
  asama = 'dışa aktarma';
  await aktarimiSor();
  asama = 'oda';
  const gonder = await oda?.kapanis((ileti, ayrinti, dugmeler) => soru(ileti, ayrinti, dugmeler, 0, 1, 2));
  kapatiliyor = true;
  await oda?.yolVer();
  const o = oturum;
  if (!o) return;
  let sesKapandi = false;
  asama = 'kayıt';
  if (kayit.suruyor && !await yetis(kayit.dur(), KAYIT_BITER_MS)) {
    console.error('Kayıt durmadı, ses aygıtı kapatılıyor.');
    await ses.kapat(); sesKapandi = true;
    if (!await yetis(kayit.dur(), KAYIT_TOPARLA_MS)) console.error('Kayıt toparlanamadı. Proje yeniden açılınca denenir.');
  }
  asama = 'odaya gönderme';
  if (gonder) await oda?.gonderipBekle();
  asama = 'ses işleme';
  ses.dur();
  const guzelBitti = await yetis(guzel.vazgec(null), GUZEL_BITER_MS);
  guzel.kapat();
  if (!guzelBitti) await yetis(guzel.vazgec(null), 1000);
  asama = 'oda';
  await oda?.projeKapaniyor();
  asama = 'proje';
  const sil = (bosuSil || o.paketten) && o.dokunulmadi;
  try { await o.kapat(); } catch (e) { odayaBagla(o); if (sesKapandi) void ses.ac(o.proje.oran).catch(h => console.error('Ses açılamadı:', h)); throw e; }
  oturum = null; asama = 'ses aygıtı';
  await ses.kapat();
  try { if (sil && o.depo.surum === 0 && !bosProjeyiSil(o.klasor)) console.error('Boş proje silinmedi, klasöründe başka dosya var.'); } catch (e) { console.error('Boş proje klasörü silinemedi:', e); }
  yay({ t: 'durum', durum: { proje: null, surum: 0, geriAd: null, yineleAd: null, diskte: true, kurtarilan: 0, salt: false } });
  yay({ t: 'oda', oda: null });
}

function projeKur(ad: string, oran?: Proje['oran']): Oturum {
  try { return Oturum.yeni(kok(), ad, oturumAyari, oran); } catch (e) {
    if (!['EPERM', 'EACCES', 'EROFS'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e;
    console.error('Proje kurulamadı:', e);
    throw new KullaniciHatasi('yazilamadi', 'Projelerin durduğu Belgeler\\Resona klasörüne yazılamıyor. Windows Güvenliği’nde klasör koruması açıksa Resona’ya izin ver, sonra yeniden dene.');
  }
}
async function bosProjeyiKaldir(o: Oturum): Promise<void> {
  if (oturum !== o || hazirlaniyor || kapaniyor || cikan || kayit.suruyor || !o.bosKuruldu) return;
  try { await projeyiKapat(true); } catch (e) { console.error('Boş proje kaldırılamadı:', e); }
}

const sinamaYolu = (ad: string): string | null => { const y = ortam(ad); try { return y ? fs.readFileSync(y, 'utf8').trim() || null : null; } catch { return null; } };
const vazgecildi: Sonuc = { tamam: false, kod: 'vazgecildi', ileti: 'Vazgeçildi.' };
async function soru(ileti: string, ayrinti: string, dugmeler: string[], varsayilan: number, sinama: number, geri = varsayilan): Promise<number> {
  if (ortam('RESONA_GIZLI')) return Number(sinamaYolu('RESONA_SINAMA_SORU') ?? sinama);
  if (!pencere) await pencereAc();
  return (await dialog.showMessageBox(pencere!, { type: 'warning', title: URUN_ADI, message: ileti, detail: ayrinti, buttons: dugmeler, defaultId: varsayilan, cancelId: geri, noLink: true })).response;
}
const SUZGEC = {
  video: [{ name: 'Video', extensions: ['mp4', 'm4v', 'mov'] }], srt: [{ name: 'Altyazı', extensions: ['srt'] }], proje: [{ name: 'Resona projesi ya da paketi', extensions: ['resona', PAKET_UZANTISI, 'dublor'] }],
  ses: [{ name: 'Ses', extensions: ['wav', 'mp3', 'flac', 'm4a', 'ogg', 'opus', 'mp4', 'mov'] }],
};
async function dosyaSec(tur: keyof typeof SUZGEC, baslik: string): Promise<string | null> {
  if (ortam('RESONA_SINAMA_DOSYA')) return sinamaYolu('RESONA_SINAMA_DOSYA');
  const s = await dialog.showOpenDialog(pencere!, { title: baslik, properties: ['openFile', 'dontAddToRecent'], filters: [...SUZGEC[tur], { name: 'Bütün dosyalar', extensions: ['*'] }] });
  return s.canceled ? null : s.filePaths[0] ?? null;
}

type Aktarilan = 'WAV' | 'Video' | 'İzler' | 'Audition projesi' | 'Paket';
const AKTARILAN: Record<Aktarilan, [string, string]> = { WAV: ['WAV dosyası', 'WAV’dan'], Video: ['bitmiş video', 'Videodan'], İzler: ['ayrılan izler', 'İzlerden'], 'Audition projesi': ['Audition projesi', 'Audition projesinden'], Paket: ['paket', 'Paketten'] };
let aktarimda = false, aktarim: Promise<void> = Promise.resolve(), vazgecme: AbortController | null = null, aktarilan: Aktarilan = 'WAV';
async function aktarimiSor(): Promise<void> {
  if (!aktarimda) return;
  const [ne, neden] = AKTARILAN[aktarilan], s = await soru(`${aktarilan} hâlâ yazılıyor.`, `Şimdi kapatırsan ${ne} oluşmaz. Projeyle ilgili hiçbir şey kaybolmaz.`, ['Bitsin, sonra kapat', `${neden} vazgeç ve kapat`, 'Geri dön'], 0, 1, 2);
  if (s === 2) throw new KullaniciHatasi('vazgecildi', 'Vazgeçildi.');
  if (s === 1) vazgecme?.abort();
  await yetis(aktarim, AKTAR_BITER_MS, vazgecme?.signal);
}
const projeUzunlugu = (p: Proje): number => [...p.klipler.map(k => k.bas + k.uzunluk), ...p.videolar.filter(v => v.goster).map(v => v.bas + v.uzunluk), ...p.replikler.map(x => x.cikis)].reduce((a, b) => Math.max(a, b), 0);
const aktarUzunlugu = (p: Proje): number => projeUzunlugu({ ...p, replikler: [] });
function eksikSesler(o: Oturum): Medya[] {
  const p = o.proje, belgeler = new Set(p.klipler.flatMap(k => k.sustur || k.kaynak.tur !== 'belge' ? [] : [k.kaynak.belge])), id = new Set(p.belgeler.filter(b => belgeler.has(b.id)).flatMap(b => b.kanallar.flat().map(x => x.medya)));
  return p.medya.filter(m => id.has(m.id) && o.depo.yolCoz(m) === null);
}
function eksikNotu(o: Oturum): string[] {
  const l = eksikSesler(o);
  return l.length ? [`${l.length === 1 ? `“${l[0]!.ad}” ses dosyası` : `${l.length} ses dosyası`} projenin klasöründe bulunamadı. O yerler sessiz.`] : [];
}
function olcum(s: { lufs?: number | null; tepe?: number }): { alan: Pick<AktarSonu, 'lufs' | 'tepeDb'>; not: string[] } {
  const lufs = s.lufs ?? null, tepeDb = s.tepe ? 20 * Math.log10(s.tepe) : null;
  return { alan: { lufs, tepeDb }, not: tepeDb === null ? [] : [`En yüksek tepe ${ondalik(tepeDb)} dB.`] };
}
async function uzantiEkle(yol: string, uzanti: '.wav' | '.mp4' | `.${typeof PAKET_UZANTISI}`): Promise<string | null> {
  if (yol.toLowerCase().endsWith(uzanti)) return yol;
  const y = yol + uzanti;
  return fs.existsSync(y) && await soru(`“${path.basename(y)}” zaten var.`, 'Üstüne yazılsın mı?', ['Vazgeç', 'Üstüne yaz'], 0, 0) !== 1 ? null : y;
}
const TAVAN_WAV = -1, TAVAN_VIDEO = -2;
const ilerle = (oran: number): void => yay({ t: 'aktar', oran, bitti: false });

async function aktarimaBasla(ne: Aktarilan, hazirla: (o: Oturum, iptal: AbortSignal) => Promise<(() => Promise<AktarSonu>) | null>): Promise<Sonuc> {
  kayitsiz();
  await oda?.yolVer();
  kapanmasin();
  const o = kayitsiz();
  if (aktarimda) throw new KullaniciHatasi('mesgul', 'Zaten bir dosya yazılıyor.');
  aktarimda = true; aktarilan = ne;
  const iptal = vazgecme = new AbortController();
  let is: (() => Promise<AktarSonu>) | null = null;
  try {
    prova.bitir();
    ses.dur();
    void guzel.karsilastir(o, null);
    is = await hazirla(o, iptal.signal);
    if (!is) return vazgecildi;
    const bitir = (oran: number, son: AktarSonu): void => { aktarimda = false; yay({ t: 'aktar', oran, bitti: true, ...son }); };
    aktarim = is().then(s => bitir(s.ileti !== undefined || s.vazgecildi ? 0 : 1, s), e => {
      if (e instanceof KullaniciHatasi) return bitir(0, e.kod === 'vazgecildi' ? { vazgecildi: true } : { ileti: e.message });
      console.error(`${ne} yazılamadı:`, e);
      bitir(0, { ileti: `${ne} yazılamadı. ${kisaIleti(e)}` });
    });
    return { tamam: true, deger: null };
  } finally { if (!is) aktarimda = false; }
}

const wavAktar = (bit: 16 | 24 | 32, youtube: boolean): Promise<Sonuc> => aktarimaBasla('WAV', async (o, iptal) => {
  const uzunluk = aktarUzunlugu(o.proje);
  if (!o.proje.klipler.length) throw new KullaniciHatasi('bos', 'Çizelgede henüz ses yok.');
  let yol = sinamaYolu('RESONA_SINAMA_KAYDET');
  if (!yol && ortam('RESONA_SINAMA_KAYDET')) return null;
  if (!yol) {
    const s = await dialog.showSaveDialog(pencere!, { title: 'WAV al', defaultPath: path.join(o.klasor, `${dosyaAdi(o.proje.ad)}.wav`), filters: [{ name: 'WAV', extensions: ['wav'] }], properties: ['showOverwriteConfirmation', 'dontAddToRecent'] });
    if (s.canceled || !s.filePath) return null;
    yol = s.filePath;
  }
  yol = await uzantiEkle(yol, '.wav');
  if (!yol) return null;
  const g = path.relative(path.join(o.klasor, 'medya'), yol);
  if (!g.startsWith('..') && !path.isAbsolute(g)) throw new KullaniciHatasi('hedef', 'Projenin medya klasörüne yazılamaz. Başka bir klasör seç.');
  const d = await fs.promises.statfs(path.dirname(yol));
  if (d.bavail * d.bsize < uzunluk * 2 * (bit / 8 + (youtube ? 4 : 0)) + 50e6) throw new KullaniciHatasi('yerYok', 'WAV için diskte yeterli yer yok.');
  const hedef = yol, notlar = eksikNotu(o);
  return async () => {
    const s = await ses.aktar(randomUUID(), hedef, bit, 0, uzunluk, ilerle, iptal, { kuyruk: 'uzat', ...(youtube ? { youtube: TAVAN_WAV } : {}) });
    if (s.kod === 'vazgecildi') return { vazgecildi: true };
    if (!s.tamam) return { ileti: s.ileti ?? 'WAV yazılamadı.' };
    if ((s.tepe ?? 0) > 1 && s.kirpilan) notlar.unshift(kirpmaNotu(s.tepe!));
    else if ((s.tepe ?? 0) > 1 && bit === 32) notlar.unshift('Ses yer yer 0 dB üstünde. 32 bit dosyada kırpılmadı ama başka programda kısman gerekir.');
    if (s.kuyruk) notlar.push(yankiNotu(s.kuyruk, o.proje.oran));
    const olc = olcum(s);
    return { dosyaAdi: path.basename(hedef), ...olc.alan, notlar: [...s.youtube ? [youtubeNotu(s.youtube, s.lufs ?? null)] : [], ...notlar, ...s.uyarilar ?? [], ...olc.not] };
  };
});

const izleriAyir = (a: AyirAyari): Promise<Sonuc> => aktarimaBasla('İzler', async (o, iptal) => {
  const notlar = eksikNotu(o), is = await ayirici.hazirla(o, a, aktarUzunlugu(o.proje), iptal);
  return async () => { const s = await is(); return s.notlar ? { ...s, notlar: [...s.notlar, ...notlar] } : s; };
});

const sesxAktar = (): Promise<Sonuc> => aktarimaBasla('Audition projesi', async o => {
  if (!o.proje.klipler.length) throw new KullaniciHatasi('bos', 'Çizelgede henüz ses yok.');
  o.yazilabilir();
  return async () => {
    const taban = dosyaAdi(o.proje.ad), klasor = path.join(o.klasor, 'Audition');
    await fs.promises.mkdir(klasor, { recursive: true });
    if (!(await fs.promises.lstat(klasor)).isDirectory()) throw new KullaniciHatasi('bag', 'Projenin Audition klasörü başka bir yere yönlendirilmiş. O klasörü kaldırıp yeniden dene.');
    for (let i = 1; i < 1000; i++) {
      const ad = `${taban}${i > 1 ? ` ${i}` : ''}.sesx`, hedef = path.join(klasor, ad);
      if (fs.existsSync(hedef)) continue;
      const s = sesxYaz(o.proje, ad, m => { const y = m.konum.tur === 'proje' ? o.depo.yolCoz(m) : null; return y ? { mutlak: y, goreli: path.relative(klasor, y).replaceAll('\\', '/') } : null; }), gecici = `${hedef}.${randomUUID()}.yarim`;
      try { await fs.promises.writeFile(gecici, s.metin, { flag: 'wx', flush: true }); await fs.promises.rename(gecici, hedef); } catch (e) { await fs.promises.rm(gecici, { force: true }).catch(() => {}); throw e; }
      ayirici.gosterilecek(klasor);
      return { dosyaAdi: ad, klasorVar: true, notlar: s.notlar };
    }
    return { ileti: 'Bu klasörde çok fazla .sesx dosyası var. Bir kısmını kaldırıp yeniden dene.' };
  };
});

const videoAktar = (youtube: boolean): Promise<Sonuc> => aktarimaBasla('Video', async (o, iptal) => {
  const p = o.proje, v = p.videolar.find(x => x.goster), m = v && p.medya.find(x => x.id === v.medya), kaynak = m && o.depo.yolCoz(m);
  if (!v || !m) throw new KullaniciHatasi('videoYok', 'Projede video yok.');
  if (!kaynak) throw new KullaniciHatasi('videoYok', 'Video dosyası projenin klasöründe bulunamadı.');
  if (!p.klipler.length) throw new KullaniciHatasi('bos', 'Çizelgede henüz ses yok.');
  let yol = sinamaYolu('RESONA_SINAMA_KAYDET');
  if (!yol && ortam('RESONA_SINAMA_KAYDET')) return null;
  if (!yol) {
    const s = await dialog.showSaveDialog(pencere!, { title: 'Bitmiş videoyu kaydet', defaultPath: path.join(o.klasor, `${dosyaAdi(p.ad)}.mp4`), filters: [{ name: 'MP4 video', extensions: ['mp4'] }], properties: ['showOverwriteConfirmation', 'dontAddToRecent'] });
    if (s.canceled || !s.filePath) return null;
    yol = s.filePath;
  }
  yol = await uzantiEkle(yol, '.mp4');
  if (!yol) return null;
  await hedefDenetle(yol, path.join(o.klasor, 'medya'), kaynak, m.sha256);
  const hedef = yol, notlar = eksikNotu(o), hiz = m.video?.hiz;
  return async () => {
    let miks: Awaited<ReturnType<typeof ses.aktar>> | null = null;
    const s = await bitmisVideo({
      kaynak, hedef, mainKlasor: MAIN, projeOrani: p.oran, bas: v.bas - (hiz ? Math.round(v.ilkKare * hiz.payda / hiz.pay * p.oran) : 0), iptal, araKat: youtube ? 2 : 1,
      miks: async (y, bas, son, ilerleme) => miks = await ses.aktar(randomUUID(), y, 32, bas, son, ilerleme, iptal, { kuyruk: 'sondur', ...(youtube ? { youtube: TAVAN_VIDEO } : {}) }), ilerle,
    });
    const w = miks as Awaited<ReturnType<typeof ses.aktar>> | null, olc = olcum({ lufs: w?.lufs ?? null, tepe: s.tepe });
    return { dosyaAdi: path.basename(hedef), ...olc.alan, notlar: [...w?.youtube ? [youtubeNotu(w.youtube, w.lufs ?? null)] : [], ...(s.kirpilan ? [kirpmaNotu(s.tepe)] : []), ...notlar, ...(w?.kuyruk ? ['Yankı videodan uzun sürüyor. Videonun sonunda yumuşakça kısılır.'] : []), ...s.notlar, ...w?.uyarilar ?? [], ...olc.not] };
  };
});

const paketAktar = (tur: PaketTuru, kisi: string, hazirla: (o: Oturum) => PaketYazisi): Promise<Sonuc> => aktarimaBasla('Paket', async (o, iptal) => {
  const y = hazirla(o);
  let yol = sinamaYolu('RESONA_SINAMA_KAYDET');
  if (!yol && ortam('RESONA_SINAMA_KAYDET')) return null;
  if (!yol) {
    const s = await dialog.showSaveDialog(pencere!, { title: tur === 'gidis' ? 'Oyuncu paketini kaydet' : 'Kayıt paketini kaydet', defaultPath: path.join(o.klasor, `${paketDosyaAdi(tur, o.proje.ad, kisi)}.${PAKET_UZANTISI}`), filters: [{ name: 'Resona paketi', extensions: [PAKET_UZANTISI] }], properties: ['showOverwriteConfirmation', 'dontAddToRecent'] });
    if (s.canceled || !s.filePath) return null;
    yol = s.filePath;
  }
  yol = await uzantiEkle(yol, `.${PAKET_UZANTISI}`);
  if (!yol) return null;
  await paketHedefi(yol, path.join(o.klasor, 'medya'));
  const d = await fs.promises.statfs(path.dirname(yol)), gereken = paketBoyu(y);
  if (d.bavail * d.bsize < gereken) throw new KullaniciHatasi('yerYok', `Paket için diskte yaklaşık ${Math.max(0.1, gereken / 1e9).toFixed(1).replace('.', ',')} GB boş yer gerekiyor. Yer aç ya da başka bir klasör seç.`);
  const hedef = yol;
  return async () => {
    const { degisen } = await paketYaz(hedef, y, iptal, ilerle);
    ayirici.gosterilecek(path.dirname(hedef));
    return { dosyaAdi: path.basename(hedef), klasorVar: true, notlar: [...y.notlar, ...(degisen ? [`${degisen} dosya sonradan değişmiş görünüyor. Olduğu gibi pakete kondu.`] : [])] };
  };
});

function odaKur(): Oda {
  const yerel = !app.isPackaged, panoYolu = yerel ? ortam('RESONA_SINAMA_PANO') : undefined, hiz = Number((yerel && ortam('RESONA_SINAMA_ODA_HIZ')) || 1), kasaVar = (): Promise<boolean> => safeStorage.isAsyncEncryptionAvailable().catch(() => false);
  return new Oda({
    kok: path.join(app.getPath('userData'), 'oda'), tasiyici: () => odaOturumu(app.getVersion()), yerel, hiz: hiz > 0 ? hiz : 1, yay, oturum: () => oturum, engel: odaEngeli, caliyor: () => ses.caliyor, kayitta: () => kayit.suruyor, ayniKlasor, hedefAc: odaHedefi, bosuKaldir: bosProjeyiKaldir,
    pano: { oku: async () => panoYolu ? fs.promises.readFile(panoYolu, 'utf8') : ortam('RESONA_GIZLI') ? '' : clipboard.readText(), yaz: async m => { if (panoYolu) await fs.promises.writeFile(panoYolu, m); else if (!ortam('RESONA_GIZLI')) await clipboard.writeText(m); } },
    kasa: { sifrele: async s => await kasaVar() ? (await safeStorage.encryptStringAsync(s)).toString('base64') : null, coz: async s => { try { return await kasaVar() ? (await safeStorage.decryptStringAsync(Buffer.from(s, 'base64'))).result : null; } catch { return null; } } },
  });
}

function ipcKur(): void {
  const k = <const D extends readonly Denet<any>[]>(ad: string, sema: D, f: Parameters<typeof kaydet<D>>[4]): void => kaydet(`resona:${ad}`, KOKEN, wc, sema, f);
  const tamam: Sonuc = { tamam: true, deger: null };
  const sessiz = (f: () => unknown): (() => Promise<Sonuc>) => async () => { await f(); return tamam; };
  k('sonProjeler', [], sonProjeler);
  k('yeniProje', [dizge(200, 1), bosOlur(dizge(32767, 3))], async (ad, video) => {
    if (!ad.trim()) throw new KullaniciHatasi('ad', 'Dublaja bir ad ver.');
    const yol = video === 'sec' ? await dosyaSec('video', 'Video seç') : video;
    if (video !== null && !yol) return vazgecildi;
    const y = await projeyiAc(async () => { await projeyiKapat(); return projeKur(ad); });
    if (y.tamam && yol) { const o = acik(); try { await o.ekle(yol, video === 'sec' ? 'video' : null); } catch (e) { await bosProjeyiKaldir(o); throw e; } }
    return y;
  });
  k('projeAc', [bosOlur(dizge(32, 32))], async id => {
    const d = id === null ? await dosyaSec('proje', 'Proje aç') : null;
    if (id === null && !d) return vazgecildi;
    if (d && !projeDosyasiMi(d) && await paketseGoster(d)) return vazgecildi;
    const klasor = d ? path.dirname(d) : projeKlasorleri().find(x => klasorKimligi(x) === id);
    if (!klasor) throw new KullaniciHatasi('projeYok', 'Bu proje artık yerinde değil.');
    const tek = d && tekDosyaIletisi(d);
    if (tek) throw new KullaniciHatasi('dosya', tek);
    if (oturum && ayniKlasor(oturum.klasor, klasor)) { yay({ t: 'durum', durum: oturum.durum() }); return tamam; }
    await oda?.yolVer();
    const engel = acmaEngeli(path.basename(klasor).slice(0, 80));
    if (engel) throw new KullaniciHatasi('mesgul', engel);
    return projeyiAc(() => projeyiOku(klasor, path.basename(d ?? klasor)));
  });
  k('istenenProje', [], istenenProjeyiAc);
  k('birakilanProje', [dizge(32767, 3)], yol => { istenen = yol; return istenenProjeyiAc(); });
  k('projeKapat', [], sessiz(() => projeyiKapat()));
  k('kapanisHazir', [], sessiz(() => kapanisHazir?.()));
  k('uygula', [islem], async i => { await (yalnizIsaret(i) ? acik() : kayitsiz()).islemUygula(i); return tamam; });
  k('geriAl', [], sessiz(() => oda!.geriSar(kayitsiz(), 'geriAl')));
  k('yinele', [], sessiz(() => oda!.geriSar(kayitsiz(), 'yinele')));
  k('noktaKoy', [dizge(200, 1)], async ad => ({ tamam: true, deger: acik().nokta(ad) }));
  k('noktalar', [], () => acik().noktalar());
  k('noktayaDon', [dizge(200, 1)], id => { oda!.noktayaDon(kayitsiz(), id); return tamam; });
  k('dosyaEkle', [secenek('video', 'ses', 'srt')], async tur => {
    const o = kayitsiz(), yol = await dosyaSec(tur, tur === 'video' ? 'Video ekle' : tur === 'srt' ? 'Altyazı ekle' : 'Ses ekle');
    if (!yol) return vazgecildi;
    if (kayitsiz() !== o) throw new KullaniciHatasi('projeYok', 'Dosya seçilirken proje değişti. Yeniden ekle.');
    await oda?.yolVer();
    await o.ekle(yol, tur);
    return tamam;
  });
  k('birakilan', [dizge(32767, 3), bosOlur(mantik)], async (yol, yeniIz) => { if (await paketseGoster(yol)) return vazgecildi; await oda?.yolVer(); await kayitsiz().ekle(yol, null, yeniIz ?? false); return tamam; });
  k('videoAdresi', [kimlik], async id => ({ tamam: true, deger: await acik().videoAdresi(id) }));
  k('tepeler', [kimlik, tam(0, 63), ornek, ornek, tam(1, 16384)], async (b, kanal, bas, son, sutun) => ({ tamam: true, deger: await acik().tepeler(b, kanal, bas, son, sutun) }));
  k('sesDurumu', [], async (): Promise<SesDurumu> => { if (!ses.durum.girisler.length && !ses.durum.cikislar.length) await ses.listele(); return ses.durum; });
  k('girisSec', [bosOlur(dizge(1000)), kip], async (id, kp) => { if (kayit.suruyor) kayitsiz(); await ses.girisSec(id, kp); return tamam; });
  k('cikisSec', [bosOlur(dizge(1000))], async id => { if (kayit.suruyor) kayitsiz(); await ses.cikisSec(id); return tamam; });
  k('girisKanal', [kanallar], async l => { if (kayit.suruyor) kayitsiz(); await ses.girisKanal(l); return tamam; });
  k('surucuPaneli', [], async () => { if (kayit.suruyor) kayitsiz(); await ses.surucuPaneli(); return tamam; });
  k('girisDuzeyKoy', [sayi(-200, 200)], async db => { if (kayit.suruyor) kayitsiz(); await ses.girisDuzeyKoy(db); return tamam; });
  k('aygitYenile', [], async () => { kayitsiz(); await ses.yenile(); return tamam; });
  k('cal', [ornek, dilim], async (konum, dongu) => {
    const son = projeUzunlugu(kayitsiz().proje);
    prova.bitir();
    dinlemeyiBirak();
    if (konum >= son && !dongu) { ses.dur(); yay({ t: 'saat', caliyor: false, konum, anMs: performance.timeOrigin + performance.now() }); return tamam; }
    await ses.cal(konum, dongu, son);
    return tamam;
  });
  k('alimDinle', [kimlik], async alim => {
    const o = kayitsiz(), d = alimDinleme(o.proje, alim), a = o.proje.alimlar.find(x => x.id === alim), m = o.proje.medya.find(x => x.id === a?.hamMedya);
    if (!d) throw new KullaniciHatasi('alimYok', 'Bu kaydın çizelgede duyulacak yeri yok.');
    if (m && o.depo.yolCoz(m) === null) throw new KullaniciHatasi('dosyaYok', 'Bu kaydın ses dosyası projenin klasöründe bulunamadı.');
    prova.bitir();
    dinlenen = alim;
    o.miksYolla();
    try { await ses.cal(d.bas, null, d.son); } catch (e) { dinlemeyiBirak(); throw e; }
    return { tamam: true, deger: { bas: d.bas, son: d.son } };
  });
  k('sar', [ornek, sarmaHizi], async (konum, hiz) => {
    const son = projeUzunlugu(kayitsiz().proje);
    prova.bitir();
    dinlemeyiBirak();
    if (hiz > 0 ? konum >= son : konum <= 0) { ses.dur(); yay({ t: 'saat', caliyor: false, konum, anMs: performance.timeOrigin + performance.now() }); return tamam; }
    await ses.sar(konum, hiz, son);
    return tamam;
  });
  k('tara', [ornek, ornek], async (konum, once) => {
    if (kayit.suruyor || !oturum) return tamam;
    try { await ses.tara(konum, once); } catch (e) { if (!(e instanceof KullaniciHatasi)) throw e; }
    return tamam;
  });
  k('provaBasla', [bosOlur(kimlik), ornek, tam(0, 30), bosOlur(kimlik), mantik, mantik], async (r, konum, gs, iz, bip, dongu) => {
    await oda?.yolVer();
    kapanmasin();
    const o = kayitsiz();
    if (o.ekleniyor) throw new KullaniciHatasi('mesgul', 'Dosya ekleniyor. Bitince prova yapabilirsin.');
    dinlemeyiBirak();
    await prova.basla(o, r, konum, gs, iz, bip, dongu, projeUzunlugu(o.proje));
    return tamam;
  });
  k('dur', [], async () => { if (!kayit.suruyor) ses.dur(); return tamam; });
  k('kayitBasla', [bosOlur(kimlik), ornek, tam(0, 30), bosOlur(kimlik), bosOlur(mantik)], async (r, konum, gs, iz, bip) => {
    await oda?.yolVer();
    kapanmasin();
    const o = acik();
    if (aktarimda) throw new KullaniciHatasi('mesgul', `${aktarilan} yazılıyor. Bitince kaydedebilirsin.`);
    if (o.ekleniyor) throw new KullaniciHatasi('mesgul', 'Dosya ekleniyor. Bitince kaydedebilirsin.');
    prova.bitir();
    dinlemeyiBirak();
    void guzel.karsilastir(o, null);
    await kayit.basla(o, r, konum, gs, iz, bip ?? true);
    return tamam;
  });
  k('kayitDur', [], sessiz(() => kayit.dur()));
  k('wavAktar', [secenek(16, 24, 32), bosOlur(mantik)], (b, y) => wavAktar(b as 16 | 24 | 32, y ?? false));
  k('sesxAktar', [], sesxAktar);
  k('izleriAyir', [ayirAyari], izleriAyir);
  k('ayirYeri', [mantik], async sec => {
    const o = acik();
    if (sec) {
      const yol = ortam('RESONA_SINAMA_KLASOR') ? sinamaYolu('RESONA_SINAMA_KLASOR') : (await dialog.showOpenDialog(pencere!, { title: 'İzlerin yazılacağı klasör', defaultPath: ayirici.yeri(o), properties: ['openDirectory', 'createDirectory', 'dontAddToRecent'] })).filePaths[0];
      if (!yol) return vazgecildi;
      if (acik() !== o) throw new KullaniciHatasi('projeYok', 'Klasör seçilirken proje değişti. Yeniden seç.');
      ayirici.yerKoy(o, yol);
    }
    return { tamam: true, deger: ayirici.yerAdi(o) };
  });
  k('ayirAc', [], async () => {
    const y = ayirici.klasor;
    if (!y) throw new KullaniciHatasi('yok', 'Klasör artık yerinde değil.');
    if (!ortam('RESONA_GIZLI') && await shell.openPath(y)) throw new KullaniciHatasi('acilmadi', 'Klasör açılamadı.');
    return tamam;
  });
  k('videoAktar', [bosOlur(mantik)], y => videoAktar(y ?? false));
  k('gidisPaketi', [gidisAyari], a => paketAktar('gidis', a.kisi, o => gidisYazisi(o, a)));
  k('donusPaketi', [donusAyari], a => paketAktar('donus', a.kisi, o => donusYazisi(o, a)));
  k('paketAl', [kimlik], paketiAl);
  k('paketBirak', [kimlik], id => { if (bekleyenPaket?.onizleme.kimlik === id && !paketAliniyor) bekleyenPaket = null; return tamam; });
  k('odaKurulumu', [], async () => ({ tamam: true, deger: await oda!.kurulum() }));
  k('odaAc', [odaAcAyari], async a => { await oda!.ac(a); return tamam; });
  k('odaDavetKopyala', [], sessiz(() => oda!.davetKopyala()));
  k('odaDavetOku', [davetMetni], async m => ({ tamam: true, deger: await oda!.davetOku(m) }));
  k('odaKatil', [kimlik, odaAdi], async (d, ad) => ({ tamam: true, deger: await oda!.katil(d, ad) }));
  k('odaBasla', [kimlikListesi], async l => { await odayaBasla(l); await olaylarUlassin(); return tamam; });
  k('odaKarakterler', [kimlikListesi], async l => { await oda!.karakterler(l); return tamam; });
  k('odaKendiliginden', [mantik], async a => { await oda!.kendiliginden(a); return tamam; });
  k('odaSimdi', [], sessiz(() => oda!.simdi()));
  k('odaVideoGonder', [], sessiz(() => oda!.videoGonder()));
  k('odaCikar', [odaUyesi], async u => { await oda!.cikar(u); return tamam; });
  k('odaKapat', [], sessiz(() => oda!.kapat()));
  k('odaAyril', [], sessiz(() => oda!.ayril()));
  k('efektler', [], () => ses.efektler);
  k('guzellestir', [klipListesi, guzelAyari], async (klipler, a) => { const o = kayitsiz(); o.yazilabilir(); o.otoNokta('Sesi güzelleştirmeden önce'); return { tamam: true, deger: await guzel.basla(o, klipler, a) }; });
  k('guzelVazgec', [kimlik], async is => { await guzel.vazgec(is); return tamam; });
  k('sesimiDinle', [klipListesi], async klipler => ({ tamam: true, deger: await guzel.dinle(kayitsiz(), klipler) }));
  k('karsilastir', [bosOlur(karsilastirma)], async x => { await guzel.karsilastir(kayitsiz(), x); return tamam; });
  k('aktarVazgec', [], sessiz(() => vazgecme?.abort()));
  k('surum', [], () => app.getVersion());
  k('kaynakAc', [secenek('kod', 'lisans')], async ne => {
    if (ortam('RESONA_GIZLI')) return tamam;
    if (ne === 'kod') await shell.openExternal(KAYNAK_ADRESI);
    else if (await shell.openPath(app.isPackaged ? path.join(path.dirname(process.execPath), 'lisanslar') : path.join(MAIN, '..', '..', 'lisanslar'))) throw new KullaniciHatasi('acilmadi', 'Lisans klasörü açılamadı.');
    return tamam;
  });
}

app.on('web-contents-created', (_e, w) => {
  w.setWindowOpenHandler(() => ({ action: 'deny' }));
  for (const olay of ['will-navigate', 'will-redirect', 'will-frame-navigate', 'will-attach-webview'] as const) w.on(olay as 'will-navigate', e => e.preventDefault());
});

async function pencereAc(): Promise<void> {
  const p = new BrowserWindow({
    width: 1440, height: 900, minWidth: 960, minHeight: 600, show: false, backgroundColor: '#17181b', title: URUN_ADI, autoHideMenuBar: true, ...(app.isPackaged ? {} : { icon: path.join(MAIN, '..', '..', 'paket', 'resona.ico') }),
    webPreferences: {
      preload: path.join(MAIN, 'preload.cjs'), sandbox: true, contextIsolation: true, webSecurity: true, nodeIntegration: false, nodeIntegrationInWorker: false,
      webviewTag: false, spellcheck: false, devTools: TASLAK, backgroundThrottling: false,
    },
  });
  pencere = p;
  p.once('ready-to-show', () => { if (!ortam('RESONA_GIZLI')) return p.show(); p.setSkipTaskbar(true); p.setPosition(-20000, 0); p.showInactive(); });
  p.on('close', e => { if (!kapaniyor) { e.preventDefault(); void cik(); } });
  p.on('closed', () => { pencere = null; sayfaVar = false; });
  p.on('query-session-end', () => { if (kayit.suruyor) void kayit.dur(); });
  p.webContents.on('render-process-gone', (_e, d) => {
    sayfaVar = false;
    if (kapaniyor || d.reason === 'clean-exit') return;
    console.error('Arayüz süreci durdu:', d.reason);
    setTimeout(() => { if (!p.isDestroyed()) p.webContents.reload(); }, 300);
  });
  p.webContents.on('did-finish-load', () => { sayfaVar = true; if (oturum) yay({ t: 'durum', durum: oturum.durum() }); yay({ t: 'ses', ses: ses.durum }); oda?.yenidenYay(); if (istenen !== null) yay({ t: 'projeIstendi' }); });
  await p.loadURL(`${KOKEN}/`);
}

let cikan: Promise<void> | null = null;
const cik = (): Promise<void> => cikan ??= kapan().finally(() => { cikan = null; istegiHatirlat(); });
let kapanisHazir: (() => void) | null = null;
const YAZI_BEKLE_MS = 2000;
async function yaziyiAl(): Promise<void> {
  if (!oturum || !sayfaVar || !wc() || kayit.suruyor) return;
  await new Promise<void>(c => { kapanisHazir = c; setTimeout(c, YAZI_BEKLE_MS); yay({ t: 'kapaniyor' }); });
  kapanisHazir = null;
}
async function kapan(): Promise<void> {
  if (kapaniyor) return;
  asama = 'başlangıç';
  const t0 = performance.now(), yokla = setInterval(() => console.error(`Kapanış sürüyor: ${asama}, ${Math.round((performance.now() - t0) / 1000)} sn`), 3000);
  try { await kapanisi(); } finally { clearInterval(yokla); }
}
async function kapanisi(): Promise<void> {
  asama = 'yazı';
  await yaziyiAl();
  try { await projeyiKapat(); } catch (e) {
    if (e instanceof KullaniciHatasi && e.kod === 'vazgecildi') { if (!pencere) await pencereAc(); return; }
    console.error('Proje kapatılamadı:', e);
    if (await soru('Son değişiklikler diske yazılamadı.', 'Diskte yer aç ya da diski yeniden tak, sonra bir daha kapat. Şimdi kapatırsan son değişiklikler kaybolur; ses kayıtların durur.', ['Geri dön', 'Yine de kapat'], 0, 0) === 0) return;
  }
  kapaniyor = true; asama = 'ses aygıtı';
  if (istenen !== null) yenidenAc();
  try { await ses.kapat(); } finally { setTimeout(() => { console.error('Pencereler kapanmadı, program sonlandırıldı.'); app.exit(0); }, CIKIS_MS); app.quit(); }
}

const yenidenAc = (): void => app.relaunch({ args: [...process.argv.slice(1, ILK), ...(istenen === null ? [] : [istenen])] });
app.on('second-instance', (_e, _argv, _klasor, ek) => {
  const dosya = (ek as { dosya?: unknown } | null)?.dosya;
  if (typeof dosya === 'string') istenen = dosya;
  if (kapaniyor) return yenidenAc();
  if (istenen !== null) yay({ t: 'projeIstendi' });
  if (!pencere) return;
  if (pencere.isMinimized()) pencere.restore();
  if (!ortam('RESONA_GIZLI')) pencere.focus();
});
app.on('window-all-closed', () => { if (kapaniyor) app.quit(); else void cik(); });
app.on('before-quit', e => { if (!kapaniyor) { e.preventDefault(); void cik(); } });
process.on('unhandledRejection', e => console.error('Yakalanmayan hata:', e));

void app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  ayar = ayarOku();
  const o = session.defaultSession;
  o.setPermissionRequestHandler((_w, _i, cb) => cb(false));
  o.setPermissionCheckHandler(() => false);
  o.setDevicePermissionHandler(() => false);
  o.setDisplayMediaRequestHandler((_i, cb) => cb({}));
  o.on('will-download', e => e.preventDefault());
  let tablo: Record<string, string> = {};
  try { tablo = JSON.parse(fs.readFileSync(path.join(MAIN, 'arayuz-tablosu.json'), 'utf8')) as Record<string, string>; } catch (e) { console.error('Arayüz dosya tablosu okunamadı:', e); }
  protokoluKur(o, { konak: 'uygulama', kok: path.join(MAIN, '..', 'arayuz'), tablo, medya: true });
  cozucuyuKur(MAIN);
  kodlayiciyiKur(MAIN);
  const aygit = ortam('RESONA_AYGIT') ?? (app.isPackaged ? path.join(process.resourcesPath, 'yerel', 'resona-aygit.exe') : path.join(MAIN, '..', 'yerel', 'resona-aygit.exe'));
  const efektYolu = ortam('RESONA_EFEKT') ?? (app.isPackaged ? path.join(process.resourcesPath, 'yerel', 'resona-efekt.node') : path.join(MAIN, '..', 'yerel', 'resona-efekt.node'));
  ses = new Ses({
    exe: aygit.endsWith('.mjs') ? ortam('RESONA_NODE') ?? 'node' : aygit, arg: aygit.endsWith('.mjs') ? [aygit] : [], motorYolu: path.join(MAIN, 'motor.cjs'), efektYolu, sahte: SAHTE,
    tercih: ayar.ses, tercihYaz: t => { if (SAHTE) return; ayar.ses = t; ayarYaz(); }, yay,
  });
  kayit = new Kayit(ses, yay, path.join(app.getPath('userData'), 'bip'), yedekKlasoru());
  ayirici = new Ayirici(ses, yay);
  guzel = new Guzellestirici({ isciYolu: path.join(MAIN, 'isci.cjs'), efektYolu, yay, kayitta: () => kayit.suruyor });
  prova = new Prova(ses, kayit, yay);
  oda = odaKur();
  ses.calmaBittiOlayi = () => { prova.bitir(); dinlemeyiBirak(); };
  powerMonitor.on('suspend', () => { if (kayit.suruyor) void kayit.dur(); });
  powerMonitor.on('resume', () => oda?.uyandi());
  ipcKur();
  await pencereAc();
}).catch(e => { console.error('Açılamadı:', e); dialog.showErrorBox(URUN_ADI, 'Program açılamadı. Yeniden kurmayı dene.'); app.exit(1); });
