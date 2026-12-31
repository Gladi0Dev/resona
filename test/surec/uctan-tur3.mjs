import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, klasorAc } from './ana-ortak.mjs';
import { ff, filmUret, Kullanici, srtUret } from './kullanici.mjs';

const k = klasorAc('tur3'), y = (...a) => path.join(k, ...a), istenen = process.env.BOLUM?.split(',') ?? null, kapat = y('mikrofon-sessiz');
const u = await Kullanici.ac(k, { en: 1366, boy: 768, ortam: { SAHTE_SESSIZ: kapat } });
const yazilar = sec => u.js(`[...document.querySelectorAll(${JSON.stringify(sec)})].map(e => e.innerText.replace(/\\s+/g, ' ').trim())`), hepsi = async () => (await yazilar('.uyariS,.bilgiY')).join(' | '), var_ = async d => d.test(await hepsi());
const temizle = () => u.js('document.querySelectorAll(\'.uyariS [aria-label="Kapat"],.bilgiY [aria-label="Kapat"]\').forEach(b => b.click())');
const resim = async ad => { if (process.env.RESIM) { await bekle(200); await u.resim(path.join(process.env.RESIM, `${ad}.png`)); } };
const boyut = async (width, height) => { await u.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await bekle(250); };
const menu = async ad => { await u.tikla(/^Dosya$/); await u.tikla(ad); }, kapali = () => u.kadar('!!document.querySelector(".acAd") && !document.querySelector(".mesgul")');
const bos = async () => { await u.tikla(/^Videosuz başla$/); await u.projede(p => !p.klipler.length, 'boş proje'); await u.hazir(); await bekle(150); };
const birak = async yol => { const once = (await u.durum())?.proje?.medya.length; await u.dosyaBirak(yol, 500, 330); await bekle(200); await u.kadar('!document.querySelector(".mesgul") && !/…$/.test(document.querySelector(".durumC [role=status]")?.textContent ?? "")', 20000); if (once !== undefined && /wav$/.test(yol)) await u.projede(p => p.medya.length > once, 'bırakılan ses'); await bekle(150); };
const ses = (ad, sn = 6) => { ff('-f', 'lavfi', '-i', `anoisesrc=r=48000:a=0.05:d=${sn}`, '-f', 'lavfi', '-i', `sine=f=300:r=48000:d=${sn}`, '-filter_complex', "[1]volume='if(lt(mod(t,2),1),1,0)':eval=frame[s];[0][s]amix=2", '-c:a', 'pcm_s16le', y(ad)); return y(ad); };
const guzel = async () => { await u.tikla(/^3Sesi güzelleştir$/); await bekle(300); }, bitti = () => u.kadar('!document.querySelector(".islemS")', 90000), uygula = async () => { await u.tikla(/^Uygula$/); await bekle(80); await bitti(); await bekle(200); };
const roket = async () => { await u.js('[...document.querySelectorAll(".kart")].find(b => /Roket/.test(b.textContent)).setAttribute("data-s", 1)'); await u.tikla('[data-s]'); await bekle(250); }, islenmis = p => p.klipler.filter(x => x.ekler?.['resona.guzellestir']?.belge).length;
async function bolum(ad, is) {
  if (istenen && !istenen.includes(ad)) return;
  console.log(ad);
  try { await is(); denet(`${ad}: konsol temiz`, !u.konsol.length, u.konsol.join(' | ')); u.konsol.length = 0; } catch (e) { denet(`${ad}: akış`, false, `${e.stack}\n${u.cikti.slice(-1500)}`); await resim(`${ad}-hata`); }
  await u.js('document.querySelector("dialog [aria-label=Kapat]")?.click()'); if (await u.js('!document.querySelector(".acAd")')) { await u.cagir('projeKapat').catch(() => {}); await kapali(); }
}
const L = [[1, 2.4, 'Ayşe: Geldin demek.'], [4, 5.4, 'Ali: Yol uzundu.'], [7, 8.4, 'Ayşe: Otur biraz.']], kay = L.map(([a, b, m]) => [a + 0.6, b + 0.6, m]), srt = srtUret(k, L), srtKay = srtUret(k, kay, 'kaymis'), srtDegisik = srtUret(k, L.map((x, i) => i ? x : [x[0], x[1], 'Ayşe: Geldin ha.']), 'degisik');

await bolum('acilis', async () => {
  fs.writeFileSync(y('bozuk.srt'), 'bu bir altyazı değil'); fs.writeFileSync(y('film.mkv'), Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3]));
  await birak(y('bozuk.srt')); denet('açılışa video olmayan dosya bırakınca söylenir', await var_(/bir MP4 video ya da ekip paketi bırak/), await hepsi());
  await birak(y('film.mkv')); denet('ardından gelen uyarı eskisinin yerine geçer', (await yazilar('.uyariS')).length === 1 && await var_(/film\.mkv/), await hepsi()); await temizle();
  const { mp4 } = filmUret(k, { sure: 3, boy: '320x180', bipler: [1], ad: 'kisa' }), data = { items: [], files: [y('alt.zip'), mp4], dragOperationsMask: 1 }; fs.writeFileSync(y('alt.zip'), 'zip değil'); for (const type of ['dragEnter', 'dragOver', 'drop']) await u.cdp('Input.dispatchDragEvent', { type, x: 500, y: 330, data });
  const p = await u.projede(q => q.videolar.length === 1, 'video ve zip'); await u.kadar('!!document.querySelector(".uyariS")'); denet('videoyla birlikte bırakılan zip videoyu yutmaz, zip de söylenir', p.ad === 'kisa' && await var_(/alt\.zip|Bu dosya türü açılamıyor/), await hepsi()); await temizle();
});

await bolum('altyazi', async () => {
  await bos(); await birak(srt); await u.projede(p => p.replikler.length === 3, 'srt'); await u.tikla('.replik[data-no="1"]'); await u.kaydet(1100);
  await u.tikla('.replik[data-no="1"]'); await u.tikla('[aria-label="Metni ve kişiyi düzenle"]'); await u.kadar('document.activeElement?.tagName === "TEXTAREA"'); await u.js('document.activeElement.select()'); await u.yaz('Benim metnim'); await u.tus('ctrl+Enter'); await u.projede(p => p.replikler[0].metin === 'Benim metnim', 'metin');
  await temizle(); await birak(srtDegisik); const ezildi = await var_(/Elle düzelttiğin 1 satır/); denet('ezilen metin söylenir', ezildi, await hepsi()); await u.tus('ctrl+z'); await bekle(400); denet('altyazı geri alınınca ezildi uyarısı kalkar', !await var_(/Elle düzelttiğin/), await hepsi());
  await temizle(); await birak(srtKay); denet('kayan kayıt söylenir', await var_(/eski yerinde kaldı.*Kayıtları da taşı/), await hepsi()); const no = (await u.p()).id;
  await menu(/^Projeyi kapat$/); await kapali(); await bekle(200); await u.tikla('.pr'); const p = await u.projede(q => q.id === no, 'yeniden açılış'); await u.hazir(); const once = p.klipler[0].bas;
  await u.tikla(/^4Dışa aktar$/); await bekle(300); denet('yeniden açılan projede dışa aktarırken kaymış kayıt söylenir', (await yazilar('.denetim li')).some(s => /1 kaydın sesi, altyazı değişince eski yerinde/.test(s)), (await yazilar('.denetim li')).join(' | ')); await resim('kaymis');
  await u.tikla('dialog .yan [value="izler"]'); await bekle(200); denet('izleri ayırırken de söylenir', (await yazilar('.denetim li')).some(s => /eski yerinde/.test(s)));
  await u.tikla(/^Kayıtları da taşı$/); await bekle(400); denet('düğme kaydı 0,6 sn taşır, uyarı kalkar', Math.abs((await u.p()).klipler[0].bas - once - 28800) < 2 && !(await yazilar('.denetim li')).some(s => /eski yerinde/.test(s)));
});

await bolum('disses', async () => {
  await bos(); await birak(srt); await u.projede(p => p.replikler.length === 3, 'srt'); await birak(ses('02 Ayşe.wav', 9)); denet('eklenen sesin adı söylenir', await var_(/“02 Ayşe” eklendi/), await hepsi());
  await temizle(); await birak(srtKay); denet('kayan altyazıda dışarıdan gelen ses için uyarılır', await var_(/Dışarıdan eklediğin sesler yerinde kaldı/), await hepsi()); await u.tus('ctrl+z'); await bekle(400); denet('geri alınca o uyarı da kalkar', !await var_(/Dışarıdan/), await hepsi());
  await u.tikla(/^2Düzelt$/); await bekle(300); for (let i = 1; i < 8; i++) await birak(ses(`uzun_adli_ses_${i}.wav`, 3));
  const g = await u.js('(() => { const r = [...document.querySelectorAll("[aria-label=\\"uzun_adli_ses_7: sustur\\"]")][0]?.getBoundingClientRect(), t = document.querySelector(".tasima").getBoundingClientRect(); return r && { ust: r.top, alt: r.bottom, sinir: t.top }; })()'); await resim('son-iz');
  denet('çok izli projede bırakılan ses görünür yere gelir', !!g && g.ust > 0 && g.alt <= g.sinir, JSON.stringify(g));
});

await bolum('guzel', async () => {
  await bos(); await birak(ses('Ayse.wav')); await guzel(); await roket(); await uygula(); await u.projede(p => islenmis(p) === 1, 'işlendi'); const not = (await yazilar('.guzelN')).join(' ');
  await u.tikla(/^Geri al$/); await bekle(400); denet('güzelleştirme geri alınınca notu kalkar', not.length > 0 && !(await yazilar('.guzelN')).length, not); await u.tus('ctrl+y'); await bekle(400); denet('yineleyince not geri gelir', (await yazilar('.guzelN')).join(' ') === not);
  await u.tikla(/^2Düzelt$/); await bekle(300); const c = await u.cizelge(), x = (await u.p()).klipler[0], yy = c.y(x); await u.surukle(c.x(x.uzunluk / 2), yy, c.x(x.uzunluk / 2) + 3, yy + 170); await u.projede(p => p.klipler[0].iz !== x.iz, 'yeni ize taşındı');
  await guzel(); denet('yeni ize taşınan işlenmiş ses hazır görünür', /Roket/.test((await yazilar('.sesS'))[0]) && (await u.js('document.querySelectorAll(\'.kart[aria-checked="true"]\').length')) === 1 && await u.js('[...document.querySelectorAll("button")].find(b => b.textContent === "Uygula").disabled'), (await yazilar('.sesS')).join(' | ')); await resim('tasinan');
  await birak(ses('Mert.wav')); await guzel(); await u.js('[...document.querySelectorAll(".sesS")].find(b => !/Mert/.test(b.textContent)).setAttribute("data-t", 1)'); await u.tikla('[data-t]'); await bekle(200); await u.tikla(/^Hepsine uygula$/); await bekle(60); await bitti(); await bekle(300);
  denet('hepsine uygula ikisini de işlenmiş bırakır, iş tek sesin adını taşır', islenmis(await u.p()) === 2 && await var_(/Mert hazır/), await hepsi());
  const adi = z => u.js(`[...document.querySelectorAll('.sesS')].map(e => e.innerText.replace(/\\s+/g, ' '))[${z}]`), p = await u.p(), ilk = p.izler.find(z => z.id === p.klipler[0].iz).ad; await u.tikla(/^2Düzelt$/); await u.tikla(`[aria-label="${ilk}: sustur"]`); await u.projede(q => q.izler.some(z => z.ad === ilk && z.sustur), 'sustur');
  await guzel(); await u.js('document.querySelector("[data-t]")?.removeAttribute("data-t"); [...document.querySelectorAll(".sesS")].find(b => /Susturulmuş/.test(b.textContent))?.setAttribute("data-u", 1)'); await u.tikla('[data-u]'); await bekle(200); await resim('susturulmus');
  denet('susturulmuş ses öyle yazar, Önce ve Sonra kapalıdır', /Susturulmuş/.test(`${await adi(0)} ${await adi(1)}`) && /susturulmuş, duyulmaz/.test((await yazilar('.ipucu')).join()) && await u.js('[...document.querySelectorAll(".onceS button")].every(b => b.disabled)'));
});

await bolum('gerial', async () => {
  await bos(); await birak(ses('uzun ses adı.wav', 240)); await guzel(); await roket(); await u.tikla(/^Uygula$/); await u.kadar('/yüzde ([1-9]|\\d\\d)/.test(document.querySelector(".islemS")?.textContent ?? "")', 60000); await u.tikla(/^Geri al$/); await bitti(); await bekle(500);
  denet('iş sürerken ayar geri alınınca ses işlenmez ve söylenir', islenmis(await u.p()) === 0 && await var_(/güzelleştirme durduruldu/), await hepsi()); await u.tus('ctrl+y'); await bekle(300); denet('Yinele çalışır', await u.js('document.querySelectorAll(\'.kart[aria-checked="true"]\').length') === 1);
});

await bolum('aktar', async () => {
  const film = filmUret(k, { sure: 6, boy: '320x180', bipler: [1.5] }).mp4; await birak(film); await u.projede(p => p.klipler.length === 1, 'video'); await u.hazir(); await birak(ses('s1.wav', 3)); await u.tikla(/^2Düzelt$/); await bekle(300); const denetim = async () => { await u.tikla(/^4Dışa aktar$/); await bekle(300); const l = (await yazilar('.denetim li')).join(' | '); return l; }, kapa = () => u.tikla('dialog [aria-label="Kapat"]');
  denet('solo yokken özgün ses söylenir', /Özgün ses açık/.test(await denetim())); await kapa(); await u.tikla('[aria-label="s1: solo"]'); await bekle(200); const l = await denetim(); denet('başka iz soloyken özgün ses duyulur denmez', /yalnız s1 duyulur/.test(l) && !/Özgün ses açık/.test(l), l); await kapa();
  await u.tikla('[aria-label="s1: solo"]'); await u.tikla('[aria-label="Özgün ses: solo"]'); await bekle(200); denet('özgün ses soloyken söylenir', /Özgün ses açık/.test(await denetim()));
  const uzun = `bolumun_son_hali_${'cikti_son_'.repeat(7)}yayin.mp4`; fs.mkdirSync(y('cikti'), { recursive: true }); fs.writeFileSync(u.kaydetKancasi, y('cikti', uzun)); await u.tikla(/^Videoyu al$/); await u.kadar('!!document.querySelector(".sonuc.iyi")', 60000); await bekle(200); await resim('uzun-ad');
  denet('uzun dosya adı pencereden taşmaz', await u.js('(() => { const i = document.querySelector("dialog .ic"); return i.scrollWidth <= i.clientWidth && document.querySelector(".sonuc").getBoundingClientRect().right <= i.getBoundingClientRect().right; })()') && (await yazilar('.sonuc')).join().includes('yayin.mp4'));
});

await bolum('dar', async () => {
  await boyut(1024, 640); await bos(); await birak(srt); await u.projede(p => p.replikler.length === 3, 'srt'); fs.writeFileSync(kapat, ''); await u.tikla('.replik[data-no="1"]'); await u.tikla('.kayitD'); await u.kadar('/Ses gelm/.test(document.querySelector(".kayitYazi")?.textContent ?? "")', 15000); await resim('dar');
  denet('1024 pikselde “Ses gelmiyor!” kesilmez', await u.js('(() => { const e = document.querySelector(".kayitYazi"), g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()].every(r => r.right <= innerWidth && r.bottom <= document.querySelector(".tasima").getBoundingClientRect().bottom); })()'));
  await u.tikla('.kayitD'); await bekle(1200); fs.rmSync(kapat, { force: true }); await boyut(1366, 768);
});

await u.kapat();
bitir();
fs.rmSync(k, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
