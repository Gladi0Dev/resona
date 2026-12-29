import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, klasorAc, Uygulama, wavOku, YEREL } from './ana-ortak.mjs';

const k = klasorAc('yedek'), O = 48000, P = path.join(k, 'projeler', 'P'), KY = path.join(P, 'medya', 'kayit'), YD = path.join(k, 'veri', 'yedek');
const ac = () => Uygulama.ac(k, { aygit: YEREL });
let u = await ac();
const satir = y => fs.readFileSync(y, 'utf8').trim().split('\n').map(s => JSON.parse(s.slice(9)));
const yedekler = id => { try { return fs.readdirSync(YD).filter(a => a.startsWith(id)); } catch { return []; } };
const basla = async () => { await u.js('__o = __o.filter(o => o.t === "durum" || o.t === "ses"); true'); const once = new Set(fs.readdirSync(KY)); await u.cagir('kayitBasla', null, 5 * O, 0, null); await u.kadar('__o.some(o => o.t === "kayit" && o.durum === "kayitta")'); return fs.readdirSync(KY).find(a => !once.has(a) && a.endsWith('.niyet.jsonl')).slice(0, 36); };
const bitti = () => u.kadar('__o.find(o => o.t === "kayit" && (o.durum === "bitti" || o.durum === "hata"))', 40000);
const S = x => Math.round(x * 8388608), kopuk = v => { let n = 0; for (let i = 1; i < v.length; i++) { const f = S(v[i]) - S(v[i - 1]); if (f !== 1 && f !== 1 - 8388608) n++; } return n; };
const son = async () => { const p = (await u.durum()).proje, a = p.alimlar.at(-1), m = p.medya.find(x => x.id === a.hamMedya); return { p, a, m, kl: p.klipler.find(x => x.kaynak.belge === a.belge), v: wavOku(path.join(P, m.konum.yol)).v }; };
const canli = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
const yazici = id => satir(path.join(KY, `${id}.gunluk.jsonl`))[0].surec;
const muhurlensin = async id => { for (let i = 0; i < 200; i++) { try { if (satir(path.join(KY, `${id}.gunluk.jsonl`)).some(x => x.tur === 'bitti')) return true; } catch { } await bekle(50); } return false; };

try {
  await u.cagir('yeniProje', 'P'); await u.hazir();
  let id = await basla(); await bekle(1200);
  const surerken = yedekler(id), boy = surerken.filter(a => a.endsWith('.wav')).map(a => fs.statSync(path.join(YD, a)).size)[0] ?? 0;
  await u.cagir('kayitDur'); let b = await bitti(), r = await son();
  denet('B18: kayıt sürerken ikinci kopya yazılır', surerken.some(a => a.endsWith('.kopya.wav')) && boy > O, `${surerken.length} dosya, ${boy} bayt`);
  denet('B18: kayıt doğrulanınca yalnız kendi kopyası silinir, asıl durur', b.durum === 'bitti' && !yedekler(id).length && r.m.konum.yol.endsWith(`${id}.wav`) && kopuk(r.v) === 0, `${r.v.length} örnek ${b.ileti ?? ''}`);

  const kayan = [];
  for (const sn of [20, 5, 12, 20, 5]) { await u.js('__o = __o.filter(o => o.t === "durum" || o.t === "ses"); true'); await u.cagir('kayitBasla', null, sn * O, 0, null); await bekle(700); await u.cagir('kayitDur'); await bitti(); const f = ((await u.olaylar('kayit')).find(o => o.bas !== undefined).bas - sn * O) / 48; if (f < -320 || f > 400) kayan.push(`${sn}: ${f} ms`); const z = (await son()).kl; if (Math.abs(z.bas - Math.max(sn * O, sn * O + f * 48)) > 2) kayan.push(`klip ${z.bas / O}`); }
  denet('hemen ardından alınan kayıtlar kendi yerine konur', !kayan.length, kayan.join());

  id = await basla();
  for (let i = 1; i < 50; i++) fs.writeFileSync(path.join(KY, `${id}.birlesik${i > 1 ? i : ''}.wav`), '');
  await bekle(1500); process.kill(yazici(id), 'SIGKILL'); await bekle(1800); await u.cagir('kayitDur'); b = await bitti(); r = await son();
  const duyulan = satir(path.join(KY, `${id}.niyet.jsonl`)).find(x => x.tur === 'basladi').duyulan, ilk = S(wavOku(path.join(KY, `${id}.wav`)).v[0]);
  const kayma = (r.kl.bas - r.kl.icerikBas) - (duyulan + S(r.v[0]) - ilk), eksik = r.m.kayit.bosluklar.reduce((n, x) => n + x.boy, 0);
  denet('B05: parçalar birleşir, ses yerinden oynamaz, baştaki parça kaybolmaz', kayma === 0 && S(r.v[0]) === ilk && r.v.length > 3 * O && kopuk(r.v) <= r.m.kayit.bosluklar.length * 2, `${(r.v.length / O).toFixed(2)} sn, kayma ${kayma} örnek, eksik ${eksik} örnek; ${r.m.konum.yol.includes(id) ? 'yazıcı birleştirdi' : 'ana süreç birleştirdi'}; ${b.ileti ?? ''}`);
  await u.cagir('projeKapat'); await u.cagir('projeAc', (await u.k_('sonProjeler'))[0].kimlik); await u.hazir();
  denet('ertesi açılışta aynı kayıt bir daha kurtarılmaz', (await u.durum()).kurtarilan === 0);

  id = await basla(); await bekle(1500); const y = yazici(id); await u.oldur();
  denet('program ölünce yazıcı dosyayı mühürler', await muhurlensin(id)); for (let i = 0; i < 100 && canli(y); i++) await bekle(50);
  const asil = path.join(KY, `${id}.wav`); fs.chmodSync(asil, 0o666); { const f = fs.openSync(asil, 'r+'); fs.writeSync(f, Buffer.alloc(4000, 7), 0, 4000, 40000); fs.closeSync(f); }
  u = await ac(); await u.cagir('projeAc', (await u.k_('sonProjeler'))[0].kimlik); r = await son();
  if (process.env.AYRINTI) console.log(u.cikti, (await u.olaylar('uyari')).map(o => o.ileti));
  denet('B18: asıl dosya bozulunca tekrar ikinci kopyadan kurtarılır', (await u.durum()).kurtarilan === 1 && r.a.etiket === 'Kurtarılan kayıt' && kopuk(r.v) === 0 && r.v.length > 1.4 * O, `${(r.v.length / O).toFixed(2)} sn, ${kopuk(r.v)} kopukluk`);
  denet('B18: tek sağlam nüsha silinmez', yedekler(id).some(a => a.endsWith('.kopya.wav')), yedekler(id).join());

  await u.hazir(); id = await basla(); await bekle(700); process.kill(yazici(id), 'SIGKILL'); await bekle(1500); await u.oldur(); await bekle(2500);
  const once = r.p.alimlar.length; u = await ac(); await u.cagir('projeAc', (await u.k_('sonProjeler'))[0].kimlik); r = await son();
  denet('B60: iki parçalı yarım kayıt tek tekrar olur', r.p.alimlar.length === once + 1 && r.v.length > 1.9 * O && !!r.kl, `${r.p.alimlar.length - once} tekrar, ${(r.v.length / O).toFixed(2)} sn, boşluk ${JSON.stringify(r.m.kayit.bosluklar)}`);

  await u.hazir(); const nAlim = r.p.alimlar.length; await u.cagir('kayitBasla', null, 5 * O, 3, null); await bekle(1200); await u.oldur(); await bekle(2500);
  u = await ac(); await u.cagir('projeAc', (await u.k_('sonProjeler'))[0].kimlik);
  denet('B14: geri sayımda program ölünce tekrar eklenmez, söylenir', (await u.durum()).proje.alimlar.length === nAlim && (await u.durum()).kurtarilan === 0 && (await u.olaylar('uyari')).some(o => /yerine gelmeden/.test(o.ileti)));
  await u.cagir('projeKapat'); await u.cagir('projeAc', (await u.k_('sonProjeler'))[0].kimlik); await u.hazir();

  fs.writeFileSync(path.join(k, 'a.srt'), '1\r\n00:00:12,000 --> 00:00:12,500\r\nAyşe: Bir.\r\n\r\n2\r\n00:00:13,500 --> 00:00:14,000\r\nAyşe: İki.\r\n');
  await u.dosyaEkle('srt', path.join(k, 'a.srt')); const [ra, rb] = (await u.durum()).proje.replikler.filter(x => x.metin);
  const al = async (x, ms) => { await u.js('__o = __o.filter(o => o.t === "durum" || o.t === "ses"); true'); await u.cagir('kayitBasla', x.id, x.giris, 0, null); await bekle(ms); await u.cagir('kayitDur'); await bitti(); return son(); };
  const ib = (await al(rb, 1500)).kl, ia = await al(ra, 3500), uy = (await u.olaylar('uyari')).map(o => o.ileti).join(' ');
  denet('B04, B09: uzun tekrar sonraki repliğin başında biter ve söylenir, kaydın tamamı durur', ia.kl.iz === ib.iz && ia.kl.bas + ia.kl.uzunluk <= rb.giris && /erken bitirildi/.test(uy) && ia.v.length > 2.5 * O, `klip sonu ${(ia.kl.bas + ia.kl.uzunluk) / O}, sonraki replik ${rb.giris / O} sn; ${uy}${process.env.AYRINTI ? JSON.stringify([ra, rb, ia.a, ia.kl, ib, ia.p.izler.map(z => [z.id, z.ad]), await u.olaylar('kayit').then(l => l.filter(o => o.durum !== 'kayitta'))]) : ''}`);

  await u.hazir(); await u.cagir('projeKapat'); fs.renameSync(YD, `${YD}-eski`); fs.writeFileSync(YD, ''); await u.cagir('projeAc', (await u.k_('sonProjeler'))[0].kimlik); await u.hazir();
  id = await basla(); await bekle(700); await u.cagir('kayitDur'); b = await bitti();
  denet('B18: yedek yazılamıyorsa kayıt yine yapılır ve söylenir', b.durum === 'bitti' && b.kare > 0 && (await u.olaylar('uyari')).some(o => /İkinci kopya/.test(o.ileti)));
} catch (e) { denet('akış', false, `${e.stack}\n--- ana süreç\n${u.cikti.slice(-3000)}`); } finally { await u.kapat(); }
if (/Yakalanmayan|TypeError|ReferenceError|IPC hatası/.test(u.cikti)) denet('ana süreç günlüğü temiz', false, u.cikti.slice(-3000));
bitir();
