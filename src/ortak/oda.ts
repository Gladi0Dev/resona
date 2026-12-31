import type { Kimlik, Ornek } from './proje.ts';

export const ODA_PROTOKOL = 1;
export const ODA_SINIR = {
  parcaDuz: 8_388_592, parca: 8_388_608, etiket: 16,
  uye: 16, baglanti: 24, acikDosya: 8, dosyaSatiri: 5000,
  odaBayt: 20 * 2 ** 30, gidisBayt: 64 * 2 ** 20, videoBayt: 6 * 2 ** 30, donusBayt: 2 ** 30,
  json: 16_384, kunye: 1024, ustveri: 4096, durum: 32_768, ws: 65_536,
  iletiSayisi: 30, iletiMs: 10_000,
  davetMs: 7 * 86_400_000, sessizMs: 30 * 86_400_000, omurMs: 90 * 86_400_000,
  ad: 40, davet: 4000, sunucuKodu: 1000, karakter: 200, yoldaki: 400,
} as const;
export const ODA_SURE = {
  tekrarDurulma: 30_000, degisiklikSessiz: 20_000, degisiklikEsigi: 10,
  yokla: 30_000, sessiz: 75_000, defter: 300_000, geriEnAz: 1000, geriEnCok: 60_000,
  durumArasi: 2000, yayArasi: 250, yolVer: 2000, kapanis: 120_000,
} as const;

export type OdaKimligi = string;
export type UyeKimligi = string;
export type DosyaKimligi = string;
export type Kutu = string;
export type OdaRolu = 'yonetmen' | 'oyuncu';
export type OdaDosyaTuru = 'gidis' | 'video' | 'donus';
export type OdaDosyaHali = 'duruyor' | 'alindi' | 'bozuk' | 'silindi';

export interface OdaKurIstegi { uye: UyeKimligi; anahtarOzeti: string; katilmaOzeti: string; kunye: Kutu }
export interface OdaKatilIstegi { uye: UyeKimligi; anahtarOzeti: string; katilma: string; kunye: Kutu }
export interface OdaDavetIstegi { katilmaOzeti: string }
export interface DosyaBaslatIstegi { tur: OdaDosyaTuru; boy: number; ustveri: Kutu }
export interface DosyaBaslatYaniti { bitti: boolean; sira: number | null; var: number[] }
export interface DosyaBitirYaniti { sira: number }
export interface DosyaAlindiIstegi { sonuc: 'tamam' | 'bozuk' }

export interface SunucuUyesi { uye: UyeKimligi; rol: OdaRolu; sira: number; kunye: Kutu; durum: Kutu | null; bagli: boolean; sonGorulme: number }
export interface SunucuDosyasi { dosya: DosyaKimligi; gonderen: UyeKimligi; tur: OdaDosyaTuru; boy: number; ustveri: Kutu; sira: number; degisim: number; hal: OdaDosyaHali }
export interface OdaGorunumu { saat: number; bitis: number; davetBitis: number | null; degisim: number; bayt: number; uyeler: SunucuUyesi[]; dosyalar: SunucuDosyasi[] }

export type SunucuIletisi =
  | { t: 'uye'; uye: SunucuUyesi }
  | { t: 'uyeGitti'; uye: UyeKimligi }
  | { t: 'dosya'; dosya: SunucuDosyasi };
export type IstemciIletisi = { t: 'durum'; durum: Kutu };
export const YOKLAMA = 'p';
export const YOKLAMA_YANITI = 'o';

export type OdaHataKodu = 'gecersiz' | 'yetki' | 'rol' | 'atildin' | 'yok' | 'farkli' | 'bastan' | 'katilimKapali' | 'dolu' | 'silindi' | 'buyuk' | 'surum' | 'yavas' | 'kota' | 'ic';
export interface OdaHatasi { kod: OdaHataKodu; tekrar: boolean; bekleSn?: number }
export const ODA_KAPANIS = { baskaYerde: 4000, atildin: 4001, silindi: 4002, surum: 4003, kural: 4004 } as const;

export interface UyeKunyesi { ad: string }
export interface UyeDurumu { karakterler: Kimlik[]; kayitta: boolean; tamam: number; toplam: number; yolda: number; yoldakiler: Kimlik[] }
interface UstveriOrtagi { sha256: string }
export type DosyaUstverisi =
  | (UstveriOrtagi & { tur: 'gidis' })
  | (UstveriOrtagi & { tur: 'donus'; replik: Kimlik })
  | (UstveriOrtagi & { tur: 'video'; ad: string; uzanti: 'mp4' | 'mov'; bas: Ornek; ilkKare: number });

export type OdaBaglantisi = 'baglaniyor' | 'bagli' | 'koptu' | 'bitti';
export type OdaNedeni = 'kapandi' | 'atildin' | 'eskiSurum' | 'anahtarYok' | 'baskaYerde';
export type OdaSorunu = 'kota' | 'yer' | 'gonderilemedi';
export type OdaReplikHali = 'bekliyor' | 'gitti' | 'yonetmende' | 'yolda';
export interface OdaKisisi {
  uye: UyeKimligi; ad: string; ben: boolean; yonetmen: boolean; bagli: boolean; sonGorulme: string | null;
  kayitta: boolean; karakterler: Kimlik[]; tamam: number; toplam: number; yolda: number;
}
export interface OdaDurumu {
  proje: Kimlik; yonetmen: boolean; sunucu: string;
  baglanti: OdaBaglantisi; neden: OdaNedeni | null; sorun: OdaSorunu | null;
  kisiler: OdaKisisi[];
  giden: { sayi: number; oran: number | null };
  gelen: { sayi: number; oran: number | null; bekler: boolean };
  video: { yon: 'giden' | 'gelen'; oran: number } | null;
  videoDegisti: boolean;
  degisiklik: number;
  kendiliginden: boolean;
  replikler: Record<Kimlik, OdaReplikHali>;
}
export interface OdaKurulumu { sunucu: string | null; ad: string; video: boolean; videoUyarisi: boolean }
export interface OdaAcAyari { ad: string; video: boolean; sunucuKodu: string | null }
export interface DavetBilgisi { davet: Kimlik; sunucu: string }
export interface OdaKatilimi { proje: string; karakterler: { id: Kimlik; ad: string; replik: number }[]; secili: Kimlik[] }
