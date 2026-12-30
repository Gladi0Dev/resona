import path from 'node:path';
import { bekle, bitir, denet, klasorAc, YEREL } from './ana-ortak.mjs';
import { filmUret, Kullanici, srtUret } from './kullanici.mjs';

const bolumler = new Set((process.env.BOLUM ?? 'yazi').split(',')), resimde = process.env.RESIM;
const k = klasorAc('tur1'), film = filmUret(k, { sure: 12, bipler: [1.5] }), srt = srtUret(k, [[1, 2.4, 'Ayşe: Geldin demek.'], [4, 5.4, 'Ali: Yol uzundu.'], [7, 8.4, 'Ayşe: Otur biraz.']]);
let u;
const yazi = sec => u.js(`document.querySelector(${JSON.stringify(sec)})?.textContent ?? ''`), var_ = sec => u.js(`!!document.querySelector(${JSON.stringify(sec)})`);
const resim = async ad => { if (resimde) { await bekle(150); await u.resim(path.join(resimde, `${ad}.png`)); } };
const replikte = no => u.tikla(`.replik[data-no="${no}"]`), metni = async no => (await u.p()).replikler.find(r => r.no === no).metin;
const kurulu = async () => {
  u = await Kullanici.ac(k, { aygit: YEREL, en: 1366, boy: 768 });
  u.sec(film.mp4); await u.tikla(/^Video seç$/); await u.projede(p => p.klipler.length === 1, 'video'); await u.hazir();
  await u.dosyaEkle('srt', srt); await u.projede(p => p.replikler.length === 3, 'srt'); await bekle(200);
};
const yazmayaBasla = async (no, metin) => { await replikte(no); await u.tikla('[aria-label="Metni ve kişiyi düzenle"]'); await u.kadar('document.activeElement?.tagName === "TEXTAREA"'); await u.tus('ctrl+a'); await u.js('document.activeElement.select()'); await u.yaz(metin); };
const yazildi = (no, metin, ad) => u.projede(p => p.replikler.find(r => r.no === no).metin === metin, ad, 2500).then(() => denet(ad, true), async () => denet(ad, false, await metni(no)));

async function yaziBolumu() {
  await kurulu();
  await yazmayaBasla(1, 'Birinci yeni'); await replikte(2); await yazildi(1, 'Birinci yeni', 'başka repliğe geçince yazılan metin projeye girer');
  await yazmayaBasla(1, 'Adımdan önce'); await u.tikla(/^2Düzelt$/); await yazildi(1, 'Adımdan önce', 'adım değişince yazılan metin projeye girer'); await u.tikla(/^1Kayıt yap$/);
  await yazmayaBasla(2, 'Bırakılan'); await u.tus('Escape'); await bekle(200); denet('Esc yazılanı bırakır', await metni(2) === 'Yol uzundu.' && !await var_('.metinD')); await replikte(3); await bekle(200); denet('Esc’ten sonra gezinince de girmez', await metni(2) === 'Yol uzundu.');
  await yazmayaBasla(2, 'Bırakılan'); await u.tikla(/^Vazgeç$/); await replikte(1); await bekle(200); denet('Vazgeç yazılanı bırakır', await metni(2) === 'Yol uzundu.');
  await yazmayaBasla(2, 'Ctrl S ile'); await u.tus('ctrl+s'); await yazildi(2, 'Ctrl S ile', 'metin kutusunda Ctrl+S kaydeder'); denet('Ctrl+S kutuyu kapatır, dönüş noktası koymaz', !await var_('.metinD') && !/Dönüş noktası/.test(await yazi('.bilgiY')));
  await yazmayaBasla(2, 'Ctrl Enter ile'); await u.tus('ctrl+Enter'); await yazildi(2, 'Ctrl Enter ile', 'metin kutusunda Ctrl+Enter kaydeder');
  await yazmayaBasla(3, 'Kayıtta okunacak'); await u.tikla('.kayitD'); await u.kadar('/Vazgeç|Durdur/.test(document.querySelector(".kayitD").textContent)');
  denet('kayda basınca okuma ekranında yeni metin durur', await yazi('.metinA p') === 'Kayıtta okunacak', await yazi('.metinA p')); await resim('1-kayitta');
  await u.kadar('document.querySelector(".kayitYazi b")?.textContent === "KAYIT"', 15000); await bekle(700); await u.tikla('.kayitD'); await u.projede(p => p.alimlar.length === 1, 'tekrar'); await u.kadar('!document.querySelector(".kayitYazi")'); await yazildi(3, 'Kayıtta okunacak', 'kayda basınca yazılan metin projeye girer');
  await yazmayaBasla(1, 'Provada okunacak'); await u.tikla('.provaD'); await bekle(300); denet('provada da yeni metin okunur', await yazi('.metinA p') === 'Provada okunacak', await yazi('.metinA p')); await u.tikla('.provaD'); await bekle(300);
  await yazmayaBasla(1, 'Aktarmadan önce'); await u.tikla(/^4Dışa aktar$/); await yazildi(1, 'Aktarmadan önce', 'dışa aktarmaya geçince yazılan metin projeye girer'); await u.tikla('dialog [aria-label="Kapat"]');
  await yazmayaBasla(1, 'Kapatmadan önce'); await u.tikla(/^Dosya$/); await u.tikla(/^Projeyi kapat$/); await u.kadar('!!document.querySelector(".pr")'); await u.tikla('.pr'); await u.projede(p => p.replikler.length === 3, 'yeniden açılış'); await yazildi(1, 'Kapatmadan önce', 'projeyi kapatınca yazılan metin kaybolmaz'); await u.hazir();
  await yazmayaBasla(1, 'Pencereden önce'); denet('konsol temiz', !u.konsol.length, u.konsol.join('\n')); await u.kapat();
  u = await Kullanici.ac(k, { aygit: YEREL, en: 1366, boy: 768 }); await u.tikla('.pr'); await u.projede(p => p.replikler.length === 3, 'son açılış'); await yazildi(1, 'Pencereden önce', 'pencereyi kapatınca yazılan metin kaybolmaz');
}

try {
  if (bolumler.has('yazi')) await yaziBolumu();
} catch (e) { denet('akış', false, `${e.stack}\n${u?.cikti.slice(-1500)}\n${u?.konsol.join('\n')}`); if (u && !u.oldu) await u.resim(path.join(k, 'hata.png')).catch(() => {}); console.log(k); } finally { await u?.kapat(); }
bitir();
