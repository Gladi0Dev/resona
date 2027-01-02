import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { OdaAcAyari } from '../ortak/oda.ts';
import type { DonusAyari, GidisAyari } from '../ortak/paket.ts';
import type { AyirAyari, GuzelAyar, Islem, Karsilastirma, KopruApi, KopruOlay, SesKipi } from '../ortak/sozlesme.ts';

const c = (kanal: string, ...a: unknown[]): Promise<never> => ipcRenderer.invoke(`resona:${kanal}`, ...a) as Promise<never>;

const yolu = (dosya: File): string => { try { return webUtils.getPathForFile(dosya); } catch { return ''; } };
const DOSYA_DEGIL = Promise.resolve({ tamam: false, kod: 'dosyaDegil', ileti: 'Bilgisayarındaki bir dosyayı bırak.' } as never);

const api: KopruApi = {
  sonProjeler: () => c('sonProjeler'),
  yeniProje: (ad: string, video: File | 'sec' | null = null) => {
    if (video === null || video === 'sec') return c('yeniProje', ad, video);
    const yol = yolu(video);
    return yol ? c('yeniProje', ad, yol) : DOSYA_DEGIL;
  },
  projeAc: (kimlik: string | null) => c('projeAc', kimlik),
  istenenProje: () => c('istenenProje'),
  birakilanProje: (dosya: File) => { const yol = yolu(dosya); return yol ? c('birakilanProje', yol) : DOSYA_DEGIL; },
  projeKapat: () => c('projeKapat'),
  kapanisHazir: () => c('kapanisHazir'),
  surum: () => c('surum'),
  kaynakAc: (ne: 'kod' | 'lisans') => c('kaynakAc', ne),
  uygula: (islem: Islem) => c('uygula', islem),
  geriAl: () => c('geriAl'),
  yinele: () => c('yinele'),
  noktaKoy: (ad: string) => c('noktaKoy', ad),
  noktalar: () => c('noktalar'),
  noktayaDon: (kimlik: string) => c('noktayaDon', kimlik),
  dosyaEkle: (tur: 'video' | 'ses' | 'srt') => c('dosyaEkle', tur),
  birakilan: (dosya: File, yeniIz = false) => { const yol = yolu(dosya); return yol ? c('birakilan', yol, yeniIz) : DOSYA_DEGIL; },
  videoAdresi: (video: string) => c('videoAdresi', video),
  tepeler: (belge: string, kanal: number, bas: number, son: number, sutun: number) => c('tepeler', belge, kanal, bas, son, sutun),
  sesDurumu: () => c('sesDurumu'),
  girisSec: (id: string | null, kip: SesKipi) => c('girisSec', id, kip),
  cikisSec: (id: string | null) => c('cikisSec', id),
  girisKanal: (kanallar: number[]) => c('girisKanal', kanallar),
  surucuPaneli: () => c('surucuPaneli'),
  girisDuzeyKoy: (db: number) => c('girisDuzeyKoy', db),
  aygitYenile: () => c('aygitYenile'),
  cal: (konum: number, dongu?: [number, number]) => c('cal', konum, dongu ?? null),
  alimDinle: (alim: string) => c('alimDinle', alim),
  dur: () => c('dur'),
  kayitBasla: (replik: string | null, konum: number, geriSayimSn: number, iz?: string | null, bip?: boolean) => c('kayitBasla', replik, konum, geriSayimSn, iz ?? null, bip ?? null),
  provaBasla: (replik: string | null, konum: number, geriSayimSn: number, iz: string | null, bip: boolean, dongu: boolean) => c('provaBasla', replik, konum, geriSayimSn, iz, bip, dongu),
  sar: (konum: number, hiz: number) => c('sar', konum, hiz),
  tara: (konum: number, once: number) => c('tara', konum, once),
  kayitDur: () => c('kayitDur'),
  wavAktar: (bit: 16 | 24 | 32, youtube = false) => c('wavAktar', bit, youtube),
  videoAktar: (youtube = false) => c('videoAktar', youtube),
  sesxAktar: () => c('sesxAktar'),
  izleriAyir: (ayar: AyirAyari) => c('izleriAyir', ayar),
  ayirYeri: (sec: boolean) => c('ayirYeri', sec),
  ayirAc: () => c('ayirAc'),
  gidisPaketi: (ayar: GidisAyari) => c('gidisPaketi', ayar),
  donusPaketi: (ayar: DonusAyari) => c('donusPaketi', ayar),
  paketAl: (kimlik: string) => c('paketAl', kimlik),
  paketBirak: (kimlik: string) => c('paketBirak', kimlik),
  odaKurulumu: () => c('odaKurulumu'),
  odaAc: (ayar: OdaAcAyari) => c('odaAc', ayar),
  odaDavetKopyala: () => c('odaDavetKopyala'),
  odaDavetOku: (metin: string | null) => c('odaDavetOku', metin),
  odaKatil: (davet: string, ad: string) => c('odaKatil', davet, ad),
  odaBasla: (karakterler: string[]) => c('odaBasla', karakterler),
  odaKarakterler: (karakterler: string[]) => c('odaKarakterler', karakterler),
  odaKendiliginden: (acik: boolean) => c('odaKendiliginden', acik),
  odaSimdi: () => c('odaSimdi'),
  odaVideoGonder: () => c('odaVideoGonder'),
  odaCikar: (uye: string) => c('odaCikar', uye),
  odaKapat: () => c('odaKapat'),
  odaAyril: () => c('odaAyril'),
  aktarVazgec: () => c('aktarVazgec'),
  efektler: () => c('efektler'),
  guzellestir: (klipler: string[], ayar: GuzelAyar) => c('guzellestir', klipler, ayar),
  guzelVazgec: (is: string) => c('guzelVazgec', is),
  sesimiDinle: (klipler: string[]) => c('sesimiDinle', klipler),
  karsilastir: (k: Karsilastirma | null) => c('karsilastir', k),
  dinle: (f: (o: KopruOlay) => void) => {
    const g = (_e: unknown, o: KopruOlay): void => f(o);
    ipcRenderer.on('resona:olay', g);
    return () => { ipcRenderer.removeListener('resona:olay', g); };
  },
};
contextBridge.exposeInMainWorld('resona', Object.freeze(api));
