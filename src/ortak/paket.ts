import type { Alim, Fade, Karakter, Kimlik, Ornek, Proje, Replik } from './proje.ts';

export const PAKET_UZANTISI = 'resonapaket';
export const PAKET_BICIMI = 'resona-paket';
export const PAKET_SURUMU: [number, number] = [1, 0];
export const PAKET_BAGI = 'resona.paket';
export const YENIDEN_ISTEGI = 'resona.yeniden';
export const BEKLER = 'resona.bekler';

export type PaketTuru = 'gidis' | 'donus';
export interface PaketDosyasi { yol: string; boy: number; sha256: string }
export type PaketKarakteri = Pick<Karakter, 'id' | 'ad' | 'renk'>;
export type PaketRepligi = Pick<Replik, 'id' | 'no' | 'karakter' | 'giris' | 'cikis' | 'surum' | 'metin' | 'ozgunMetin' | 'not' | 'tur' | 'gorunurluk'> & { yeniden: { istek: Kimlik; neden: string } | null; gerekmez: boolean };
export interface PaketKlibi { bas: Ornek; uzunluk: Ornek; icerikBas: Ornek; girisFade: Fade | null; cikisFade: Fade | null }
export type PaketAlimi = Pick<Alim, 'id' | 'dosyaBas' | 'dosyaBoy' | 'gecikme' | 'ankraj' | 'puan' | 'kisa' | 'kirpma' | 'tepe' | 'gurultu'> & { replik: Kimlik; metin: string; eskiMetin: boolean; kullanilan: boolean; zaman: string | null; dosya: PaketDosyasi; klipler: PaketKlibi[] };
interface PaketOrtagi { bicim: typeof PAKET_BICIMI; surum: [number, number]; id: Kimlik; yazildi: string; kisi: string; proje: Pick<Proje, 'id' | 'ad' | 'oran' | 'zamanCizgisi' | 'zamanKodu'>; karakterler: PaketKarakteri[]; replikler: PaketRepligi[] }
export interface GidisManifesti extends PaketOrtagi { tur: 'gidis'; secilen: Kimlik[]; video: (PaketDosyasi & { ad: string; bas: Ornek; ilkKare: number }) | null }
export interface DonusManifesti extends PaketOrtagi { tur: 'donus'; gonderen: Kimlik; alimlar: PaketAlimi[] }
export type Hamli<T> = T & { ham?: string };
export type PaketManifesti = Hamli<GidisManifesti | DonusManifesti>;

export interface GidisAyari { kisi: string; karakterler: Kimlik[]; video: boolean }
export interface DonusAyari { kisi: string; hepsi: boolean }
export interface PaketBagi { proje: Kimlik; ad: string; kisi: string; paket: Kimlik }

export interface PaketOnizleme {
  kimlik: Kimlik; tur: PaketTuru; dosyaAdi: string; projeAdi: string; kisi: string; boy: number;
  hedef: 'yeni' | 'acik' | 'baska' | 'yok'; hedefAdi: string | null; engel: string | null; kopya?: true;
  gidis?: { replik: number; onun: number; karakterler: string[]; video: boolean; yeni: number; degisen: number; yeniden: number; kalkan: number };
  donus?: { kayit: number; ayni: number; kullanilacak: number; tekrara: number; eskiMetin: number; sahipsiz: number; yeniReplik: number; yenidenKonacak?: number };
}
export interface PaketSonucu { ileti: string; notlar: string[]; bozuk?: number }
