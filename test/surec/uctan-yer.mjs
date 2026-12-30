import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';
import { bekle, bitir, denet, klasorAc, wavOku } from './ana-ortak.mjs';
import { filmUret, Kullanici, O, srtUret } from './kullanici.mjs';

const k = klasorAc('yer'), en = Number(process.env.EN ?? 1366), boy = Number(process.env.BOY ?? 768), kanca = path.join(k, 'kanca.txt');
fs.writeFileSync(kanca, '');
const film = filmUret(k, { sure: 24, bipler: [12], boy: '640x360' }), UZUN = 'Bunca yıldır bu limanda beklerim, her gece aynı feneri yakarım ama bir kez olsun kimse dönüp de bana neden diye sormadı, sen de sormayacaksın biliyorum, sus ve dinle.';
const satir = [[3, 4, 'Ayşe: Geldin mi?'], [8, 9, 'Ali: Geldim.'], [18, 21, `Ali: ${UZUN}`]], srt = srtUret(k, satir, 'bir'), kayik = srtUret(k, satir.map(([a, b, m], i) => i ? [a, b, m] : [a + 2, b + 2, m]), 'iki');
const u = await Kullanici.ac(k, { aygit: fileURLToPath(new URL('./ana-aygit.mjs', import.meta.url)), ortam: { ARACI_KANCA: kanca }, en, boy });
const yazi = sec => u.js(`document.querySelector(${JSON.stringify(sec)})?.textContent ?? ''`), resim = ad => process.env.RESIM ? u.resim(path.join(process.env.RESIM, `z-${en}-${ad}.png`)) : null, klibi = (p, a) => p.klipler.find(x => x.kaynak.belge === a.belge), sn = x => (x / O).toFixed(3);
const srtEkle = async y => { u.sec(y); await u.tikla(/^Dosya$/); await u.tikla(/^Altyazı ekle/); }, gez = async (x, y) => { await u.fare('mouseMoved', x, y, { button: 'left', buttons: 1 }); await bekle(15); };
const yol = async (x, y, ...l) => { await u.fare('mouseMoved', x, y); await u.fare('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 }); for (const [a, b] of l) await gez(a, b); const [a, b] = l.at(-1); await u.fare('mouseReleased', a, b, { button: 'left', clickCount: 1 }); await bekle(250); };
const uyarilar = () => u.js(`[...document.querySelectorAll('.uyariS')].map(e => e.textContent).join(' | ')`), olcu = () => u.js(`(() => { const a = document.querySelector('.metinA'), p = a.querySelector('p'); return { kutu: a.clientHeight, yazi: p.scrollHeight, punto: getComputedStyle(p).fontSize }; })()`);
try {
  await u.tikla(/^Videosuz başla$/); let p = await u.projede(() => true, 'proje'); await u.hazir();
  u.sec(film.mp4); await u.tikla(/^Dosya$/); await u.tikla(/^Video ekle/); p = await u.projede(q => q.klipler.length === 1, 'video'); await srtEkle(srt); p = await u.projede(q => q.replikler.length === 3, 'srt');

  const dugme = await u.kutu('.kayitD'); await u.tikla('.replik[data-no="1"]'); await u.kaydet(500); await u.tikla('.replik[data-no="1"]'); let s = await u.kaydet(500); p = s.p; await bekle(200);
  { const b = await u.js(`(() => { const e = document.querySelector('.bilgiY>span'), r = e.getBoundingClientRect(), t = document.querySelector('.tasima').getBoundingClientRect(); return { kesik: e.scrollHeight - e.clientHeight, alt: t.bottom - r.bottom, ust: r.top - t.top }; })()`);
    denet('Y15: ikinci tekrarın sorusu kesilmeden sığar', b.kesik <= 0 && b.alt >= 0 && b.ust >= 0, JSON.stringify(b)); denet('Y15: Kayıt düğmesi yerinden oynamaz', isDeepStrictEqual(dugme, await u.kutu('.kayitD'))); await resim('soru'); }

  { const a = p.alimlar.at(-1), bas = klibi(p, a).bas; await srtEkle(kayik); p = await u.projede(q => q.replikler[0].giris === 5 * O, 'kayan srt'); await u.kadar(`/eski yerinde kaldı/.test(document.body.textContent)`);
    denet('Y6: kayan SRT kaydı yerinde bırakır ve söyler', klibi(p, a).bas === bas && /1 kaydın sesi eski yerinde kaldı/.test(await uyarilar()), await uyarilar()); await resim('srt-kaydi');
    await u.js('__o = __o.filter(o => o.t !== "saat"); true'); await u.tikla('.replik[data-no="1"]'); await u.tikla('[aria-label="Tekrar 2: dinle"]'); await u.kadar('__o.some(o => o.t === "saat" && o.caliyor)'); const d = (await u.olaylar('saat')).find(o => o.caliyor).konum; await u.kadar('__o.filter(o => o.t === "saat").at(-1).caliyor === false');
    denet('Y6: Dinle de klibin durduğu yerden çalar', Math.abs(d - bas) < 0.05 * O, `${sn(d)}, klip ${sn(bas)}`);
    await u.tikla(/^Kayıtları da taşı$/); p = await u.projede(q => klibi(q, a).bas === bas + 2 * O, 'taşı'); denet('Y6: “Kayıtları da taşı” kaydı repliğin yeni yerine götürür', true, `${sn(bas)} → ${sn(klibi(p, a).bas)}`);
    await u.tus('ctrl+z'); p = await u.projede(q => klibi(q, a).bas === bas, 'geri'); await u.tus('ctrl+y'); p = await u.projede(q => klibi(q, a).bas === bas + 2 * O, 'yinele'); denet('Y6: tek adımda geri alınır, yinelenir', p.replikler[0].giris === 5 * O); }

  await u.tikla(/^2Düzelt$/); await bekle(250);
  { const c = await u.cizelge(), A = klibi(p, p.alimlar.at(-1)), x = c.x(A.bas + A.uzunluk / 2), y = c.y(A), ayni = async ad => { const q = await u.p(); denet(`Y10: ${ad}`, isDeepStrictEqual(q.klipler, p.klipler), `${sn(klibi(q, p.alimlar.at(-1)).bas - A.bas)} sn`); };
    await yol(x, y, [x, y + 4], [x + 2, y + 7], [x + 1, y + 3]); await ayni('dikey titreme klibi oynatmaz');
    await yol(x, y, [x + 3, y + 60], [x + 5, y + 110], [x + 3, y + 40], [x + 3, y]); await ayni('aşağı inip geri dönen klip yerinde kalır');
    await yol(x, y, [x + 30, y], [x + 60, y]); const q = await u.p(); denet('bile bile taşınan klip gider', Math.abs(klibi(q, p.alimlar.at(-1)).bas - A.bas) > 20 * c.sik, `${sn(klibi(q, p.alimlar.at(-1)).bas - A.bas)} sn`); await u.tus('ctrl+z'); await u.projede(r => isDeepStrictEqual(r.klipler, p.klipler), 'geri'); }

  { await u.tikla(/^\+ İz$/); p = await u.projede(q => q.izler.at(-1).ad.startsWith('İz '), 'iz'); const z = p.izler.at(-1), c = await u.cizelge(); await u.tikla(`[aria-label="${z.ad}: bu ize kaydet"]`); await u.tiklaYer(c.x(15 * O), c.cetvel); await bekle(150);
    denet('Y12: cetvele tıklayınca hedef imleçtir', /imleçten/.test(await yazi('.hedef')), await yazi('.hedef')); await resim('cetvel'); s = await u.kaydet(600); p = s.p; const a = klibi(p, s.alim); denet('Y12: kayıt tıklanan yere ve R açık ize gider', a.iz === z.id && Math.abs(a.bas - 15 * O) < 2 * c.sik + 0.05 * O, `${sn(a.bas)} sn, ${z.ad}`); await u.tikla(`[aria-label="${z.ad}: bu ize kaydet"]`);
    const y = await u.kutu('.duzeltE .phCetvel'); await u.tiklaYer(y.x + y.en * 0.3, y.oy); await bekle(100); denet('Y12: şerit de aynıdır', /imleçten/.test(await yazi('.hedef'))); }

  { const oz = p.klipler.find(x => !p.alimlar.some(a => a.belge === x.kaynak.belge)), hedef = p.izler.at(-1), c = await u.cizelge(), y = i => c.y({ iz: i }); await yol(c.x(22 * O), y(oz.iz), [c.x(22 * O) + 2, y(oz.iz) + 40], [c.x(22 * O) + 3, y(hedef.id) - 5], [c.x(22 * O) + 3, y(hedef.id)]); p = await u.projede(q => q.klipler.find(x => x.id === oz.id).iz === hedef.id, 'özgün taşı');
    denet('Y11: taşınan özgün sesin düğmesi durur', /Özgün ses/.test(await yazi('.vidC')) && p.klipler.find(x => x.id === oz.id).bas === oz.bas); await u.tikla(/^4Dışa aktar$/); await bekle(200); denet('Y11: dışa aktarırken söylenir', /Özgün ses açık/.test(await yazi('.denetim')), await yazi('.denetim')); await resim('ozgun-aktar'); await u.tikla('.denetim button'); p = await u.projede(q => q.klipler.find(x => x.id === oz.id).sustur, 'sustur');
    denet('Y11: Sustur yalnız özgün sesi kapatır, aynı izdeki kayıt durur', !p.izler.find(z => z.id === hedef.id).sustur && !klibi(p, s.alim).sustur); await u.tikla('dialog [aria-label="Kapat"]'); const w = path.join(k, 'c.wav'); await u.wavAl(16, w); const v = wavOku(w).kanalAl(0), tepe = (a, b) => { let t = 0; for (let i = Math.round(a * O); i < b * O; i++) t = Math.max(t, Math.abs(v[i])); return t; }; const kb = klibi(p, s.alim).bas / O;
    denet('Y11: özgün konuşma WAV’a girmez, kayıt girer', tepe(11.9, 12.2) < 1e-3 && tepe(kb + 0.1, kb + 0.4) > 0, `12. sn ${tepe(11.9, 12.2)}, kayıt ${tepe(kb + 0.1, kb + 0.4).toFixed(4)}`);
    await u.tikla('.vidC [title^="Özgün sesi"]'); p = await u.projede(q => !q.klipler.find(x => x.id === oz.id).sustur, 'aç'); denet('Y11: düğmeyle yeniden açılır', await u.js(`[...document.querySelectorAll('.vidC button')].at(-1).getAttribute('aria-pressed')`) === 'true'); }

  { const cek = async (ad, dx, dy) => { const a = await u.kutu(`[aria-label="${ad}"][role=separator]`); await u.surukle(a.ox, a.oy, a.ox + dx, a.oy + dy); await bekle(80); }; await cek('Sağ sütunun genişliği', -700, 0); await cek('Videonun yüksekliği', 0, 700); const a = await u.kutu('.alimP'), t = await u.kutu('.tasima');
    denet('Y9/B77: Tekrarlar paneli taşıma çubuğuna taşmaz', a.y + a.boy <= t.y + 0.5, `${a.y + a.boy} ≤ ${t.y}`); await resim('en-buyuk-video'); await u.js('localStorage.removeItem("resona.gorunum"); true'); }

  await u.tikla(/^1Kayıt yap$/); await u.tikla('.replik[data-no="3"]');
  for (const [w, h] of [[1366, 768], [1093, 614], [1093, 600], [1093, 545], [960, 600]]) {
    await u.cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await bekle(350); const l = []; for (let i = 0; i < 8; i++) { l.push(JSON.stringify(await olcu())); await bekle(40); } const o = JSON.parse(l[0]);
    denet(`B58: ${UZUN.length} harflik replik ${w}x${h} pencereye sığar`, o.yazi <= o.kutu && new Set(l).size === 1, `${o.yazi} ≤ ${o.kutu}, ${o.punto}`); if (h !== 600) await resim(`uzun-${w}x${h}`);
  }
  await u.cdp('Emulation.setDeviceMetricsOverride', { width: en, height: boy, deviceScaleFactor: 1, mobile: false }); await bekle(200);

  await u.tikla('[aria-label="Metni ve kişiyi düzenle"]'); denet('Y8: metin kutusu şemadan uzununu almaz', await u.js('document.querySelector(".metinD textarea").maxLength') === 4096); await u.tus('Escape');

  fs.appendFileSync(kanca, 'girisKop\n'); await u.kadar(`/koptu/.test([...document.querySelectorAll('.uyariS')].map(e => e.textContent).join())`); fs.appendFileSync(kanca, 'girisTak\n'); await u.hazir(); await bekle(300); denet('Y13: mikrofon dönünce kırmızı satır kalkar', !/[Mm]ikrofon/.test(await uyarilar()), await uyarilar());
  denet('arayüz konsolunda hata yok', !u.konsol.length, u.konsol.join('\n'));
} catch (e) { denet('akış', false, `${e.stack}\n--- ana süreç\n${u.cikti.slice(-2500)}\n--- konsol\n${u.konsol.join('\n')}`); if (!u.oldu) await u.resim(path.join(k, 'hata.png')).catch(() => {}); console.log(k); } finally { await u.kapat(); }
bitir();
