import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { alimSec, klipBol, klipTasi } from '../../src/cekirdek/islemler.ts';
import { bekle, bitir, denet, klasorAc, Uygulama, wavOku, YEREL } from './ana-ortak.mjs';

const yerel = process.argv.includes('--yerel'), k = klasorAc(yerel ? 'kayit-yerel' : 'kayit'), y = a => path.join(k, a), P = path.join(k, 'projeler', 'Bölüm 3');
const ff = (...a) => { const s = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { encoding: 'utf8', windowsHide: true }); if (s.status !== 0) throw new Error(s.stderr); };
ff('-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=25:duration=14', '-f', 'lavfi', '-i', 'sine=frequency=220:sample_rate=48000:duration=14', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', y('film.mp4'));
fs.writeFileSync(y('alt.srt'), '1\r\n00:00:01,000 --> 00:00:02,000\r\nAyşe: Merhaba.\r\n\r\n2\r\n00:00:04,000 --> 00:00:05,500\r\nAli: Selam, nasılsın?\r\n\r\n3\r\n00:00:08,000 --> 00:00:09,000\r\nAyşe: İyiyim.\r\n');
const ortam = { SAHTE_DUYAR: '1', SAHTE_DOKUM: y('dokum.bin'), SAHTE_PID: y('pid.txt'), SAHTE_GEC: y('gec.txt') }, ayar = { ortam, ...(yerel ? { aygit: YEREL } : {}) };
const O = 48000;

let u = await Uygulama.ac(k, ayar);
async function kaydet(r, gs, ms) {
  await u.js('__o = __o.filter(o => o.t !== "kayit"); true');
  await u.cagir('kayitBasla', r.id, Math.max(0, r.giris - O), gs);
  await u.kadar('__o.some(o => o.t === "kayit" && o.durum === "kayitta")');
  await bekle(ms);
  await u.cagir('kayitDur');
  return u.kadar('__o.find(o => o.t === "kayit" && (o.durum === "bitti" || o.durum === "hata"))');
}
const niyet = id => Object.assign({}, ...fs.readFileSync(path.join(P, 'medya', 'kayit', `${id}.niyet.jsonl`), 'utf8').trim().split('\n').map(s => JSON.parse(s.slice(9))));
function bipler(v, oran) { const l = []; const n = oran / 1000; let ses = false; for (let i = 0; i + n < v.length; i += 4) { let c = 0, s = 0; for (let j = 0; j < n * 4 && i + j < v.length; j++) { const f = 2 * Math.PI * j / n; c += v[i + j] * Math.cos(f); s += v[i + j] * Math.sin(f); } const g = Math.hypot(c, s) / (n * 2); if (!ses && g > 0.05) { l.push(i); ses = true; } else if (g < 0.02) ses = false; } return l; }
function bipKaymasi(v, yer) { const b = wavOku(path.join(k, 'veri', 'bip', `bip-${O}.wav`)).v; let en = -Infinity, d = 0; for (let x = -300; x <= 300; x++) { let t = 0; for (let i = 0; i < b.length; i++) t += b[i] * (v[yer + x + i] ?? 0); if (t > en) { en = t; d = x; } } return d; }

try {
  await u.cagir('yeniProje', 'Bölüm 3');
  await u.hazir();
  await u.dosyaEkle('video', y('film.mp4')); await u.dosyaEkle('srt', y('alt.srt'));
  let d = await u.durum(), p = d.proje;
  denet('video, özgün ses ve 3 replik', p.videolar.length === 1 && p.klipler.length === 1 && p.replikler.length === 3 && p.karakterler.length === 2);
  const [r1, r2, r3] = p.replikler;

  let s = await kaydet(r1, 3, 1300);
  p = (await u.durum()).proje;
  const ol = await u.olaylar('kayit');
  denet('geri sayım 3, 2, 1', JSON.stringify(ol.filter(o => o.durum === 'geriSayim').map(o => o.kalanSn)) === '[3,2,1]', s.ileti ?? '');
  let a = p.alimlar[0], m = p.medya.find(x => x.id === a.hamMedya), kl = p.klipler.find(x => x.kaynak.belge === a.belge), n = niyet(m.id);
  const kare = m.ses.ornekSayisi;
  denet('tekrar, klip ve medya var; replik "kaydedildi"', a.replik === r1.id && !!kl && p.replikler[0].durum === 'kaydedildi' && p.izler.find(z => z.id === kl.iz).ad === 'Ayşe');
  denet('klip yeri = duyulan konum', kl.bas - kl.icerikBas === n.duyulan, `duyulan ${n.duyulan}, klip ${kl.bas}`);
  denet('klip replikten 0,5 sn önce başlar', kl.bas === r1.giris - O / 2, String(kl.bas));
  denet('ham dosya salt okunur, günlüğü ve niyeti yanında', (fs.statSync(path.join(P, m.konum.yol)).mode & 0o222) === 0 && fs.existsSync(path.join(P, 'medya', 'kayit', `${m.id}.gunluk.jsonl`)));
  if (!yerel) {
    const w = wavOku(path.join(P, m.konum.yol)), b = bipler(w.kanalAl(0), O).map(i => i + n.duyulan), kay = [2, 1].map(x => bipKaymasi(w.v, r1.giris - x * O - n.duyulan)), beklenen = [3, 2, 1].map(x => r1.giris - x * O);
    denet('kulaktan duyulan bipler doğru yerde kayıtlı', b.length === 3 && b.every((x, i) => Math.abs(x - beklenen[i]) < 60) && kay.every(x => Math.abs(x) <= 1), `ilişkilendirmeyle kayma: ${kay} örnek`);
    denet('kayıt kesintisiz', w.kare === kare);
  } else {
    const v = wavOku(path.join(P, m.konum.yol)).v; let e = 0; for (let i = 1; i < v.length; i++) if (Math.round((v[i] - v[i - 1]) * 8388608) !== 1 && Math.round((v[i] - v[i - 1]) * 8388608) !== -8388607) e++;
    denet('kayıt örneği örneğine kesintisiz', e === 0, `${v.length} örnek, ${e} kopukluk`);
  }
  const t = await u.js(`resona.tepeler(${JSON.stringify(a.belge)}, 0, 0, ${kare}, 100).then(y => y.tamam && y.deger instanceof Float32Array ? Array.from(y.deger) : y)`);
  denet('dalga tepeleri gelir', t.length === 200 && t.some(x => Math.abs(x) > 0.01));

  await u.cagir('geriAl'); p = (await u.durum()).proje;
  denet('geri al: klip kalkar, tekrar ve dosya durur', !p.klipler.some(x => x.kaynak.belge === a.belge) && p.alimlar.length === 1 && fs.existsSync(path.join(P, m.konum.yol)));
  await u.cagir('yinele'); p = (await u.durum()).proje;
  denet('yinele: klip aynı yerde', p.klipler.find(x => x.kaynak.belge === a.belge)?.bas === kl.bas);

  if (yerel) {
    await u.cagir('girisSec', 'dongu', 'sahte');
    s = await kaydet(r2, 3, 500); p = (await u.durum()).proje;
    const da = p.alimlar.at(-1), dm = p.medya.find(x => x.id === da.hamMedya), dn = niyet(dm.id);
    const dv = wavOku(path.join(P, dm.konum.yol)).kanalAl(0), b = bipler(dv, O).map(i => i + dn.duyulan), kay = [3, 2, 1].map(x => bipKaymasi(dv, r2.giris - x * O - dn.duyulan)), beklenen = [3, 2, 1].map(x => r2.giris - x * O);
    denet('yerel aygıt: duyulan bipler çizelgede doğru yerde', b.length === 3 && b.every((x, i) => Math.abs(x - beklenen[i]) < 60) && kay.every(x => Math.abs(x) <= 1), `ilişkilendirmeyle kayma: ${kay} örnek`);
    await u.cagir('geriAl');
    await u.cagir('girisSec', null, 'sahte');
  }
  s = await kaydet(r1, 0, 1400); p = (await u.durum()).proje;
  const k2 = p.klipler.filter(x => p.alimlar.some(z => z.belge === x.kaynak.belge));
  denet('yeniden kayıt: eski klip çıkar, iki tekrar durur', p.alimlar.filter(x => x.replik === r1.id).length === 2 && k2.length === 1 && k2[0].kaynak.belge === p.alimlar.at(-1).belge, s.ileti ?? '');
  await u.cagir('uygula', alimSec(p, r1.id, p.alimlar[0].id)); p = (await u.durum()).proje;
  denet('tekrar seç: ilk tekrar aynı yerine döner', p.klipler.find(x => x.kaynak.belge === a.belge)?.bas === kl.bas);
  s = await kaydet(r2, 3, 500);

  p = (await u.durum()).proje; const once = p.alimlar.length;
  await u.js('__o = __o.filter(o => o.t !== "kayit"); true');
  await u.cagir('kayitBasla', r3.id, r3.giris - O, 3); await bekle(400); await u.cagir('kayitDur');
  const son = await u.kadar('__o.find(o => o.t === "kayit" && o.durum === "bitti")');
  denet('geri sayımda durdurma tekrar eklemez', son.kare === 0 && (await u.durum()).proje.alimlar.length === once);

  p = (await u.durum()).proje; kl = p.klipler.find(x => x.kaynak.belge === a.belge);
  await u.cagir('uygula', klipBol(p, [kl.id], kl.bas + 30000)); p = (await u.durum()).proje;
  await u.cagir('uygula', klipTasi(p, [p.klipler.find(x => x.id === kl.id).id], 4321)); p = (await u.durum()).proje;
  const bas0 = yerel ? 0 : fs.statSync(y('dokum.bin')).size;
  const cikti = y('cikti.wav');
  if (!yerel) {
    await u.js('__o = __o.filter(o => o.t !== "saat"); true');
    await u.cagir('cal', 0); await u.kadar('__o.some(o => o.t === "saat" && o.konum > 480000)', 20000); await u.cagir('dur');
    const sa = (await u.olaylar('saat')).filter(o => o.caliyor), sap = sa.slice(1).map((o, i) => Math.abs((o.konum - sa[i].konum) / 48 - (o.anMs - sa[i].anMs)));
    denet('saat düzgün ilerler', sa.length > 200 && Math.max(...sap) < 3, `${sa.length} olay, en çok ${Math.max(...sap).toFixed(2)} ms sapma`);
    await u.wavAl(32, cikti);
    const w = wavOku(cikti), dk = fs.readFileSync(y('dokum.bin')); let f = 0, sayi = 0, ac = 0;
    for (let i = bas0 - bas0 % 16; i + 16 <= dk.length; i += 16) { const kn = dk.readDoubleLE(i); if (kn < 0) { if (kn < -1e14) ac++; continue; } if (kn >= w.kare) continue; sayi++; if (dk.readFloatLE(i + 8) !== w.v[2 * kn] || dk.readFloatLE(i + 12) !== w.v[2 * kn + 1]) f++; }
    denet('canlı çalınan ile dışa aktarılan örneği örneğine aynı', f === 0 && ac === 0 && sayi > 470000, `${sayi} kare, ${f} fark, ${ac} aç`);
  } else {
    await u.js('__o = __o.filter(o => o.t !== "saat"); true');
    await u.cagir('cal', 0); await u.kadar('__o.some(o => o.t === "saat" && o.konum > 240000)', 20000); await u.cagir('dur');
    await u.wavAl(32, cikti);
    denet('WAV çıktı', wavOku(cikti).kare === 14 * O);
  }
  await u.wavAl(24, y('cikti24.wav'));
  denet('24 bit WAV', wavOku(y('cikti24.wav')).bit === 24);

  await u.cagir('projeKapat');
  const l = await u.k_('sonProjeler');
  denet('son projeler', l.length === 1 && l[0].ad === 'Bölüm 3' && l[0].replik === 3 && l[0].tamam === 2 && l[0].kurtarilan === 0 && path.basename(l[0].yol) === l[0].ad, JSON.stringify(l[0]));
  await u.cagir('projeAc', l[0].kimlik);
  const p2 = (await u.durum()).proje, ayri = Object.keys(p).filter(x => !isDeepStrictEqual(p[x], p2[x]));
  denet('kapat, aç: proje aynı', !ayri.length && Object.keys(p2).length === Object.keys(p).length, ayri.map(x => `${x}: ${JSON.stringify(p[x]).slice(0, 400)} / ${JSON.stringify(p2[x]).slice(0, 400)}`).join('\n'));
  await u.kapat();
  denet('pencere kapanınca program çıkar', u.oldu);

  u = await Uygulama.ac(k, ayar);
  await u.cagir('projeAc', (await u.k_('sonProjeler'))[0].kimlik); await u.hazir();
  await u.cagir('kayitBasla', r3.id, r3.giris - O, 3); await bekle(5200);
  await u.oldur(); await bekle(300);
  u = await Uygulama.ac(k, ayar);
  const l2 = await u.k_('sonProjeler');
  denet('listede 1 kurtarılacak görünür', l2[0].kurtarilan === 1, String(l2[0].kurtarilan));
  await u.cagir('projeAc', l2[0].kimlik);
  d = await u.durum(); const ka = d.proje.alimlar.at(-1), kk = d.proje.klipler.find(x => x.kaynak.belge === ka.belge), km = d.proje.medya.find(x => x.id === ka.hamMedya);
  denet('ana süreç ölünce kayıt kurtarılır ve repliğin yerine konur', d.kurtarilan === 1 && ka.replik === r3.id && ka.etiket === 'Kurtarılan kayıt' && kk?.bas === r3.giris - O / 2 && km.kayit.yarim, `${(km.ses.ornekSayisi / O).toFixed(2)} sn`);
  await u.cagir('projeKapat'); await u.cagir('projeAc', l2[0].kimlik);
  denet('ikinci açılışta yeniden kurtarmaz', (await u.durum()).kurtarilan === 0 && (await u.durum()).proje.alimlar.length === d.proje.alimlar.length);

  await u.hazir();
  const pid = () => yerel ? Number(spawnSync('powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter "Name='resona-aygit.exe' and ParentProcessId=${u.s.pid}").ProcessId`], { encoding: 'utf8', windowsHide: true }).stdout) : Number(fs.readFileSync(y('pid.txt'), 'utf8'));
  await u.js('__o = []; true');
  await u.cagir('kayitBasla', r3.id, r3.giris - O, 0); await bekle(2000);
  process.kill(pid());
  const h = await u.kadar('__o.find(o => o.t === "kayit" && o.durum === "hata")', 20000), d3 = await u.durum();
  denet('aygıt ölünce ses kurtarılır, eski tekrar yerinde kalır', d3.proje.alimlar.length === d.proje.alimlar.length + 1 && d3.proje.klipler.some(x => x.id === kk.id), h.ileti);
  await u.kadar('(() => { const l = __o.filter(o => o.t === "ses"); return l.length > 1 && l.at(-1).ses.hazir; })()');
  await u.cagir('cal', 0); await u.kadar('__o.some(o => o.t === "saat" && o.caliyor && o.konum > 20000)'); await u.cagir('dur');
  denet('aygıt yeniden başlar ve çalar', true);
  const mp = spawnSync('powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter "Name='electron.exe' and ParentProcessId=${u.s.pid}" | Where-Object { $_.CommandLine -match 'node.mojom.NodeService' }).ProcessId`], { encoding: 'utf8', windowsHide: true }).stdout.trim();
  await u.js('__o = []; true');
  process.kill(Number(mp));
  await u.kadar('__o.some(o => o.t === "uyari" && /motoru durdu/.test(o.ileti))'); await bekle(700);
  await u.cagir('cal', 0); await u.kadar('__o.some(o => o.t === "saat" && o.caliyor && o.konum > 20000)'); await u.cagir('dur');
  denet('motor yeniden başlar ve çalar', true);
  if (!yerel) {
    await u.js('__o = []; true'); s = await kaydet(r3, 0, 900); denet('zamanında başlayan kayıtta gecikme uyarısı yok', !(await u.olaylar('uyari')).some(x => /geç başladı/.test(x.ileti)));
    fs.writeFileSync(y('gec.txt'), '1500'); await u.js('__o = []; true'); s = await kaydet(r3, 0, 900); fs.rmSync(y('gec.txt'));
    const g = (await u.olaylar('uyari')).filter(x => /geç başladı/.test(x.ileti)); denet('repliğin başı kaçarsa söylenir', g.length === 1 && /ilk (0,[6-9]|1,[0-2]) sn/.test(g[0].ileti), g.map(x => x.ileti).join(' | '));
  }
  const ham = fs.readdirSync(path.join(P, 'medya', 'kayit')).filter(x => x.endsWith('.wav'));
  denet('hiçbir kayıt dosyası silinmedi', ham.length >= 6, `${ham.length} wav`);
} catch (e) { denet('akış', false, `${e.stack}\n--- ana süreç\n${u.cikti.slice(-3000)}`); } finally { await u.kapat(); }
if (/Yakalanmayan|TypeError|ReferenceError|IPC hatası/.test(u.cikti)) denet('ana süreç günlüğü temiz', false, u.cikti);
bitir();
