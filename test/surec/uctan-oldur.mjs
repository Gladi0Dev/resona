import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, klasorAc, wavOku, YEREL } from './ana-ortak.mjs';
import { filmUret, Kullanici, O, parcalar, satirlar, sayac, sha, srtUret, yuzde } from './kullanici.mjs';

const TEKRAR = Number(process.argv[2] ?? 5), hangileri = process.argv[3] ? [process.argv[3]] : ['arayuz', 'motor', 'ana', 'aygit', 'yazici'];
const kok = klasorAc('oldur'), film = filmUret(kok, { sure: 16, boy: '640x360' }), srt = srtUret(kok, [[4, 9, 'Ayşe: Uzun bir replik.'], [11, 13, 'Ali: Sonraki.']]);
const olur = (f, ad) => { if (!f) throw new Error(ad); };
const yasiyor = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };

{
  const u = await Kullanici.ac(kok, { aygit: YEREL });
  await u.cagir('yeniProje', 'Deneme'); await u.hazir(); await u.dosyaEkle('video', film.mp4); await u.dosyaEkle('srt', srt); await u.kapat();
}
async function dene(kim, no) {
  const k = path.join(kok, `${kim}-${no}`); fs.cpSync(path.join(kok, 'projeler'), path.join(k, 'projeler'), { recursive: true });
  let u = await Kullanici.ac(k, { aygit: YEREL });
  try {
    await u.tikla('.pr'); let p = await u.projede(() => true, 'proje'); await u.hazir(); await bekle(300);
    const r = p.replikler[0], KY = path.join(u.klasoru(), 'medya/kayit'), pid = parcalar(u.s.pid);
    await u.js('__o = __o.filter(o => o.t !== "saat"); true');
    await u.tikla('.kayitD'); await u.kadar('document.querySelector(".kayitYazi b")?.textContent === "KAYIT"', 15000);
    await bekle(500 + Math.random() * 1500);
    const sa = (await u.olaylar('saat')).filter(o => o.caliyor), g0 = fs.readdirSync(KY).find(a => a.endsWith('.gunluk.jsonl')), id = g0.slice(0, 36), basla = satirlar(path.join(KY, g0))[0], duyulan = satirlar(path.join(KY, `${id}.niyet.jsonl`)).find(x => x.tur === 'basladi').duyulan;
    pid.yazici = basla.surec; pid.ana = u.s.pid;
    const hedef = pid[kim]; olur(hedef, `${kim} süreci bulunamadı`);
    const ilk = wavOkuIlk(path.join(KY, `${id}.wav`));
    const sifir = yuzde(sa.slice(5).map(o => o.anMs + (duyulan - o.konum) * 1000 / O - ilk * 1000 / O), 0.5);
    const olum = Date.now(); process.kill(hedef, 'SIGKILL');
    let son, not = '';
    if (kim === 'arayuz' || kim === 'motor' || kim === 'yazici') {
      if (kim === 'arayuz') {
        const s = Date.now(); let geri = false;
        while (!geri && Date.now() - s < 8000) { await bekle(150); geri = await Promise.race([u.js('document.querySelector(".kayitYazi b")?.textContent === "KAYIT"').catch(() => false), bekle(500).then(() => false)]); }
        olur(geri, 'arayüz geri gelince kaydın sürdüğünü göstermiyor'); await bekle(200);
        const refMs = yuzde(sa.slice(5).map(o => o.anMs + (r.giris - o.konum) * 1000 / O), 0.5);
        const yazi = await u.js('document.querySelector(".kayitYazi").textContent'), z = /(\d+):(\d+),(\d)/.exec(yazi), gosterilen = z ? +z[1] * 60 + +z[2] + z[3] / 10 : -1, gecen = (Date.now() - refMs) / 1000;
        olur(Math.abs(gosterilen - gecen) < 0.25, `geri gelen ekranda süre yanlış: ${yazi}, geçen ${gecen.toFixed(1)} sn`); not = `ekran ${Date.now() - s} ms'de geri geldi`;
        await u.js('window.__o = []; resona.dinle(o => { if (o.t !== "olcer" && o.t !== "miksOlcer") __o.push(o); }); true'); await u.cdp('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
      } else await bekle(400);
      await bekle(300 + Math.random() * 500);
      son = Date.now(); await u.tikla('.kayitD');
      const kac = Date.now(); while (!(await u.durum())?.proje.alimlar.length) { olur(Date.now() - kac < 15000, 'tekrar eklenmedi'); await bekle(50); }
      p = await u.p(); olur(!(await u.olaylar('kayit')).some(o => o.durum === 'hata'), 'kayıt hatası bildirildi');
    } else if (kim === 'aygit') {
      son = olum; p = await u.projede(q => q.alimlar.length === 1, 'aygıt ölünce kurtarma'); not = `tekrar ${Date.now() - olum} ms'de geldi`;
      olur((await u.olaylar('kayit')).some(o => o.durum === 'hata' && /kurtarıldı/.test(o.ileti)), 'kullanıcıya söylenmedi');
    } else {
      son = olum; await u.cikis; const artik = [pid.aygit, pid.yazici]; while (artik.some(yasiyor)) { olur(Date.now() - olum < 5000, 'mikrofon açık kaldı'); await bekle(20); }
      not = `mikrofon ${Date.now() - olum} ms'de kapandı`; const h = sha(path.join(KY, `${id}.wav`));
      u = await Kullanici.ac(k, { aygit: YEREL });
      if (process.env.RESIM && !no) { await u.kadar('!!document.querySelector(".acKurtar")'); await u.resim(path.join(process.env.RESIM, '7-kurtarilan.png')); }
      await u.tikla('.acKurtar button'); p = await u.projede(q => q.alimlar.length === 1, 'yeniden açılışta kurtarma');
      await u.kadar('/kurtarıldı/.test(document.body.textContent)'); if (process.env.RESIM && !no) { await bekle(1200); await u.resim(path.join(process.env.RESIM, '8-kurtarilan-proje.png')); } olur((await u.durum()).kurtarilan === 1, 'kurtarılan sayısı');
      olur(sha(path.join(KY, `${id}.wav`)) === h, 'kurtarma asıl dosyayı değiştirdi');
    }
    const a = p.alimlar[0], kl = p.klipler.find(x => x.kaynak.belge === a.belge), m = p.medya.find(x => x.id === a.hamMedya), yol = path.join(u.klasoru(), m.konum.yol), w = wavOku(yol), s = sayac(w.v);
    olur(a.replik === r.id && kl && kl.bas === r.giris - O / 2, `klip yeri ${kl?.bas}`); olur(kl.bas - kl.icerikBas === duyulan, `klip ${kl.bas - kl.icerikBas - duyulan} örnek kaymış`);
    olur(s.kopuk === 0 && s.ilk === ilk, `${s.kopuk} kopuk yer`); olur(sha(yol) === m.sha256, 'SHA tutmuyor');
    const kayip = son - (sifir + (s.ilk + w.kare) * 1000 / O);
    olur(kayip <= 200, `${kayip.toFixed(0)} ms ses eksik`);
    for (const s0 = Date.now(); !(await u.js('resona.sesDurumu()')).hazir;) { olur(Date.now() - s0 < 10000, 'ses hazır olmadı'); await bekle(50); } await u.kadar('!document.querySelector(".kayitD").disabled && !document.querySelector(".kayitYazi")'); if (kim === 'motor') await bekle(600);
    await u.tikla('.replik[data-no="2"]'); const s2 = await u.kaydet(300); olur(s2.alim.replik === p.replikler[1].id && sayac(wavOku(path.join(KY, `${s2.alim.hamMedya}.wav`)).v).kopuk === 0, 'sonraki kayıt');
    return { kayip, sure: w.kare / O, not };
  } catch (e) { throw new Error(`${e.message}\n${u.cikti.slice(-1200)}`, { cause: e }); } finally { if (!u.oldu) { const z = setTimeout(() => u.s.kill(), 15000); await kapatSessiz(u); clearTimeout(z); } }
}
function wavOkuIlk(y) { const b = fs.readFileSync(y), i = b.indexOf('data', 12, 'latin1'); return Math.round(b.readFloatLE(i + 8) * 8388608); }
async function kapatSessiz(u) { const { spawn } = await import('node:child_process'); spawn('taskkill', ['/PID', String(u.s.pid)], { windowsHide: true, stdio: 'ignore' }); await u.cikis; }

const isler = hangileri.flatMap(kim => Array.from({ length: TEKRAR }, (_, no) => [kim, no])), sonuc = Object.fromEntries(hangileri.map(x => [x, []]));
isler.sort((a, b) => a[1] - b[1]);
await Promise.all(Array.from({ length: 2 }, async () => { for (let i; (i = isler.shift());) { try { sonuc[i[0]].push(await dene(...i)); } catch (e) { sonuc[i[0]].push({ hata: `${i[0]}-${i[1]}: ${e.message}` }); } } }));
const AD = { arayuz: 'arayüz', motor: 'motor', ana: 'ana süreç', aygit: 'aygıt süreci', yazici: 'yazıcı' };
for (const [kim, l] of Object.entries(sonuc)) {
  const iyi = l.filter(x => !x.hata), ky = iyi.map(x => x.kayip);
  denet(`${AD[kim]} kayıtta öldü × ${l.length}: ses kaldı, yerine oturdu, sonraki kayıt çalıştı`, iyi.length === l.length && l.length === TEKRAR, iyi.length ? `eksik ses en çok ${Math.max(0, ...ky).toFixed(0)} ms (tek tek: ${ky.map(x => x.toFixed(0)).join(', ')}); ${iyi.map(x => x.not).filter(Boolean).join('; ')}` : '');
  for (const x of l) if (x.hata) console.log(`    ${x.hata.replaceAll('\n', '\n    ')}`);
}
bitir();
