export type Kimlik = string;
export type Ornek = number;
export type KOrnek = number;
export type Db = number | '-inf';
export const TAVAN_USTU = 1.0001;
export type Renk = string;
export interface Kesir { pay: number; payda: number }
export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export interface Varlik { id: Kimlik; ekler?: Record<string, Json> }

export interface ResonaDosyasi {
  bicim: 'resona-proje'; surum: [ana: number, ara: number]; gerekenler: string[];
  nesil: number; oncekiOzet: string | null; yazan: string; yazildi: string;
  proje: Proje }
export interface Proje extends Varlik {
  ad: string; oran: 44100 | 48000 | 88200 | 96000 | 176400 | 192000; panYasasi: 0 | -3 | -4.5 | -6;
  zamanCizgisi: { id: Kimlik; surum: number };
  zamanKodu: { hiz: Kesir; dusurmeli: boolean; baslangicKare: number };
  medya: Medya[]; belgeler: SesBelgesi[]; karakterler: Karakter[]; replikler: Replik[]; alimlar: Alim[];
  izler: Iz[]; buslar: Bus[]; master: Master; klipler: Klip[]; otomasyon: Otomasyon[];
  isaretler: Isaret[]; videolar: Video[]; altyazilar: Altyazi[] }

export type Konum = { tur: 'proje'; yol: string } | { tur: 'dis'; ad: string; ipucu?: string };
export interface Medya extends Varlik { ad: string; konum: Konum; boy: number; sha256: string | null;
  tur: 'kayit' | 'iceAlinan' | 'acilmis' | 'islenmis' | 'donmus' | 'video' | 'vekil' | 'altyazi';
  ses?: { oran: number; kanal: number; ornekSayisi: KOrnek; depo: 's16' | 's24' | 's32' | 'f32' | 'f64' };
  video?: { en: number; boy: number; hiz: Kesir | null; kareSayisi: number | null };
  kayit?: { zaman: string; olculenOran: number | null; bosluklar: { bas: KOrnek; boy: KOrnek }[]; yarim: boolean };
  uretim?: { islem: string; kaynaklar: Kimlik[]; param: Record<string, Json> } }
export interface Parca { medya: Kimlik | null; kaynakKanal: number; bas: KOrnek; boy: KOrnek }
export interface SesBelgesi extends Varlik { onceki: Kimlik | null; oran: number; kanallar: Parca[][]; isaretler: Isaret[] }

export interface Nokta { t: Ornek; d: Db; ara: 'dogrusal' | 'basamak' | 'yumusak' }
export interface Fade { uzunluk: Ornek; egri: 'us' | 'kosinus' | 'esitGuc'; bukum: number; capraz: boolean }
export interface Klip extends Varlik { iz: Kimlik; ad: string; renk: Renk | null; grup: Kimlik | null; kat: number;
  kaynak: { tur: 'belge'; belge: Kimlik } | { tur: 'comp'; replik: Kimlik };
  bas: Ornek; uzunluk: Ornek; icerikBas: Ornek;
  kazanc: Db; pan: number; sustur: boolean; fazTers: boolean; kilit: 'yok' | 'zaman' | 'tam';
  girisFade: Fade | null; cikisFade: Fade | null; hamKenar: boolean;
  zarflar: { hedef: 'kazanc' | 'pan'; acik: boolean; noktalar: Nokta[] }[];
  isaretler: Isaret[]; efektler: Efekt[] }
export interface Isaret extends Varlik { konum: Ornek; uzunluk: Ornek; ad: string; not: string; renk: Renk;
  tur: 'isaret' | 'altKlip' | 'sahne' | 'duzeltme' | 'not' | 'bosluk'; karakter?: Kimlik; bitti?: boolean }

export interface Efekt extends Varlik { tur: string; surum: number; acik: boolean; karisim: number;
  konum: 'faderOnce' | 'faderSonra'; param: Record<string, number | string | boolean> }
export interface Gonderim extends Varlik { hedef: Kimlik; kazanc: Db; pan: number; konum: 'faderOnce' | 'faderSonra'; acik: boolean }
export interface Serit extends Varlik { ad: string; renk: Renk; kanal: 1 | 2 | 6 | 8; kazanc: Db; pan: number;
  sustur: boolean; solo: boolean; soloKoru: boolean; fazTers: boolean; efektler: Efekt[]; gonderimler: Gonderim[];
  otomasyonKipi: 'kapali' | 'oku' | 'yaz' | 'dokun' | 'tut' }
export interface Iz extends Serit { rol: 'diyalog' | 'me' | 'muzik' | 'efekt' | 'kilavuz' | 'diger'; cikis: Kimlik;
  karakter: Kimlik | null; girisKanallari: number[]; dondurma?: { medya: Kimlik; durumOzeti: string } }
export interface Bus extends Serit { cikis: Kimlik }
export interface Master extends Serit { hedefler: { ad: string; lufs: number; payLu: number; tepeDbtp: number; diyalogKapili: boolean }[]; etkinHedef: number }
export interface Otomasyon extends Varlik { hedef: { varlik: Kimlik; alan: string }; acik: boolean; korumali: boolean; noktalar: Nokta[] }

export interface Karakter extends Varlik { ad: string; renk: Renk; tarif: string; oyuncu: { id: Kimlik; takmaAd: string } | null }
export interface Replik extends Varlik { no: number; karakter: Kimlik; giris: Ornek; cikis: Ornek; surum: number;
  metin: string; ozgunMetin: string; not: string; kilitli: boolean; yenidenNedeni?: string;
  tur: 'normal' | 'tepki' | 'nefes' | 'kalabalik' | 'sarki'; gorunurluk: 'ekranda' | 'disinda' | 'yari';
  durum: 'bos' | 'kaydedildi' | 'secildi' | 'onaylandi' | 'mikste' | 'bitti' | 'yeniden' | 'gereksiz';
  comp: { alim: Kimlik; bas: Ornek; son: Ornek; kayma: Ornek; kazanc: Db; gecis: Ornek }[];
  dudak: { t: Ornek; tip: string }[]; altyazi?: { belge: Kimlik; satir: string; basMs: number; sonMs: number } }
export interface Alim extends Varlik { replik: Kimlik | null; replikSurum: number; belge: Kimlik; hamMedya: Kimlik;
  dosyaBas: KOrnek; dosyaBoy: KOrnek; gecikme: KOrnek; ankraj: Ornek;
  puan: 0 | 1 | 2 | 3 | 4 | 5; etiket: string; kisa: boolean; kirpma: boolean; tepe: Db; gurultu: Db;
  oyuncu: Kimlik | null; paket: Kimlik | null; copte: boolean;
  sonKlipler?: Klip[] }
export interface Video extends Varlik { medya: Kimlik; vekil: Kimlik | null; bas: Ornek; uzunluk: Ornek; ilkKare: number; goster: boolean }
export interface Altyazi extends Varlik { medya: Kimlik; tur: 'srt' | 'ass' | 'vtt'; dil: string }
