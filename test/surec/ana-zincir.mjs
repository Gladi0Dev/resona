import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, klasorAc, PAKET, Uygulama, wavOku, YEREL } from './ana-ortak.mjs';
import { ornekKodla, wavBasligiYaz } from '../../src/cekirdek/wav.ts';

const SN = Number(process.env.ZINCIR_SN ?? 32), IZ = 25, AGIR = process.env.AGIR === '1', k = klasorAc('zincir'), O = 48000, sha = y => createHash('sha256').update(fs.readFileSync(y)).digest('hex');
const ef = (tur, param = {}) => ({ id: randomUUID(), tur, surum: 1, acik: true, karisim: 1, konum: 'faderOnce', param });
const zincir = i => [ef('gurultu-kapisi', { esik: -55 }), ef('klasik-suzgec', { yon: 1, frekans: 80 }), ...(AGIR || i % 5 === 0 ? [ef('grafik-eq')] : []), ef('kompresor', { esik: -26 }), ...(AGIR || i % 8 === 0 ? [ef('yanki', { islak: -14 })] : []), ef('limiter', { esik: -3, tavan: -3, diz: 0 })];
for (let t = 0; t < 4; t++) {
  let s = t + 1; const n = O * SN, v = Float32Array.from({ length: n }, (_, i) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return 0.16 * Math.max(0, Math.sin(i * 0.00031 + t)) * Math.sin(i * 0.02 * (1 + t / 5)) + (s / 2 ** 31 - 0.5) * 0.004; }), b = new Uint8Array(n * 3);
  ornekKodla(v, 's24', b); fs.writeFileSync(path.join(k, `k${t}.wav`), Buffer.concat([wavBasligiYaz({ oran: O, kanal: 1, kare: n, depo: 's24' }), b]));
}
const electronlar = pid => JSON.parse(spawnSync('powershell', ['-NoProfile', '-Command', `@(Get-CimInstance Win32_Process -Filter "Name='${path.basename(PAKET ?? 'electron.exe')}' and ParentProcessId=${pid}" | Where-Object { $_.CommandLine -match 'node.mojom.NodeService' } | ForEach-Object { $g = Get-Process -Id $_.ProcessId; @{ pid = $_.ProcessId; cpu = $g.TotalProcessorTime.TotalSeconds; mb = [int]($g.WorkingSet64 / 1MB); oncelik = "$($g.PriorityClass)" } }) | ConvertTo-Json -Compress`], { encoding: 'utf8', windowsHide: true }).stdout || '[]');
const motor = pid => [electronlar(pid)].flat().find(x => x.oncelik === 'High');
const alan = (tablo, id, ad, deger, geri) => ({ ad: 'Sınama', ileri: [{ tablo, id, alan: ad, deger }], geri: [{ tablo, id, alan: ad, deger: geri }] });
const aclik = c => c.split('\n').filter(s => /yetişmedi|yetişemedi/.test(s)).join(' ');

const u = await Uygulama.ac(k, { aygit: YEREL });
try {
  await u.cagir('yeniProje', 'Zincir'); await u.hazir();
  for (let i = 0; i < IZ; i++) { const y = path.join(k, `iz ${i}.wav`); fs.linkSync(path.join(k, `k${i % 4}.wav`), y); await u.dosyaEkle('ses', y); }
  let p = (await u.durum()).proje;
  const izler = [...new Set(p.klipler.map(x => x.iz))], ham = p.medya.map(m => path.join(k, 'projeler', 'Zincir', m.konum.yol)), once = ham.map(sha);
  await u.wavAl(32, path.join(k, 'ham.wav'));
  for (const [i, id] of izler.entries()) await u.cagir('uygula', alan('izler', id, 'efektler', zincir(i), []));
  await u.cagir('uygula', alan('master', p.master.id, 'efektler', [ef('limiter', { esik: -1, tavan: -1, diz: 0, 'on-bakis': 5 })], []));
  p = (await u.durum()).proje;
  denet('25 izde zincir', izler.length === IZ && p.izler.filter(z => z.efektler.length).length === IZ);
  await u.js('__o = []; true');
  await u.cagir('cal', 0); await u.kadar('__o.some(o => o.t === "saat" && o.konum > 1000)');
  const a = motor(u.s.pid), t0 = Date.now(), iz = i => p.izler.find(z => z.id === izler[i]);
  const degis = [
    () => alan('izler', izler[1], 'kazanc', -6, iz(1).kazanc), () => alan('izler', izler[2], 'sustur', true, false),
    () => alan('izler', izler[3], 'efektler', iz(3).efektler.map(x => x.tur === 'kompresor' ? { ...x, param: { esik: -40 } } : x), iz(3).efektler),
    () => alan('klipler', p.klipler.find(x => x.iz === izler[4]).id, 'kazanc', -9, 0), () => alan('izler', izler[2], 'sustur', false, true),
    () => alan('izler', izler[5], 'efektler', [], iz(5).efektler), () => alan('izler', izler[8], 'sustur', true, false), () => alan('izler', izler[8], 'sustur', false, true),
    () => alan('izler', izler[5], 'efektler', iz(5).efektler, []),
  ];
  for (const f of degis) { await bekle((SN - 4) * 1000 / degis.length); await u.cagir('uygula', f()); }
  const b = motor(u.s.pid), gecen = (Date.now() - t0) / 1000;
  await u.kadar('__o.some(o => o.t === "saat" && !o.caliyor)', 40000);
  denet(`${SN} sn çaldı, 9 değişiklik yapıldı, hiç kare aç kalmadı`, (await u.olaylar('saat')).at(-1).konum >= O * SN - 4000 && !aclik(u.cikti), aclik(u.cikti) || '0 kare');
  denet('motor yükü', (b.cpu - a.cpu) / gecen < 0.85, `bir çekirdeğin %${(100 * (b.cpu - a.cpu) / gecen).toFixed(1)}'i, ${b.mb} MB`);
  const t1 = Date.now(), orta = O * (SN >> 1);
  await u.js('__o = []; true'); await u.cagir('cal', orta); await u.kadar(`__o.some(o => o.t === "saat" && o.caliyor && o.konum > ${orta})`);
  denet('ortadan çalma çabuk başlar', Date.now() - t1 < 1500, `${Date.now() - t1} ms`);
  await u.cagir('dur');
  const o = await u.wavAl(32, path.join(k, 'islenmis.wav')), w = wavOku(path.join(k, 'islenmis.wav')), h = wavOku(path.join(k, 'ham.wav')), enUst = d => d.v.reduce((x, y) => Math.max(x, Math.abs(y)), 0), tepe = enUst(w);
  denet('dışa aktarılan ses zincirli, yankı kuyruğu kadar uzun, tepe tavanın altında', w.kare >= h.kare && w.kare <= h.kare + 20 * O && o.notlar.some(x => x.startsWith('Yankı yarıda kesilmesin')) === w.kare > h.kare && enUst(h) > 1.1 && tepe < 10 ** (-0.95 / 20), `${w.kare - h.kare} örnek kuyruk, tepe ${tepe.toFixed(3)}, ham ${enUst(h).toFixed(3)}`);
  denet('sonuçta ses yüksekliği ve tepe var', typeof o.lufs === 'number' && Math.abs(o.tepeDb - 20 * Math.log10(tepe)) < 1e-6 && o.notlar.some(n => /En yüksek tepe/.test(n)) && !o.notlar.some(n => /LUFS/.test(n)), o.notlar.join(' | '));
  denet('ham dosyalar değişmedi', ham.every((y, i) => sha(y) === once[i]));

  const oldur = async () => { const m = motor(u.s.pid); await u.js('__o = []; true'); process.kill(m.pid, 'SIGKILL'); await u.kadar('__o.some(o => o.t === "uyari" && /motoru durdu/.test(o.ileti))'); await u.hazir(); for (let i = 0; i < 100 && (motor(u.s.pid)?.pid ?? m.pid) === m.pid; i++) await bekle(100); await bekle(500); return (await u.olaylar('uyari')).map(x => x.ileti).join(' '); };
  const bir = await oldur(), acik = (await u.k_('efektler')).liste.length, iki = await oldur(), kapali = await u.k_('efektler');
  denet('motor bir kez durunca efektler sürer', acik > 20 && !/Efektler kapatıldı/.test(bir));
  denet('ikincide efektsiz açılır ve söyler', kapali.liste.length === 0 && /Efektler kapatıldı/.test(iki), iki);
  const s = await u.wavAl(32, path.join(k, 'kapali.wav')), y = wavOku(path.join(k, 'kapali.wav'));
  denet('efektsizken alınan dosya bunu söyler', s.notlar.some(n => /Efektler kapalı/.test(n)) && y.v.some(x => x !== 0), s.notlar.join(' | '));
  await u.cagir('projeKapat'); await u.js('__o = []; true'); await u.cagir('projeAc', (await u.k_('sonProjeler'))[0].kimlik); await u.hazir();
  denet('projeyi kapatıp açınca efektler döner', (await u.k_('efektler')).liste.length > 20);
  await u.wavAl(32, path.join(k, 'yine.wav'));
  denet('yeniden açınca aynı ses', sha(path.join(k, 'yine.wav')) === sha(path.join(k, 'islenmis.wav')));
  await u.js('__o = []; true');
  spawnSync('powershell', ['-NoProfile', '-Command', `Stop-Process -Id ${motor(u.s.pid).pid} -Force`], { windowsHide: true });
  await u.kadar('__o.some(o => o.t === "uyari" && /Efektler kapatıldı/.test(o.ileti))');
  denet('çökme koduyla ölünce ilk seferde efektsiz açılır', true);
  await u.hazir(); for (let i = 0; i < 100 && !(await u.k_('cal', 0)).tamam; i++) await bekle(100);
  denet('efektsiz çalar', !!await u.kadar('__o.some(o => o.t === "saat" && o.caliyor && o.konum > 4800)'));
  await u.cagir('dur');
} catch (e) { denet('akış', false, e.stack + u.cikti.slice(-2000)); } finally { await u.kapat(); for (const d of fs.readdirSync(k, { recursive: true })) try { fs.chmodSync(path.join(k, d), 0o666); } catch {} fs.rmSync(k, { recursive: true, force: true }); }
bitir();
