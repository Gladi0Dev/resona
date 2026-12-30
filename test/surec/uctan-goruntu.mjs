import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, klasorAc } from './ana-ortak.mjs';
import { ff, filmUret, Kullanici } from './kullanici.mjs';

const k = klasorAc('goruntu'), film = filmUret(k, { sure: 12 }).mp4;
const uret = {
  duz: ['-i', film, '-c', 'copy'],
  parcali: ['-i', film, '-c', 'copy', '-movflags', '+frag_keyframe+empty_moov'],
  gec: ['-itsoffset', '3', '-i', film, '-i', film, '-map', '0:v', '-map', '1:a', '-c', 'copy'],
  durgun: ['-i', film, '-vf', "select='not(between(t,4,9))'", '-fps_mode', 'vfr', '-c:v', 'libx264', '-c:a', 'copy'],
};
for (const [ad, a] of Object.entries(uret)) ff(...a, path.join(k, `${ad}.mp4`));
const b = fs.readFileSync(film); b.fill(0xff, Math.floor(b.length * 0.35), Math.floor(b.length * 0.9)); fs.writeFileSync(path.join(k, 'bozuk.mp4'), b);
const HAL = '(() => { const e = document.querySelector("video"); return e ? [e.readyState >= 2, e.audioTracks?.length ?? null, e.currentTime] : document.querySelector(".videoBos")?.textContent ?? ""; })()';
await Promise.all(['duz', 'parcali', 'gec', 'durgun', 'bozuk'].filter(ad => !process.env.BOLUM || process.env.BOLUM.split(',').includes(ad)).map(async ad => {
  const u = await Kullanici.ac(klasorAc(`goruntu-${ad}`), { en: 1366, boy: 768 }), l = [];
  try {
    u.sec(path.join(k, `${ad}.mp4`)); await u.tikla(/^Video seç$/); await u.projede(q => q.videolar.length === 1, 'video'); await u.kadar('document.querySelector("video")?.readyState >= 2');
    for (const sn of ['1', '6', '11']) { await u.tikla('#sayac'); await u.yaz(sn); await u.tus('Enter'); await bekle(1700); l.push(await u.js(HAL)); }
    const oynar = x => Array.isArray(x) && x[0];
    if (ad === 'bozuk') denet('bozuk: sağlam yeri gösterir, bozuk yerde donmuş kare yerine nedenini yazar', oynar(l[0]) && /Videonun bu bölümü açılamıyor/.test(l[1]), JSON.stringify(l));
    else denet(`${ad}: sağlam video her yerde görünür, yanlış uyarı çıkmaz`, l.every(oynar), JSON.stringify(l));
    if (ad === 'bozuk') {
      const git = async sn => { await u.tikla('#sayac'); await u.yaz(sn); await u.tus('Enter'); };
      await u.tikla(/^2Düzelt$/); await git('1'); await bekle(900); await u.js('[...document.querySelectorAll(".videoBos button")].forEach(b => b.click())'); await bekle(1200);
      denet('bozuk: Yeniden göster sağlam yerde görüntüyü geri getirir', oynar(await u.js(HAL)), JSON.stringify(await u.js(HAL)));
      await git('6'); await u.js('[...document.querySelectorAll(".mtKose button")][0].click()'); await u.projede(q => q.izler.some(z => /^İz /.test(z.ad)), 'yeni iz'); await bekle(1700);
      denet('bozuk: o sırada proje değişse de neden yazılır', /Videonun bu bölümü açılamıyor/.test(await u.js(HAL)), JSON.stringify(await u.js(HAL)));
      for (const [width, height] of [[1024, 700], [1366, 768]]) {
        await u.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await bekle(300);
        const tasan = await u.js('(() => { const e = document.querySelector(".video.kucuk .videoBos"), k = e.getBoundingClientRect(); return [...e.children].filter(c => { const r = c.getBoundingClientRect(); return r.top < k.top || r.bottom > k.bottom; }).map(c => c.textContent.slice(0, 20)); })()');
        denet(`bozuk: ${width} pikselde küçük videodaki yazı ve düğme bütün görünür`, !tasan.length, tasan.join(' | '));
      }
    }
    if (ad === 'duz' || ad === 'parcali') {
      const ses = await u.js(`(async () => { const v = document.createElement('video'); v.muted = false; v.src = document.querySelector('video').src; await new Promise(c => { v.onloadeddata = c; v.onerror = c; setTimeout(c, 5000); }); let s; try { s = v.captureStream().getAudioTracks().length; } catch (e) { s = String(e); } const h = await (await fetch(v.src)).arrayBuffer(); return [s, v.readyState, h.byteLength]; })()`);
      denet(`${ad}: ekrana giden videonun sesi yok, boyu aynı`, ses[0] === 0 && ses[1] >= 2 && ses[2] === fs.statSync(path.join(k, `${ad}.mp4`)).size, ses.join());
    }
    if (ad === 'gec') {
      await u.tikla('#sayac'); await u.yaz('0'); await u.tus('Enter'); await bekle(500);
      await u.js('(() => { const e = document.querySelector("video"), f = (_, m) => { __k.push(m.mediaTime); e.requestVideoFrameCallback(f); }; window.__k = []; e.requestVideoFrameCallback(f); })()');
      await u.tus('Space'); await bekle(4500); const z = await u.js('__k'); await u.tus('Space');
      denet('gec: çalarken geç başlayan görüntü ilk karede bekler, başa sarıp durmaz', z.at(-1) > 3.5 && z.every((x, i) => !i || x >= z[i - 1]), `${z.length} kare, ${z.filter((x, i) => i && x < z[i - 1]).length} geri, son ${z.at(-1)}`);
    }
    denet(`${ad}: konsol temiz`, !u.konsol.length, u.konsol.join('\n'));
  } catch (e) { denet(ad, false, `${e.stack}\n${u.cikti.slice(-800)}`); } finally { await u.kapat(); }
}));
await bitir();
