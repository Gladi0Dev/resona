import type { DavetBilgisi, OdaAcAyari, OdaDurumu, OdaKatilimi, OdaKurulumu } from './oda.ts';
import type { DonusAyari, GidisAyari, PaketOnizleme, PaketSonucu } from './paket.ts';
import type { Kesir, Kimlik, KOrnek, Medya, Ornek, Proje } from './proje.ts';

export const URUN_ADI = 'Resona';
export const UYGULAMA_KIMLIGI = 'io.github.gladi0dev.resona';
export const KAYNAK_ADRESI = 'https://github.com/Gladi0Dev/resona';
export const UCRETSIZ_METNI = 'Bu program ücretsizdir. Para ödediyseniz dolandırıldınız.';

export type SesKipi = 'paylasimli' | 'ozel' | 'asio' | 'sahte';
export interface AygitBilgisi { id: string; ad: string; yon: 'giris' | 'cikis'; varsayilan: boolean; kip: SesKipi; oran: number; kanal: number; bluetooth: boolean }
export interface AsioBilgisi { aygitOrani: number; arabellek: number; oneri: number; gecikmeKare: number; bicim: string; kanalSayisi: number; kanalAdlari: string[] }

export interface GirisDuzeyi { db: number; enAz: number; enCok: number; adim: number }

export type AygitKomut = { no: number } & (
  | { k: 'listele' }
  | { k: 'cikisAc'; id: string | null; kip: 'paylasimli' | 'sahte'; oran: number; boru: string; sir: string }
  | { k: 'cikisKapat' }
  | { k: 'girisAc'; id: string | null; kip: SesKipi; oran: number; kanallar: number[]; arabellek?: number; oneri?: number }
  | { k: 'panel' }
  | { k: 'duzey'; id: string | null; db?: number }
  | { k: 'girisKapat' }
  | { k: 'kayitHazirla' }
  | { k: 'kayitBasla'; kayit: Kimlik; yol: string; gunlukYol: string; kopyaYol: string | null; yedekKlasor: string | null }
  | { k: 'kayitDur'; kayit: Kimlik }
  | { k: 'cal'; nesil: number; konum: Ornek }
  | { k: 'dur' }
  | { k: 'kazanc'; eslik: number }
  | { k: 'kapat' });

export type AygitOlay =
  | { t: 'yanit'; no: number; tamam: boolean; kod?: string; ileti?: string;
      aygitlar?: AygitBilgisi[]; listeHatasi?: string | null; izleniyor?: boolean;
      oran?: number; aygitOrani?: number; kanal?: number; arabellek?: number; gecikmeKare?: number; asio?: AsioBilgisi | null; duzey?: GirisDuzeyi | null }
  | { t: 'girisBilgi'; asio: AsioBilgisi }
  | { t: 'olcer'; tepe: number[]; rms: number[]; kirpma: boolean }
  | { t: 'saat'; nesil: number; duyulan: Ornek; qpc: number; aclik: number }
  | { t: 'basladi'; nesil: number }
  | { t: 'kayitBasladi'; kayit: Kimlik; duyulanKonum: Ornek | null; oran: number; kanal: number }
  | { t: 'kayitIlerledi'; kayit: Kimlik; kare: number; diskte: number; tepeler: number[] }
  | { t: 'kayitBitti'; kayit: Kimlik; yol: string; kopyaYol: string | null; kare: number; oran: number; kanal: number;
      sha256: string; kopyaSha256: string | null; bosluklar: { bas: number; boy: number }[]; yedegeGecti: boolean; neden: 'istek' | 'koptu' | 'disk' | 'anaOldu';
      basKare?: number; ekParcalar?: { yol: string; basKare: number; kare: number; sha256: string; bosluklar: { bas: number; boy: number }[] }[] }
  | { t: 'koptu'; yon: 'giris' | 'cikis'; kod: string; ileti: string }
  | { t: 'aygitDegisti'; varsayilanGiris: boolean; varsayilanCikis: boolean }
  | { t: 'uyari'; kod: 'diskYavas' | 'diskHatasi' | 'yaziciYeniden' | 'bosluk' | 'cikisKesildi' | 'panelYok'; ileti: string };

export const BORU_SIHIR = 0x31424b44;
export const BORU_BASLIK = 32;

export type EfektGecisi = 'canli' | 'parca' | 'ogrenir' | 'cozumler' | 'boyDegistirir' | 'denetimKanali';
export interface EfektParametresi { kimlik: string; ad: string; birim: string; enaz: number; encok: number; varsayilan: number; tur: 'sayi' | 'tam' | 'acKapa' | 'secim'; duzeltme: boolean; secenekler: string[] }
export interface EfektBilgisi { kimlik: string; ad: string; grup: string; yetenek: EfektGecisi[]; parametreler: EfektParametresi[] }
export interface EfektListesi { liste: EfektBilgisi[]; hata: string | null }
export type ZincirKismasi = Record<Kimlik, (number | null)[]>;
export interface ZincirDugumu { kimlik: string; etkin: boolean; karisim: number; ayar: Record<string, number> }

export interface MiksKaynagi { id: Kimlik; yol: string; oran: number; kanal: number; kare: number }
export interface MiksKlibi { kaynak: Kimlik; iz: number; bas: Ornek; uzunluk: Ornek; kaynakBas: number; kazanc: number; girisFade: Ornek; cikisFade: Ornek; girisCapraz?: boolean; cikisCapraz?: boolean; kat: number }
export interface MiksIzi { id: Kimlik; kazanc: number; pan: number; mono: number; sustur: boolean; solo: boolean; zincir: ZincirDugumu[]; anaDisi?: boolean }
export interface MiksGoruntusu { surum: number; oran: number; kaynaklar: MiksKaynagi[]; izler: MiksIzi[]; klipler: MiksKlibi[]; anaZincir: ZincirDugumu[]; anaKazanc: number; uzunluk: Ornek }
export type MotorKomut =
  | { t: 'baglan'; boru: string; sir: string }
  | { t: 'goruntu'; goruntu: MiksGoruntusu }
  | { t: 'cal'; nesil: number; konum: Ornek; ufukMs: number; dongu: [Ornek, Ornek] | null }
  | { t: 'dur' }
  | { t: 'aktar'; is: Kimlik; goruntu: MiksGoruntusu; yol: string; bit: 16 | 24 | 32; bas: Ornek; son: Ornek; kuyruk?: 'uzat' | 'sondur'; youtube?: number }
  | { t: 'ayir'; is: Kimlik; goruntu: MiksGoruntusu; klasor: string; dosyalar: AyirDosyasi[]; bit: 24 | 32; islenmis: boolean; son: Ornek }
  | { t: 'aktarVazgec'; is: Kimlik }
  | { t: 'sarma'; nesil: number; konum: Ornek; hiz: number }
  | { t: 'tara'; nesil: number; konum: Ornek; once: Ornek };
export interface AyirDosyasi { iz: number; ad: string; kanal: number }
export interface IzOlcumu { iz: number; tepe: number; lufs: number | null }
export interface AyirAyari { islenmis: boolean; bit: 24 | 32; izler: Kimlik[] }
export type MotorOlay =
  | { t: 'hazir'; efektler: EfektListesi } | { t: 'baglandi' }
  | { t: 'eksik'; konum: Ornek; kare: number; neden: 'disk' | 'islemci' }
  | { t: 'olcer'; izler: number[]; ana: [number, number]; kisma?: ZincirKismasi }
  | { t: 'aktarIlerleme'; is: Kimlik; oran: number }
  | { t: 'aktarBitti'; is: Kimlik; tamam: boolean; kod?: string; ileti?: string; kare?: number; tepe?: number; kirpilan?: number; kirpilanlar?: number[]; lufs?: number | null; olcumler?: IzOlcumu[]; uyarilar?: string[]; kuyruk?: number; youtube?: YoutubeSonucu }
  | { t: 'hata'; kod: string; ileti: string };

export const DERTLER = [
  { kimlik: 'teneke', ad: 'Teneke Mikrofon', mikrofon: true },
  { kimlik: 'idare', ad: 'İdare Eder', mikrofon: true },
  { kimlik: 'iyi', ad: 'Mikrofon İyi, Elleme', mikrofon: true },
  { kimlik: 'banyo', ad: 'Banyoda mı Kaydettin?', mikrofon: false },
  { kimlik: 'ufleme', ad: 'Mikrofona Üfleme', mikrofon: false },
  { kimlik: 'roket', ad: 'Roket Kalkıyor', mikrofon: false },
  { kimlik: 'vizilti', ad: 'Vızıltı', mikrofon: false },
  { kimlik: 'yilan', ad: 'Yılan Dili', mikrofon: false },
  { kimlik: 'fisilti', ad: 'Bir Fısıltı Bir Çığlık', mikrofon: false },
  { kimlik: 'kirmizi', ad: 'Kırmızıya Vurmuş', mikrofon: false },
] as const;
export type Dert = (typeof DERTLER)[number]['kimlik'];
export interface GuzelAyar { dertler: string[]; guc: number; duzey: boolean }
export interface KlipGuzeli extends GuzelAyar { belge: Kimlik | null }
export interface SesOlcumu { konusmaDb: number; farkDb: number | null; tepeDb: number; kirpik: number; patlama: number }
export interface SesOnerisi { dertler: string[]; emin: boolean; ileti: string; olcum?: SesOlcumu }
export interface Karsilastirma { klipler: Kimlik[]; taraf: 'once' | 'sonra' }

export interface Tini { hz: number; cikinti: number; duzeyDb: number }
export interface IslemAdimi { efekt: string; ayar: Record<string, number>; karisim: number; ogren?: { bas: KOrnek; son: KOrnek }[]; tinilar?: Tini[] }
export interface SesCozumu { oran: number; kanal: number; kare: KOrnek; lufs: number | null; tepeDb: number | null; gurultuDb: number | null; farkDb: number | null; sessizlikler: { bas: KOrnek; son: KOrnek }[];
  konusmaDb: number | null; konusmaSn: number; temelHz: number | null; sesli: number; patlama: number; patlamaDb: number | null; kirpik: number; kirpikUzun: number; kirpikAsan: number; dagilim: [number, number][];
  tinilar: Tini[]; tiniPencere: number; tinisizPay: number; sonum: number[]; sonumKisa: number[]; renk: number[]; renkFark: number[]; bantHz: number; sTepeDb: number | null; sBaskin: number }
export interface IslenmisDosya { boy: number; sha256: string; oran: number; kanal: number; kare: KOrnek; lufs: number | null; tepeDb: number | null; tizDb: number | null; kismaDb: number }
export interface UretimParam { dertler: string[]; guc: number; duzey: boolean; duzeyDb: number; lufsHam: number | null; lufs: number | null; adimlar: IslemAdimi[]; surum: number; ornek: Kimlik | null; tizDb?: number | null; kismaDb?: number }
export interface BasvuruVerisi { kokler: Set<string>; baglar: Map<string, Set<string>>; medya: Map<Kimlik, Medya> }
export type IsciKomut =
  | { t: 'cozumle'; is: Kimlik; kaynak: string }
  | { t: 'isle'; is: Kimlik; kaynak: string; hedef: string; adimlar: IslemAdimi[]; ornek: string | null }
  | { t: 'olc'; is: Kimlik; kaynak: string; bas: KOrnek; son: KOrnek }
  | { t: 'tara'; is: Kimlik; proje: string }
  | { t: 'iptal'; is: Kimlik };
export type IsciOlay =
  | { t: 'hazir'; efektler: EfektListesi }
  | { t: 'ilerleme'; is: Kimlik; oran: number }
  | { t: 'cozumlendi'; is: Kimlik; cozum: SesCozumu }
  | { t: 'islendi'; is: Kimlik; dosya: IslenmisDosya }
  | { t: 'olculdu'; is: Kimlik; lufs: number | null }
  | { t: 'tarandi'; is: Kimlik; veri: BasvuruVerisi | null }
  | { t: 'hata'; is: Kimlik; kod: string; ileti: string };

export interface ProjeOzeti { kimlik: string; ad: string; yol: string; degisti: string; replik: number; tamam: number; kurtarilan: number; gitmeyen?: number }
export interface Durum {
  proje: Proje | null; surum: number; geriAd: string | null; yineleAd: string | null; diskte: boolean;
  kurtarilan: number; salt: boolean; saltNedeni?: string; kayipSes?: Kimlik[];
}
export interface Degisiklik { tablo: 'proje' | 'medya' | 'belgeler' | 'karakterler' | 'replikler' | 'alimlar' | 'izler' | 'klipler' | 'isaretler' | 'videolar' | 'altyazilar' | 'master'; id: Kimlik; alan?: string; deger: unknown; sira?: number }
export interface Islem { ad: string; geri: Degisiklik[]; ileri: Degisiklik[]; kalici?: Degisiklik[] }

export interface SesDurumu {
  hazir: boolean; hata: string | null; girisler: AygitBilgisi[]; cikislar: AygitBilgisi[];
  giris: string | null; cikis: string | null; girisKip: SesKipi; girisOran: number | null; aygitOrani: number | null; projeOrani: number;
  girisAciliyor: boolean; cikisAciliyor: boolean; girisKoptu: boolean; cikisKoptu: boolean;
  girisKanallar: number[]; girisKanalSayisi: number | null; asio: AsioBilgisi | null; windowsOner: boolean; girisDuzeyi: GirisDuzeyi | null;
}
export interface YoutubeSonucu { onceki: number | null; gercekTepeDb: number | null; kisilanDb: number; durum: 'oldu' | 'ezilirdi' | 'kisildi' | 'cokKisik' | 'sessiz' }
export interface AktarSonu { lufs?: number | null; tepeDb?: number | null; dosyaAdi?: string; klasorAdi?: string; klasorVar?: true; toplam?: number; vazgecildi?: true; ileti?: string; notlar?: string[] }
export type KopruOlay =
  | { t: 'durum'; durum: Durum }
  | { t: 'ses'; ses: SesDurumu }
  | { t: 'olcer'; tepe: number[]; rms: number[]; kirpma: boolean }
  | { t: 'miksOlcer'; izler: number[]; ana: [number, number]; kisma?: ZincirKismasi }
  | { t: 'saat'; caliyor: boolean; konum: Ornek; anMs: number; hiz?: number }
  | { t: 'kayit'; durum: 'geriSayim' | 'kayitta' | 'bitti' | 'hata'; replik: Kimlik | null; kare: number; kalanSn?: number; tepeler?: number[]; ileti?: string;
      iz?: Kimlik | null; bas?: Ornek; prova?: boolean }
  | ({ t: 'aktar'; oran: number; bitti: boolean; dosya?: number } & AktarSonu)
  | ({ t: 'efektler' } & EfektListesi)
  | { t: 'guzel'; is: Kimlik; klipler: Kimlik[]; oran: number; bitti: boolean; vazgecildi?: true; ileti?: string; notlar?: string[] }
  | { t: 'paket'; onizleme: PaketOnizleme }
  | { t: 'oda'; oda: OdaDurumu | null }
  | { t: 'projeIstendi' } | { t: 'kapaniyor' }
  | { t: 'uyari'; duzey: 'bilgi' | 'uyari' | 'hata'; ileti: string; konu?: 'giris' | 'cikis' | 'aygit' | 'kayit' | 'altyazi'; oneri?: 'kayitlariTasi' };

export type Sonuc<T = null> = { tamam: true; deger: T } | { tamam: false; kod: string; ileti: string };
export interface DonusNoktasi { ad: string; zaman: string; kimlik: string; oto: boolean }
export interface VideoBilgisi { adres: string; en: number; boy: number; hiz: Kesir | null; sureSn: number; basSn: number; durgunSn: number | null }

export interface KopruApi {
  sonProjeler(): Promise<ProjeOzeti[]>;
  yeniProje(ad: string, video?: File | 'sec' | null): Promise<Sonuc>;
  projeAc(kimlik: string | null): Promise<Sonuc>;
  istenenProje(): Promise<Sonuc>; birakilanProje(dosya: File): Promise<Sonuc>;
  projeKapat(): Promise<Sonuc>; kapanisHazir(): Promise<Sonuc>;
  surum(): Promise<string>;
  kaynakAc(ne: 'kod' | 'lisans'): Promise<Sonuc>;
  uygula(islem: Islem): Promise<Sonuc>; geriAl(): Promise<Sonuc>; yinele(): Promise<Sonuc>;
  noktaKoy(ad: string): Promise<Sonuc<boolean>>;
  noktalar(): Promise<DonusNoktasi[]>;
  noktayaDon(kimlik: string): Promise<Sonuc<null>>;
  dosyaEkle(tur: 'video' | 'ses' | 'srt'): Promise<Sonuc>; birakilan(dosya: File, yeniIz?: boolean): Promise<Sonuc>;
  videoAdresi(video: Kimlik): Promise<Sonuc<VideoBilgisi>>;
  tepeler(belge: Kimlik, kanal: number, bas: number, son: number, sutun: number): Promise<Sonuc<Float32Array>>;
  sesDurumu(): Promise<SesDurumu>; girisSec(id: string | null, kip: SesKipi): Promise<Sonuc>; cikisSec(id: string | null): Promise<Sonuc>;
  girisKanal(kanallar: number[]): Promise<Sonuc>; surucuPaneli(): Promise<Sonuc>; girisDuzeyKoy(db: number): Promise<Sonuc>;
  cal(konum: Ornek, dongu?: [Ornek, Ornek]): Promise<Sonuc>; dur(): Promise<Sonuc>;
  aygitYenile(): Promise<Sonuc<null>>;
  alimDinle(alim: Kimlik): Promise<Sonuc<{ bas: Ornek; son: Ornek }>>;
  kayitBasla(replik: Kimlik | null, konum: Ornek, geriSayimSn: number, iz?: Kimlik | null, bip?: boolean): Promise<Sonuc>; kayitDur(): Promise<Sonuc>;
  provaBasla(replik: Kimlik | null, konum: Ornek, geriSayimSn: number, iz: Kimlik | null, bip: boolean, dongu: boolean): Promise<Sonuc>;
  sar(konum: Ornek, hiz: number): Promise<Sonuc>;
  tara(konum: Ornek, once: Ornek): Promise<Sonuc>;
  wavAktar(bit: 16 | 24 | 32, youtube?: boolean): Promise<Sonuc>;
  videoAktar(youtube?: boolean): Promise<Sonuc>;
  sesxAktar(): Promise<Sonuc>;
  izleriAyir(ayar: AyirAyari): Promise<Sonuc>; ayirYeri(sec: boolean): Promise<Sonuc<string>>; ayirAc(): Promise<Sonuc>;
  gidisPaketi(ayar: GidisAyari): Promise<Sonuc>; donusPaketi(ayar: DonusAyari): Promise<Sonuc>;
  paketAl(kimlik: Kimlik): Promise<Sonuc<PaketSonucu>>; paketBirak(kimlik: Kimlik): Promise<Sonuc>;
  odaKurulumu(): Promise<Sonuc<OdaKurulumu>>;
  odaAc(ayar: OdaAcAyari): Promise<Sonuc>;
  odaDavetKopyala(): Promise<Sonuc>;
  odaDavetOku(metin: string | null): Promise<Sonuc<DavetBilgisi>>;
  odaKatil(davet: Kimlik, ad: string): Promise<Sonuc<OdaKatilimi>>;
  odaBasla(karakterler: Kimlik[]): Promise<Sonuc>;
  odaKarakterler(karakterler: Kimlik[]): Promise<Sonuc>;
  odaKendiliginden(acik: boolean): Promise<Sonuc>;
  odaSimdi(): Promise<Sonuc>;
  odaVideoGonder(): Promise<Sonuc>;
  odaCikar(uye: string): Promise<Sonuc>;
  odaKapat(): Promise<Sonuc>;
  odaAyril(): Promise<Sonuc>;
  aktarVazgec(): Promise<Sonuc>;
  efektler(): Promise<EfektListesi>;
  guzellestir(klipler: Kimlik[], ayar: GuzelAyar): Promise<Sonuc<Kimlik>>; guzelVazgec(is: Kimlik): Promise<Sonuc>;
  karsilastir(k: Karsilastirma | null): Promise<Sonuc>;
  sesimiDinle?(klipler: Kimlik[]): Promise<Sonuc<SesOnerisi>>;
  dinle(f: (o: KopruOlay) => void): () => void;
}
