import type { PaketOnizleme } from '../../ortak/paket.ts';
import type { Alim, Karakter, Kimlik, Proje, Replik } from '../../ortak/proje.ts';
import { metinsizMi } from '../../cekirdek/islemler.ts';
import { paketBagi } from '../../cekirdek/paket.ts';
import { alimlari, etkinVideo, sayilir, tamamMi } from './replik.ts';
import { sayiYaz } from './yazim.ts';

export const paketMi = (ad: string): boolean => /\.(resonapaket|zip)$/i.test(ad);
export const kesinPaketMi = (ad: string): boolean => /\.resonapaket(\.zip)?$/i.test(ad);

const BIRLER = ['', 'i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u'], ONLAR = ['', 'u', 'si', 'u', 'ı', 'si', 'ı', 'i', 'i', 'ı'];
export const sayiEkli = (n: number): string => `${n}’${n === 0 ? 'ı' : n % 10 ? BIRLER[n % 10] : n % 100 ? ONLAR[n % 100 / 10] : n % 1000 ? 'ü' : n % 1e6 ? 'i' : 'u'}`;
export const boyYaz = (bayt: number): string => bayt >= 1e9 ? `${sayiYaz(bayt / 1e9)} GB` : bayt >= 1e6 ? `${Math.round(bayt / 1e6)} MB` : `${Math.max(1, Math.round(bayt / 1e3))} KB`;
const EN_COK_AD = 4;
export const adlariYaz = (l: readonly string[]): string => l.length > EN_COK_AD + 1 ? `${l.slice(0, EN_COK_AD).join(', ')} ve ${l.length - EN_COK_AD} karakter daha` : l.join(', ');

const metinliler = (p: Proje): Replik[] => p.replikler.filter(r => !metinsizMi(r));
export function okunacaklar(p: Proje): { karakter: Karakter; replik: number }[] {
  const n = new Map<Kimlik, number>();
  for (const r of metinliler(p)) n.set(r.karakter, (n.get(r.karakter) ?? 0) + 1);
  return p.karakterler.flatMap(karakter => { const replik = n.get(karakter.id); return replik ? [{ karakter, replik }] : []; });
}
export function gidisOzeti(p: Proje, secili: ReadonlySet<Kimlik>): { replik: number; onun: number; yeniden: number } {
  const l = metinliler(p), onun = l.filter(r => secili.has(r.karakter));
  return { replik: l.length, onun: onun.length, yeniden: onun.filter(r => r.durum === 'yeniden').length };
}
export const videoBoyu = (p: Proje): number => p.medya.find(m => m.id === etkinVideo(p)?.medya)?.boy ?? 0;
export function donusOzeti(p: Proje, hepsi: boolean): { kayit: number; boy: number; eksik: number; yeniden: number } {
  const calan = new Set(p.klipler.map(k => k.kaynak.tur === 'belge' ? k.kaynak.belge : null)), replikler = new Set(p.replikler.map(r => r.id)), boylar = new Map(p.medya.map(m => [m.id, m.boy]));
  const l = p.alimlar.filter((a: Alim) => !a.copte && a.replik !== null && replikler.has(a.replik) && (hepsi || calan.has(a.belge))), kalan = metinliler(p).filter(r => sayilir(r) && !tamamMi(r)), yeniden = kalan.filter(r => r.durum === 'yeniden').length;
  return { kayit: l.length, boy: l.reduce((t, a) => t + (boylar.get(a.hamMedya) ?? 0), 0), eksik: kalan.length - yeniden, yeniden };
}
export function oyuncuSuzgeci(p: Proje): Kimlik | null {
  if (!paketBagi(p)) return null;
  const l = new Set(metinliler(p).filter(sayilir).map(r => r.karakter));
  return l.size === 1 ? [...l][0]! : null;
}
export const yenidenIstenir = (p: Proje, r: Replik): boolean => !metinsizMi(r) && !paketBagi(p) && (r.durum === 'yeniden' || tamamMi(r) || alimlari(p, r).length > 0);

export interface PaketSatiri { simge: string; yazi: string; uyari?: true }
export interface PaketMetni { baslik: string; proje: string | null; satirlar: PaketSatiri[]; not: string | null; dugme: string | null; suruyor: string; odakVazgecte?: true }
const satir = (simge: string, yazi: string | false, uyari = false): PaketSatiri[] => yazi === false ? [] : [{ simge, yazi, ...(uyari ? { uyari: true as const } : {}) }];
const pay = (n: number, toplam: number): string => n === toplam ? (n === 1 ? '' : 'hepsi ') : `${sayiEkli(n)} `;

function gidisMetni(o: PaketOnizleme, acik: string | null): PaketMetni {
  const g = o.gidis ?? { replik: 0, onun: 0, karakterler: [], video: false, yeni: 0, degisen: 0, yeniden: 0, kalkan: 0 }, adlar = g.karakterler.length ? ` (${adlariYaz(g.karakterler)})` : '', yeni = o.hedef === 'yeni';
  const degisen = g.yeni + g.degisen + g.yeniden + g.kalkan, kapanir = acik !== null && o.hedef !== 'acik' ? `Açık projen “${acik}” kapanır, yaptıkların kayıtlı.` : null, baslik = o.kisi ? `${o.kisi} için paket` : 'Ekip paketi';
  const istek = satir('yeniden', g.yeniden > 0 && `${g.yeniden} replik yeniden isteniyor.`, true), video = satir('video', g.video && 'Video içinde.');
  if (o.kopya) return { baslik, proje: o.projeAdi, odakVazgecte: true, dugme: 'Ayrı proje kur', suruyor: 'Proje kuruluyor', not: kapanir, satirlar: [
    ...satir('uyar', 'Bu paketi hazırlayan proje bu bilgisayarda da duruyor.', true), ...satir('disa', 'Yönetmensen açmana gerek yok, paketi oyuncuna gönder.'), ...satir('replikler', 'Oyuncuysan sana ayrı bir proje kurulur. Buradaki projeye dokunulmaz.')] };
  if (yeni) return { baslik, proje: o.projeAdi, satirlar: [...satir('replikler', g.replik > 0 && `${g.replik} replik${g.onun ? `, ${g.replik === 1 ? '' : pay(g.onun, g.replik)}senin${adlar}` : ''}.`), ...istek, ...video], not: kapanir, dugme: 'Projeyi kur', suruyor: 'Proje kuruluyor' };
  return {
    baslik, proje: o.hedefAdi ?? o.projeAdi, suruyor: 'Proje güncelleniyor', dugme: degisen || g.video ? 'Projemi güncelle' : null, not: degisen || g.video ? ['Kayıtlarına dokunulmaz.', kapanir].filter(Boolean).join(' ') : null,
    satirlar: [...satir('tik', !degisen && 'Repliklerin zaten güncel.'), ...satir('arti', g.yeni > 0 && `${g.yeni} yeni replik var.`), ...satir('kalem', g.degisen > 0 && `${g.degisen} replik değişti.`), ...istek, ...satir('cop', g.kalkan > 0 && `${g.kalkan} replik kaldırılacak.`), ...video],
  };
}
function donusMetni(o: PaketOnizleme, acik: string | null): PaketMetni {
  const d = o.donus ?? { kayit: 0, ayni: 0, kullanilacak: 0, tekrara: 0, eskiMetin: 0, sahipsiz: 0, yeniReplik: 0 }, kisi = o.kisi || 'Oyuncu', n = d.kayit, donecek = d.yenidenKonacak ?? 0, yalnizEski = n > 0 && (d.ayni === n || donecek === n), bos = n === 0 || (yalnizEski && !donecek), kopya = o.kopya === true && !bos;
  const parcalar = ([[d.kullanilacak, 'yerine konacak'], [d.tekrara, 'tekrarlara eklenecek'], [d.ayni, 'sende zaten var']] as const).filter(([x]) => x > 0).map(([x, ne]) => `${pay(x, n)}${ne}`);
  const ozet = !n ? 'Pakette kayıt yok.' : yalnizEski && donecek ? (n === 1 ? 'Bu kayıt sende zaten var ama yerinde değil.' : donecek === n ? `${n} kayıt sende zaten var ama yerinde değil.` : `Hepsi sende zaten var ama ${sayiEkli(donecek)} yerinde değil.`) : d.ayni === n ? (n === 1 ? 'Bu kayıt sende zaten var.' : 'Hepsi sende zaten var.') : parcalar.length ? `${parcalar.join(', ')}.` : `${n} kayıt var.`;
  return {
    baslik: n ? `${kisi} ${n} kayıt gönderdi` : `${kisi} paket gönderdi`, proje: o.hedefAdi ?? o.projeAdi, dugme: bos ? null : yalnizEski ? 'Yerine koy' : 'Kayıtları ekle', suruyor: yalnizEski ? 'Kayıtlar yerine konuyor' : 'Kayıtlar ekleniyor', ...(kopya ? { odakVazgecte: true as const } : {}),
    not: bos ? null : [acik !== null && o.hedef === 'baska' && `Açık projen “${acik}” kapanır, yaptıkların kayıtlı.`, 'Eski kayıtların silinmez.'].filter(Boolean).join(' '),
    satirlar: [...satir('uyar', kopya && 'Bu paketi bu bilgisayarda sen hazırladın. Oyuncuysan yönetmenine gönder; yönetmensen kayıtlar öteki projeye eklenir.', true), ...satir(bos ? 'tik' : 'alimlar', ozet.charAt(0).toLocaleUpperCase('tr') + ozet.slice(1)), ...(bos ? [] : [
      ...satir('yeniden', !yalnizEski && donecek > 0 && `Sende olanların ${sayiEkli(donecek)} yerinde değil, yerine konacak.`),
      ...satir('arti', d.yeniReplik > 0 && `${d.yeniReplik} serbest kayıt listeye yeni satır olarak eklenecek.`),
      ...satir('uyar', d.eskiMetin > 0 && `${d.eskiMetin} kayıt eski metinle okunmuş. Dinleyip denetle.`, true),
      ...satir('uyar', d.sahipsiz > 0 && `${d.sahipsiz} kaydın repliği projende yok. “Sahipsiz kayıtlar”da duracak.`, true)])],
  };
}
export function paketMetni(o: PaketOnizleme, acik: string | null = null): PaketMetni {
  const engel = o.engel ?? (o.hedef === 'yok' ? 'Bu paketin projesi bu bilgisayarda yok.' : null);
  if (engel !== null) return { baslik: 'Bu paket burada açılmaz', proje: o.projeAdi || null, satirlar: [{ simge: 'uyar', yazi: engel, uyari: true }], not: null, dugme: null, suruyor: '' };
  return o.tur === 'gidis' ? gidisMetni(o, acik) : donusMetni(o, acik);
}
