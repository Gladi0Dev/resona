import { bekle, bitir, denet, klasorAc, YEREL } from './ana-ortak.mjs';
import { filmUret, Kullanici, O, srtUret, yuzde } from './kullanici.mjs';

const hizlar = process.argv.length > 2 ? process.argv.slice(2) : ['25', '60000/1001'];
export const OLC = `(() => { window.__v = []; window.__h = []; const v = document.querySelector('video'), an = () => performance.timeOrigin + performance.now(), P = HTMLMediaElement.prototype;
  for (const a of ['playbackRate', 'currentTime']) { const d = Object.getOwnPropertyDescriptor(P, a); Object.defineProperty(v, a, { configurable: true, get() { return d.get.call(this); }, set(x) { __h.push([an(), a, x]); d.set.call(this, x); } }); }
  const f = (_n, m) => { __v.push([performance.timeOrigin + m.expectedDisplayTime, m.mediaTime, m.presentedFrames]); v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); return true; })()`;
export function farklar(kareler, sa, fps) {
  const l = [];
  for (const [t, mt] of kareler) { const i = sa.findLastIndex(o => o.anMs <= t); if (i >= 0 && t - sa[i].anMs < 100) l.push([t - sa[0].anMs, ((sa[i].konum / O + (t - sa[i].anMs) / 1000) - mt) * fps]); }
  return l;
}
export const fpsi = hiz => hiz.includes('/') ? hiz.split('/')[0] / hiz.split('/')[1] : Number(hiz);

if (import.meta.filename === process.argv[1]) {
  await Promise.all(hizlar.map(async hiz => {
    const k = klasorAc('video'), film = filmUret(k, { hiz, sure: 40, boy: '1920x1080' }), srt = srtUret(k, [[2, 3, 'Ayşe: Bir.'], [20, 21, 'Ali: İki.']]), fps = fpsi(hiz), u = await Kullanici.ac(k, { aygit: YEREL });
    try {
      await u.cagir('yeniProje', 'Video'); await u.hazir(); await u.dosyaEkle('video', film.mp4); await u.dosyaEkle('srt', srt); await bekle(800);
      const hepsi = [], baslangic = [];
      await u.js(OLC);
      for (const [ad, sn, git] of [['baştan', 16, () => u.tus('Home')], ['ortadan', 6, () => u.tikla('.replik[data-no="2"]')], ['ortadan', 6, () => u.tikla('.replik[data-no="1"]')]]) {
        await git(); await bekle(600);
        await u.js('__o = __o.filter(o => o.t !== "saat"); __v.length = 0; __h.length = 0; true');
        await u.tikla('[aria-label="Çal"]'); await bekle(sn * 1000); await u.tus('Space'); await bekle(300);
        const sa = (await u.olaylar('saat')).filter(o => o.caliyor), l = farklar(await u.js('__v'), sa, fps), h = await u.js('__h');
        baslangic.push(l.find(([t], i) => t > 0 && l.slice(i, i + 15).every(x => Math.abs(x[1]) <= 1))?.[0] ?? Infinity);
        hepsi.push(...l.filter(([t]) => t > 1000).map(x => x[1]));
        if (process.env.AYRINTI) { const g = Math.max(1, Math.floor(l.length / 60)); console.log(hiz, ad, l.filter((_, i) => i < 20 || i % g === 0).map(x => `${(x[0] / 1000).toFixed(2)}:${x[1].toFixed(2)}`).join(' ')); console.log('  değişim', h.slice(0, 40).map(x => `${((x[0] - sa[0].anMs) / 1000).toFixed(2)} ${x[1] === 'currentTime' ? 'yer' : 'hız'} ${x[2].toFixed(3)}`).join(' | ')); }
      }
      const m = hepsi.map(Math.abs);
      denet(`${hiz} kare/sn: ortanca en çok yarım, %95 en çok 1 kare`, yuzde(m, 0.5) <= 0.5 && yuzde(m, 0.95) <= 1, `${m.length} kare: ortanca ${yuzde(m, 0.5).toFixed(2)}, %95 ${yuzde(m, 0.95).toFixed(2)}, en çok ${Math.max(...m).toFixed(2)} kare; 1 kareye oturma ${baslangic.map(x => Math.round(x)).join(', ')} ms`);
    } catch (e) { denet(hiz, false, e.stack + u.cikti.slice(-1000)); } finally { await u.kapat(); }
  }));
  bitir();
}
