import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { bekle, bitir, denet, klasorAc, wavOku, YEREL } from './ana-ortak.mjs';
import { filmUret, kayma, Kullanici, O, satirlar, sayac, sha, srtUret, yuzde } from './kullanici.mjs';

const hiz = process.argv[2] ?? '25', fps = hiz.includes('/') ? hiz.split('/')[0] / hiz.split('/')[1] : Number(hiz);
const k = klasorAc('uctan'), film = filmUret(k, { hiz });
const srt = srtUret(k, [[1, 2.6, 'Ayşe: Geldin demek. Seni bekliyordum.'], [5, 6.4, 'Ali: Yol uzundu, kar bastırdı.'], [9, 10.5, 'Ayşe: Otur, çay koyayım.'], [12.5, 14, 'Ali: Önce şu mektubu oku.']]);
const pencere = { en: Number(process.env.EN ?? 1920), boy: Number(process.env.BOY ?? 1080) }, ek = pencere.en === 1920 ? '' : `-${pencere.en}`;
const resim = ad => process.env.RESIM ? u.resim(path.join(process.env.RESIM, `${ad}${ek}.png`)) : null;
const hepsi = kl => fs.readdirSync(path.join(kl, 'medya'), { recursive: true, withFileTypes: true }).filter(e => e.isFile() && !e.name.endsWith('.jsonl')).map(e => path.join(e.parentPath, e.name));
const ozetler = new Map(), ozetle = kl => { for (const d of hepsi(kl)) if (!ozetler.has(d)) ozetler.set(d, sha(d)); };

let u = await Kullanici.ac(k, { aygit: YEREL, ...pencere });
try {
  await u.tikla('.acAd input'); await u.tus('ctrl+a'); await u.yaz('Uçtan uca');
  await resim('1-acilis');
  u.sec(film.mp4); await u.tikla(/^Video seç$/);
  await u.projede(p => p.videolar.length === 1 && p.klipler.length === 1, 'video');
  u.sec(srt); await u.tikla(/^SRT ekle$/);
  let p = await u.projede(q => q.replikler.length === 4, 'replikler');
  const K = u.klasoru(), [r1, r2, r3, r4] = p.replikler;
  denet('video, özgün ses izi, 4 replik, 2 karakter', p.karakterler.length === 2 && p.izler[0].ad === 'Özgün ses', `${path.basename(K)}`);
  await u.hazir(); ozetle(K);
  const saatler = [];
  const kayit = async (ms, ne) => { await u.js('__o = __o.filter(o => o.t === "durum" || o.t === "ses"); true'); const s = await u.kaydet(ms, ne); saatler.push([s.alim.hamMedya, (await u.olaylar('saat')).filter(o => o.caliyor)]); ozetle(K); return s; };

  let s;
  s = await kayit(1700, { dur: async () => { await resim('2-kayit'); await u.tus('Space'); } });
  const a1 = s.alim; p = s.p;
  denet('kayıt 1 repliğe oturdu', a1.replik === r1.id && p.klipler.some(x => x.kaynak.belge === a1.belge && x.bas === r1.giris - O / 2));
  await u.js('__o = __o.filter(o => o.t !== "saat"); true');
  await u.tikla('[aria-label="Tekrar 1: dinle"]');
  await u.kadar(`__o.some(o => o.t === "saat" && o.caliyor && o.konum > ${r1.giris + O / 2})`); 
  await u.kadar('__o.some(o => o.t === "saat" && !o.caliyor)'); denet('dinle: çaldı ve replik bitince durdu', true);
  s = await kayit(1200, { basla: () => u.tikla(/^Yeniden kaydet$/) }); p = s.p;
  denet('yeniden kaydet: iki tekrar, çizelgede ikincisi', p.alimlar.length === 2 && p.klipler.filter(x => x.kaynak.belge === s.alim.belge).length === 1 && !p.klipler.some(x => x.kaynak.belge === a1.belge));
  await u.tikla(/^Kullan$/); p = await u.projede(q => q.klipler.some(x => x.kaynak.belge === a1.belge), 'tekrar seçme');
  denet('tekrar seç: ilk tekrar çizelgede, ikincisi listede', p.alimlar.length === 2 && !p.klipler.some(x => x.kaynak.belge === s.alim.belge));
  for (const r of [r2, r3]) { await u.tus('ArrowDown'); s = await kayit(900, { basla: () => u.tus('shift+Space'), dur: () => u.tus('Space') }); denet(`replik ${r.no} klavyeyle kaydedildi`, s.alim.replik === r.id); }

  { const n = (await u.p()).alimlar.length; await u.tikla('.kayitD'); await u.kadar('!!document.querySelector(".geriSayim")'); await bekle(700); await resim('9-geri-sayim'); await u.tikla(/^Vazgeç/); await u.kadar('!document.querySelector(".kayitYazi")'); denet('geri sayımda vazgeçince tekrar eklenmez', (await u.p()).alimlar.length === n); ozetle(K); }

  const giris0 = [];
  p = await u.p();
  for (const [id, sa] of saatler) {
    const n = satirlar(path.join(K, 'medya/kayit', `${id}.niyet.jsonl`)).find(x => x.tur === 'basladi'), al = p.alimlar.find(x => x.hamMedya === id), kl = p.klipler.find(x => x.kaynak.belge === al.belge), w = wavOku(path.join(K, 'medya/kayit', `${id}.wav`)), sy = sayac(w.v);
    denet(`tekrar: kesintisiz${kl ? ', klip = duyulan konum' : ''}`, sy.kopuk === 0 && (!kl || kl.bas - kl.icerikBas === n.duyulan), `${w.kare} kare, ${sy.kopuk} kopuk`);
    for (const o of sa.slice(5)) giris0.push(o.anMs + (n.duyulan - o.konum) * 1000 / O - sy.ilk * 1000 / O);
  }
  const orta = yuzde(giris0, 0.5), sap = giris0.map(x => Math.abs(x - orta) * O / 1000);
  denet('klip yeri, sayaçla: tekrarlar arası fark', yuzde(sap, 0.95) < 48, `${saatler.length} tekrar, ${sap.length} ölçüm: ortanca ${yuzde(sap, 0.5).toFixed(1)}, %95 ${yuzde(sap, 0.95).toFixed(1)}, en çok ${Math.max(...sap).toFixed(1)} örnek`);

  await u.tikla('.giris select'); await u.js('document.querySelector(".giris select").focus()'); await u.tus('ArrowDown'); await u.tus('Enter');
  await u.kadar('__o.filter(o => o.t === "ses").at(-1)?.ses.giris === "dongu" && __o.filter(o => o.t === "ses").at(-1).ses.hazir');
  await u.tus('Escape');
  await u.js('document.activeElement?.blur()');
  const ozgun = p.medya.find(m => m.tur === 'acilmis'), oz = wavOku(path.join(K, ozgun.konum.yol)).kanalAl(0), kaymalar = [];
  const titreme = async () => {
    const y = await u.js(`(async () => { let once = null, son = 0, bakilan = 0, oynayan = 0, enCok = 0; for (let i = 0; i < 16; i++) {
      const c = document.querySelector('.ssYakin canvas:nth-of-type(2)'), w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data;
      for (let x = 0; once && x < son; x++) { let f = 0, dolu = 0; for (let y = 0; y < h; y++) for (let k = 0, q = (y * w + x) * 4; k < 4; k++) { f = Math.max(f, Math.abs(d[q + k] - once[q + k])); dolu |= d[q + k]; } if (dolu) bakilan++; if (f) oynayan++; enCok = Math.max(enCok, f); }
      once = i < 3 ? null : d; son = 0; for (let x = w - 1; x > 0 && !son; x--) for (let y = 0; y < h; y++) if (d[(y * w + x) * 4 + 3]) { son = x - 3; break; }
      await new Promise(r => setTimeout(r, 60)); } return { bakilan, oynayan, enCok }; })()`);
    denet('kayıtta canlı dalga titremez: çizilmiş sütun değişmez', y.bakilan > 500 && y.oynayan === 0, `${y.bakilan} sütun karşılaştırıldı, ${y.oynayan} oynadı, en büyük renk farkı ${y.enCok}/255`); await u.tikla('.kayitD'); };
  for (let i = 0; i < 3; i++) {
    if (!i) await u.tikla('.replik[data-no="4"]');
    s = await kayit(1500, i ? {} : { dur: titreme }); const kl = s.p.klipler.find(x => x.kaynak.belge === s.alim.belge), m = s.p.medya.find(x => x.id === s.alim.hamMedya), w = wavOku(path.join(K, m.konum.yol)).kanalAl(0), yer = film.bipler[3] * O;
    const x = kayma(w, yer - (kl.bas - kl.icerikBas), oz, yer); kaymalar.push(x); }
  denet('klip yeri, duyulan sesle: kayıttaki bip özgün sesin üstünde', kaymalar.every(x => Math.abs(x.kayma) <= 1 && x.guc > 0.9), kaymalar.map(x => `${x.kayma} örnek (benzerlik ${x.guc.toFixed(3)})`).join(', '));

  await u.tikla(/^2Düzelt$/); let c = await u.cizelge(); p = await u.p();
  let kl = p.klipler.find(x => x.kaynak.belge === a1.belge);
  await u.tiklaYer(c.x(kl.bas + kl.uzunluk / 2), c.y(kl)); await u.tiklaYer(c.x(kl.bas + kl.uzunluk / 3), c.cetvel);
  await u.tikla(/^İmleçten böl$/);
  p = await u.projede(q => q.klipler.length === p.klipler.length + 1, 'bölme');
  const iki = p.klipler.filter(x => x.kaynak.belge === a1.belge).sort((a, b) => a.bas - b.bas);
  denet('böl: iki klip, arada boşluk ve kayma yok', iki.length === 2 && iki[0].bas + iki[0].uzunluk === iki[1].bas && iki[1].icerikBas - iki[0].icerikBas === iki[0].uzunluk && iki[0].uzunluk + iki[1].uzunluk === kl.uzunluk);
  await u.tus('Escape'); c = await u.cizelge();
  const bolunmus = p, b2 = iki[1], x0 = c.x(b2.bas + b2.uzunluk / 2), fark = 1.13 * O;
  await u.surukle(x0, c.y(b2), x0 + fark / c.sik, c.y(b2), 12, 2);
  p = await u.projede(q => q.klipler.find(x => x.id === b2.id).bas !== b2.bas, 'taşıma');
  const tas = p.klipler.find(x => x.id === b2.id);
  denet('taşı: fare kadar gitti, içeriği aynı', Math.abs(tas.bas - b2.bas - fark) <= 2 * c.sik && tas.icerikBas === b2.icerikBas && tas.uzunluk === b2.uzunluk, `${((tas.bas - b2.bas - fark) / c.sik).toFixed(2)} piksel fark`);
  const tasinmis = p; await resim('3-duzelt');
  await u.tus('Delete'); p = await u.projede(q => !q.klipler.some(x => x.id === b2.id), 'silme'); denet('sil: yalnız seçili klip gitti', p.klipler.length === tasinmis.klipler.length - 1);
  await u.tus('ctrl+z'); p = await u.projede(q => q.klipler.some(x => x.id === b2.id), 'geri al'); denet('geri al (Ctrl+Z): silinen klip aynen geldi', isDeepStrictEqual(p.klipler, tasinmis.klipler));
  await u.tikla(/^Geri al$/); p = await u.projede(q => q.klipler.find(x => x.id === b2.id)?.bas === b2.bas, 'geri al'); denet('geri al (düğme): taşıma geri alındı', isDeepStrictEqual(p.klipler, bolunmus.klipler));
  await u.tikla(/^Yinele$/); p = await u.projede(q => q.klipler.find(x => x.id === b2.id)?.bas === tas.bas, 'yinele'); denet('yinele', isDeepStrictEqual(p.klipler, tasinmis.klipler));

  const temel = p.klipler, temelIz = p.izler, geri = async ad => { await u.tus('ctrl+z'); p = await u.projede(q => isDeepStrictEqual(q.klipler, temel) && isDeepStrictEqual(q.izler, temelIz), `${ad} geri al`); };
  c = await u.cizelge(); kl = p.klipler.find(x => p.replikler.find(r => r.id === r3.id) && p.alimlar.find(a => a.replik === r3.id)?.belge === x.kaynak.belge);
  await u.tiklaYer(c.x(kl.bas + kl.uzunluk / 2), c.y(kl)); await u.surukle(c.x(kl.bas) + 3, c.y(kl), c.x(kl.bas + 0.4 * O) + 3, c.y(kl), 10, 2);
  p = await u.projede(q => q.klipler.find(x => x.id === kl.id).bas !== kl.bas, 'kırpma'); let y = p.klipler.find(x => x.id === kl.id);
  denet('kırp: baş kısaldı, kalan ses yerinde', y.bas - kl.bas === y.icerikBas - kl.icerikBas && y.bas + y.uzunluk === kl.bas + kl.uzunluk && Math.abs(y.bas - kl.bas - 0.4 * O) <= 2 * c.sik); await geri('kırpma');
  await u.surukle(c.x(kl.bas + kl.uzunluk / 2), c.y(kl), c.x(kl.bas + kl.uzunluk / 2), c.y(kl) + 88); p = await u.projede(q => q.klipler.find(x => x.id === kl.id).iz !== kl.iz, 'başka iz'); y = p.klipler.find(x => x.id === kl.id);
  denet('başka ize taşı: zamanı aynı', y.bas === kl.bas && p.izler.find(z => z.id === y.iz).ad === 'Ali'); await geri('başka iz');
  { const n = await u.nokta('[aria-label="Ali ses düzeyi"]'); await u.tiklaYer(n.x - 20, n.y); p = await u.projede(q => q.izler.find(z => z.ad === 'Ali').kazanc !== 0, 'düzey'); denet('iz düzeyi değişti', p.izler.find(z => z.ad === 'Ali').kazanc < 0, `${p.izler.find(z => z.ad === 'Ali').kazanc} dB`); await u.js('document.activeElement?.blur()'); await geri('düzey'); }
  for (const [ad, sinif] of [['sustur', 'm'], ['solo', 's']]) { await u.tikla(`.izB:nth-of-type(2) .harf.${sinif}`); p = await u.projede(q => q.izler[1][ad], ad); denet(`${ad}: yalnız o iz`, p.izler.filter(z => z[ad]).length === 1); await geri(ad); }

  await u.tikla(/^1Kayıt yap$/); await u.tus('Home');
  await u.js(`(() => { window.__o = __o.filter(o => o.t !== 'saat'); window.__v = []; const v = document.querySelector('video'), f = (_n, m) => { __v.push([performance.timeOrigin + m.expectedDisplayTime, m.mediaTime, m.presentedFrames]); v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); return true; })()`);
  await u.tikla('[aria-label="Çal"]'); await u.kadar(`__o.some(o => o.t === "saat" && o.konum > ${14.5 * O})`, 30000); await u.tus('Space');
  const kareler = await u.js('__v'), sa = (await u.olaylar('saat')).filter(o => o.caliyor), farklar = [];
  for (const [t, mt] of kareler) { const i = sa.findLastIndex(o => o.anMs <= t); if (i < 0 || t - sa[i].anMs > 100 || t - sa[0].anMs < 1000) continue; farklar.push(((sa[i].konum / O + (t - sa[i].anMs) / 1000) - mt) * fps); }
  const mut = farklar.map(Math.abs);
  if (process.env.FARK) fs.writeFileSync(process.env.FARK, JSON.stringify({ kareler, sa }));
  denet(`video-ses farkı (${hiz} kare/sn)`, yuzde(mut, 0.5) <= 0.5 && yuzde(mut, 0.95) <= 1, `${mut.length} kare: ortanca ${yuzde(mut, 0.5).toFixed(2)}, %95 ${yuzde(mut, 0.95).toFixed(2)} kare; işaretli %5 / ortanca / %95: ${[0.05, 0.5, 0.95].map(y => yuzde(farklar, y).toFixed(2)).join(' / ')}; gösterilen ${kareler.at(-1)[2] - kareler[0][2] + 1} / beklenen ${Math.round((kareler.at(-1)[1] - kareler[0][1]) * fps) + 1}`);

  const cikti = path.join(k, 'cikti.wav'); fs.writeFileSync(u.kaydetKancasi, cikti);
  await u.tikla(/^4Dışa aktar$/); await bekle(150); await resim('4-disa-aktar');
  await u.tikla('dialog .yan [value="wav"]'); await u.tikla(/^WAV al$/); await u.kadar('/hazır/.test(document.querySelector(".sonuc.iyi")?.textContent ?? "")', 60000); await resim('5-wav-hazir');
  await u.tikla('dialog [aria-label="Kapat"]');
  const w = wavOku(cikti), ref = wavOku(film.wav).v, sol = w.kanalAl(0), bw = film.bipler.map(b => kayma(sol, b * O, ref, b * O));
  denet('WAV: 24 bit, stereo, video boyunda', w.bit === 24 && w.kanal === 2 && w.oran === O && Math.abs(w.kare - 16 * O) <= O / fps, `${(w.kare / O).toFixed(3)} sn`);
  denet('WAV: özgün sesteki bipler yerinde', bw.every(x => Math.abs(x.kayma) <= 1), bw.map(x => x.kayma).join(', ') + ' örnek (ffmpeg\'in kaynak sesine göre)');
  denet('arayüz konsolunda hata yok', !u.konsol.length, u.konsol.join('\n')); let konsol = u.konsol.length;

  p = await u.p(); await u.kapat();
  denet('ana süreç günlüğü temiz', !/Yakalanmayan|TypeError|ReferenceError|IPC hatası|yetişe?medi/.test(u.cikti), u.cikti.split('\n').filter(x => /hata|Error|yetiş/i.test(x)).slice(0, 8).join('\n'));
  u = await Kullanici.ac(k, { aygit: YEREL, ...pencere }); await u.kadar('!!document.querySelector(".pr")'); await resim('6-acilis-dolu');
  await u.tikla('.pr'); const p2 = await u.projede(() => true, 'proje açılması'); await u.hazir();
  const ayri = Object.keys(p).filter(x => !isDeepStrictEqual(p[x], p2[x]));
  denet('kapat, aç: proje aynı', !ayri.length, ayri.join()); denet('kapat, aç: geri alma sürüyor', !!(await u.durum()).geriAd, (await u.durum()).geriAd);
  await bekle(500); konsol += u.konsol.length; denet('yeniden açılışta konsol hatası yok', konsol === 0, u.konsol.join('\n'));
  const once = ozetler.size; const bozuk = [...ozetler].filter(([d, h]) => !fs.existsSync(d) || sha(d) !== h); ozetle(K);
  denet('ham dosyaların SHA-256\'sı bütün akış sonunda aynı', !bozuk.length && ozetler.size === once, `${once} dosya`);
} catch (e) { denet('akış', false, `${e.stack}\n--- ana süreç\n${u.cikti.slice(-2500)}\n--- konsol\n${u.konsol.join('\n')}`); if (!u.oldu) await u.resim(path.join(k, 'hata.png')).catch(() => {}); console.log(k); } finally { await u.kapat(); }
bitir();
