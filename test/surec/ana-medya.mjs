import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, klasorAc, Uygulama, wavOku } from './ana-ortak.mjs';

const k = klasorAc('medya'), y = a => path.join(k, a);
const ff = (...a) => { const s = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { encoding: 'utf8', windowsHide: true }); if (s.status !== 0) throw new Error(`ffmpeg: ${s.stderr}`); };
function kaynak(oran, sn, ad) {
  const n = Math.round(oran * sn), v = Buffer.alloc(n * 4 + 44);
  let s = 12345, a = 0, b = 0;
  v.write('RIFF', 0); v.writeUInt32LE(36 + n * 4, 4); v.write('WAVEfmt ', 8); v.writeUInt32LE(16, 16); v.writeUInt16LE(1, 20); v.writeUInt16LE(2, 22); v.writeUInt32LE(oran, 24); v.writeUInt32LE(oran * 4, 28); v.writeUInt16LE(4, 32); v.writeUInt16LE(16, 34); v.write('data', 36); v.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff; const g = s / 0x40000000 - 1;
    a += 0.35 * (g - a); b += 0.35 * (a - b);
    const zarf = 0.25 + 0.75 * (Math.floor(i / (oran * 0.11)) % 3 === 0), x = Math.round(b * zarf * 20000);
    v.writeInt16LE(x, 44 + i * 4); v.writeInt16LE(Math.round(x * 0.5), 46 + i * 4);
  }
  fs.writeFileSync(y(ad), v);
}
kaynak(48000, 7.3, 'k48.wav'); kaynak(44100, 7.3, 'k44.wav');
const k48 = wavOku(y('k48.wav')).kanalAl(0);
ff('-i', y('k44.wav'), '-af', 'aresample=48000:resampler=soxr:precision=28', '-c:a', 'pcm_f32le', y('k44-48.wav'));
const k44 = wavOku(y('k44-48.wav')).kanalAl(0);

const VIDEO = ['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=24000/1001:duration=7.3'], H264 = ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-bf', '2'];
const is = [];
const ekle = (ad, ref, arg, ek = {}) => { ff(...arg, y(ad)); is.push({ ad, ref, ...ek }); };
ekle('aac48.m4a', k48, ['-i', y('k48.wav'), '-c:a', 'aac', '-b:a', '256k']);
ekle('aac44.m4a', k44, ['-i', y('k44.wav'), '-c:a', 'aac', '-b:a', '256k']);
ekle('vbr.mp3', k48, ['-i', y('k48.wav'), '-c:a', 'libmp3lame', '-q:a', '0']);
ekle('cbr44.mp3', k44, ['-i', y('k44.wav'), '-c:a', 'libmp3lame', '-b:a', '320k']);
ekle('a.flac', k48, ['-i', y('k48.wav'), '-c:a', 'flac'], { tam: true });
ekle('a44.flac', k44, ['-i', y('k44.wav'), '-c:a', 'flac']);
ekle('a.opus', k48, ['-i', y('k48.wav'), '-c:a', 'libopus', '-b:a', '256k']);
ekle('a.ogg', k48, ['-i', y('k48.wav'), '-c:a', 'libvorbis', '-q:a', '9']);
ekle('film.mp4', k48, [...VIDEO, '-i', y('k48.wav'), ...H264, '-c:a', 'aac', '-b:a', '256k'], { video: '24000/1001' });
ekle('film25.mov', k48, ['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=25:duration=7.3', '-i', y('k48.wav'), ...H264, '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart'], { video: '25/1' });
ekle('parcali.mp4', k48, [...VIDEO, '-i', y('k48.wav'), ...H264, '-c:a', 'aac', '-b:a', '256k', '-movflags', 'frag_keyframe+empty_moov+default_base_moof'], { video: '24000/1001', parcali: true });
ekle('gecikmeli.mp4', k48, [...VIDEO, '-itsoffset', '0.5', '-i', y('k48.wav'), ...H264, '-c:a', 'aac', '-b:a', '256k'], { video: '24000/1001', klipBas: 24000 });
ekle('mp3lu.mp4', k48, [...VIDEO, '-i', y('k48.wav'), ...H264, '-c:a', 'libmp3lame', '-b:a', '320k'], { video: '24000/1001' });

function kayma(a, b) {
  let en = -Infinity, k2 = 0, bas = 60000;
  const N = 30000; let ea = 0;
  for (let i = 0; i < N; i++) ea += a[bas + i] ** 2;
  for (let d = -3000; d <= 3000; d++) { let t = 0, e = 0; for (let i = 0; i < N; i += 3) { const x = b[bas + i + d] ?? 0; t += a[bas + i] * x; e += x * x; } const r = t / Math.sqrt(e * ea / 3 + 1e-12); if (r > en) { en = r; k2 = d; } }
  return [k2, en];
}

const u = await Uygulama.ac(k);
try {
  await u.cagir('yeniProje', 'Medya sınaması');
  for (const x of is) {
    const t0 = performance.now(), s = await u.birak(y(x.ad));
    if (!s.tamam) { denet(x.ad, false, `${s.kod}: ${s.ileti}`); continue; }
    if (x.parcali) x.kay = Math.round(Number(spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=start_time', '-of', 'csv=p=0', y(x.ad)], { encoding: 'utf8', windowsHide: true }).stdout) * 48000);
    const ms = Math.round(performance.now() - t0), p = (await u.durum()).proje, m = p.medya.findLast(m => m.ses && m.tur === 'acilmis');
    const w = wavOku(path.join(u.k, 'projeler', 'Medya sınaması', m.konum.yol)), a = w.kanalAl(0), ref = x.ref;
    if (x.klipBas) x.kay = x.klipBas - p.klipler.at(-1).bas;
    if (x.klipBas) denet(`${x.ad}: baştaki boşluk dosyaya yazılmaz, klibin yeri olur`, x.kay === 1024 || x.kay === 0, String(p.klipler.at(-1).bas));
    const kaymali = x.kay ? Float32Array.from({ length: ref.length + x.kay }, (_, i) => ref[i - x.kay] ?? 0) : ref;
    const [d, r] = kayma(kaymali, a);
    denet(`${x.ad}: kayma`, Math.abs(d) <= (x.kay ? 24 : 0) && r > 0.97, `${d} örnek, benzerlik ${r.toFixed(4)}, ${ms} ms`);
    denet(`${x.ad}: süre`, Math.abs(w.kare - kaymali.length) <= (x.ad.endsWith('.opus') || x.ad.endsWith('.ogg') ? 0 : x.parcali ? 1024 : x.kay ? 48 : 0), `${w.kare} / ${kaymali.length}`);
    if (x.tam) { let f = 0; for (let i = 0; i < ref.length; i++) f = Math.max(f, Math.abs(ref[i] - a[i])); denet(`${x.ad}: örnekler aynı (tarayıcının 1/32767 ölçeği dışında)`, f <= 0.6 / 32767, `en çok fark ${f}`); }
    if (x.video) {
      const v = p.videolar.findLast(v => v.goster), vm = p.medya.find(z => z.id === v.medya);
      denet(`${x.ad}: kare hızı ve boy`, `${vm.video.hiz?.pay}/${vm.video.hiz?.payda}` === x.video && vm.video.en === 320 && vm.video.boy === 180, JSON.stringify(vm.video));
      denet(`${x.ad}: iz "Özgün ses"`, p.izler.find(z => z.id === p.klipler.at(-1).iz)?.ad === 'Özgün ses' && p.klipler.filter(z => p.izler.find(i => i.id === z.iz)?.rol === 'kilavuz').length === 1);
    }
  }
  const v = (await u.durum()).proje.videolar.findLast(v => v.goster), b = await u.cagir('videoAdresi', v.id);
  const gor = await u.js(`new Promise((c, r) => { const v = document.createElement('video'); v.muted = true; v.src = ${JSON.stringify(b.adres)}; v.onloadeddata = () => { v.currentTime = 5; v.onseeked = () => c([v.videoWidth, v.currentTime, v.duration]); }; v.onerror = () => r(new Error(v.error?.message)); })`);
  const ilkKare = await u.js(`new Promise(c => { const v = document.createElement('video'); v.muted = true; v.requestVideoFrameCallback((_n, m) => c(m.mediaTime)); v.src = ${JSON.stringify((await u.cagir('videoAdresi', (await u.durum()).proje.videolar[2].id)).adres)}; document.body.append(v); setTimeout(() => c(-1), 5000); })`);
  denet('parçalı dosyada tarayıcının ilk karesi aynı andadır', Math.abs(ilkKare - 0.083417) < 0.001, String(ilkKare));
  denet('video resona:// üzerinden açılır, ileri sarılır', gor[0] === 320 && gor[1] === 5, JSON.stringify(gor));
  const son = async () => { const p = (await u.durum()).proje, m = p.medya.findLast(m => m.ses), v = p.videolar.findLast(v => v.goster); return { p, m, v, k: p.klipler.at(-1), w: wavOku(path.join(u.k, 'projeler', 'Medya sınaması', m.konum.yol)) }; };
  const ekleB = async ad => { await u.js('__o = __o.filter(o => o.t !== "uyari"); true'); const s = await u.birak(y(ad)); await bekle(60); return { s, ileti: (await u.olaylar('uyari')).map(o => o.ileti).join(' ') }; };
  for (const [ad, kod] of [['pcm24.mov', 'pcm_s24le'], ['pcm16.mov', 'pcm_s16le'], ['pcmf.mov', 'pcm_f32be']]) {
    ff(...VIDEO, '-i', y('k48.wav'), ...H264, '-c:a', kod, y(ad));
    const { s, ileti } = await ekleB(ad), r = await son(), a = r.w.kanalAl(0); let f = 0; for (let i = 0; i < k48.length; i++) f = Math.max(f, Math.abs(k48[i] - a[i]));
    denet(`B45: ${ad} sesi örneği örneğine gelir`, s.tamam && !/açılamıyor/.test(ileti) && r.w.kare === k48.length && f < 1 / 32768 / 100, `en çok fark ${f} ${ileti}`);
  }
  ff('-ss', '4', '-i', y('film.mp4'), '-c', 'copy', y('kesik.mp4'));
  { const sn = Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', y('kesik.mp4')], { encoding: 'utf8', windowsHide: true }).stdout); await ekleB('kesik.mp4'); const r = await son(); denet('B11: kesilmiş videonun boyu gerçek boyu', Math.abs(r.v.uzunluk / 48000 - sn) < 0.06 && Math.abs(r.w.kare / 48000 - sn) < 0.06, `ffprobe ${sn}, video ${r.v.uzunluk / 48000}, ses ${r.w.kare / 48000}`); }
  ff('-f', 'lavfi', '-i', 'nullsrc=s=1100x1100,geq=random(1)*255:128:128', '-frames:v', '1', '-q:v', '2', y('kapak.jpg'));
  ff('-i', y('k48.wav'), '-i', y('kapak.jpg'), '-map', '0', '-map', '1', '-c:a', 'libmp3lame', '-b:a', '320k', '-c:v', 'copy', '-id3v2_version', '3', '-disposition:v', 'attached_pic', y('kapakli.mp3'));
  { const { s } = await ekleB('kapakli.mp3'), r = await son(); denet('B43: büyük kapaklı MP3 eklenir', s.tamam && fs.statSync(y('kapak.jpg')).size > 300e3 && r.w.kare === k48.length && kayma(k48, r.w.kanalAl(0))[0] === 0, `kapak ${fs.statSync(y('kapak.jpg')).size} bayt, ${s.ileti ?? ''}`); }
  ff('-i', y('k48.wav'), '-f', 'lavfi', '-i', 'testsrc=r=1/2:d=7:s=300x300', '-map', '0', '-map', '1', '-c:a', 'aac', '-c:v', 'mjpeg', '-pix_fmt', 'yuvj420p', '-f', 'mov', y('bolumlu.m4a'));
  { const n = (await u.durum()).proje.videolar.length, { s } = await ekleB('bolumlu.m4a'), r = await son(); denet('B67: bölüm resimli M4A ses olarak eklenir', s.tamam && r.p.videolar.length === n && r.m.ad === 'bolumlu', s.ileti ?? ''); }
  ff('-i', y('k48.wav'), '-c:a', 'libmp3lame', '-b:a', '192k', y('m.mp3'));
  for (const [ad, asil] of [['yarim.flac', 'a.flac'], ['yarim.mp3', 'm.mp3'], ['yarim.ogg', 'a.ogg']]) { const b = fs.readFileSync(y(asil)); fs.writeFileSync(y(ad), b.subarray(0, b.length >> 1)); const { s, ileti } = await ekleB(ad); denet(`B44: ${ad} uyarıyla eklenir ya da reddedilir`, s.tamam ? /yarım kalmış/.test(ileti) : s.ileti.length > 10, s.tamam ? ileti : s.ileti); }
  { fs.mkdirSync(y('x')); fs.copyFileSync(y('k44.wav'), y('x/k48.wav')); await ekleB('k48.wav'); await ekleB('x/k48.wav'); const r = await son(), l = r.p.klipler.slice(-2).map(z => r.p.izler.find(i => i.id === z.iz).ad); denet('B17: aynı adlı başka ses kendi izine konur, eskisi duyulur kalır', l[0] === 'k48' && l[1] === 'k48 2', l.join()); }
  { fs.writeFileSync(u.soruKancasi, '0'); const once = (await u.durum()).surum, { s } = await ekleB('k48.wav'); fs.rmSync(u.soruKancasi); denet('B17: aynı dosya ikinci kez sorulur, vazgeçilince eklenmez', s.kod === 'vazgecildi' && (await u.durum()).surum === once); }
  const once = (await u.durum()).surum;
  fs.writeFileSync(y('bozuk.mp4'), fs.readFileSync(y('film.mp4')).subarray(0, 30000)); fs.writeFileSync(y('cop.mp3'), Buffer.alloc(5000, 7)); fs.writeFileSync(y('bos.wav'), '');
  const m4 = fs.readFileSync(y('aac48.m4a')), bozuk = Buffer.from(m4); for (let i = 60000; i < 90000; i++) bozuk[i] = (i * 73) & 255; fs.writeFileSync(y('yarisi.m4a'), bozuk);
  for (const a of ['bozuk.mp4', 'cop.mp3', 'bos.wav', 'yarisi.m4a']) { const s = await u.birak(y(a)); denet(`${a} reddedilir`, s.tamam === false && s.ileti.length > 10 && !/[A-Z]:\\/.test(s.ileti), `${s.kod}: ${s.ileti}`); }
  denet('reddedilenler projeyi değiştirmez', (await u.durum()).surum === once);
  const art = fs.readdirSync(path.join(u.k, 'projeler', 'Medya sınaması', 'medya', 'islenmis')), bilinen = new Set((await u.durum()).proje.medya.map(m => path.basename(m.konum.yol)));
  denet('yarım çözülmüş dosya kalmaz', art.every(a => bilinen.has(a)), art.filter(a => !bilinen.has(a)).join());
  denet('medya salt okunur', art.every(a => (fs.statSync(path.join(u.k, 'projeler', 'Medya sınaması', 'medya', 'islenmis', a)).mode & 0o222) === 0));
} finally { await u.kapat(); await bekle(100); }
if (/Yakalanmayan|TypeError|ReferenceError/.test(u.cikti)) denet('ana süreç günlüğü temiz', false, u.cikti);
bitir();
