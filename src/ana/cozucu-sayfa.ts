export type CozucuIsi =
  | { tur: 'paket'; codec: string; oran: number; kanal: number; tanim: Uint8Array | null }
  | { tur: 'dosya'; oran: number; boy: number };
interface Kapi {
  is(): Promise<CozucuIsi | null>;
  sonraki(): Promise<{ boylar: number[]; veri: Uint8Array } | null>;
  yaz(veri: Float32Array, kanal: number, oran: number): Promise<{ tamam: boolean }>;
  bitti(hata: string | null): Promise<unknown>;
}
const kapi = (globalThis as unknown as { cozucu: Kapi }).cozucu;
const ILERI = 65536;

async function yaz(v: Float32Array, kanal: number, oran: number): Promise<void> {
  if (!(await kapi.yaz(v, kanal, oran)).tamam) throw new Error('durduruldu');
}

async function paketli(is: Extract<CozucuIsi, { tur: 'paket' }>): Promise<void> {
  let hata: Error | null = null;
  const cikan: AudioData[] = [];
  const c = new AudioDecoder({ output: a => cikan.push(a), error: e => { hata = e; } });
  const ayar: AudioDecoderConfig = { codec: is.codec, sampleRate: is.oran, numberOfChannels: is.kanal, ...(is.tanim ? { description: is.tanim } : {}) };
  if (!(await AudioDecoder.isConfigSupported(ayar)).supported) throw new Error('desteklenmiyor');
  c.configure(ayar);
  const bosalt = async (): Promise<void> => {
    while (cikan.length) {
      const k = cikan[0]!.numberOfChannels, o = cikan[0]!.sampleRate;
      const grup: AudioData[] = [];
      let kare = 0;
      while (cikan.length && cikan[0]!.numberOfChannels === k && cikan[0]!.sampleRate === o && kare < ILERI) { const a = cikan.shift()!; grup.push(a); kare += a.numberOfFrames; }
      const v = new Float32Array(kare * k);
      let yer = 0;
      for (const a of grup) {
        const n = a.numberOfFrames, t = new Float32Array(n);
        for (let ch = 0; ch < k; ch++) {
          a.copyTo(t, { planeIndex: ch, format: 'f32-planar' });
          for (let i = 0; i < n; i++) v[(yer + i) * k + ch] = t[i]!;
        }
        yer += n; a.close();
      }
      await yaz(v, k, o);
    }
  };
  let zaman = 0;
  for (let p = await kapi.sonraki(); p; p = await kapi.sonraki()) {
    let k = 0;
    for (const b of p.boylar) { c.decode(new EncodedAudioChunk({ type: 'key', timestamp: zaman, data: p.veri.subarray(k, k + b) })); k += b; zaman += 20000; }
    while (c.decodeQueueSize > 64 && !hata) { await new Promise(r => { c.addEventListener('dequeue', r, { once: true }); setTimeout(r, 50); }); await bosalt(); }
    if (hata) throw hata;
    await bosalt();
  }
  await c.flush();
  if (hata) throw hata;
  await bosalt();
  c.close();
}

async function dosyali(is: Extract<CozucuIsi, { tur: 'dosya' }>): Promise<void> {
  const b = new Uint8Array(is.boy);
  let k = 0;
  for (let p = await kapi.sonraki(); p; p = await kapi.sonraki()) { b.set(p.veri, k); k += p.veri.length; }
  const a = await new OfflineAudioContext(1, 1, is.oran).decodeAudioData(b.buffer);
  const kanal = a.numberOfChannels, veri = Array.from({ length: kanal }, (_, c) => a.getChannelData(c));
  for (let bas = 0; bas < a.length; bas += ILERI) {
    const n = Math.min(ILERI, a.length - bas), v = new Float32Array(n * kanal);
    for (let c = 0; c < kanal; c++) { const x = veri[c]!; for (let i = 0; i < n; i++) v[i * kanal + c] = x[bas + i]!; }
    await yaz(v, kanal, a.sampleRate);
  }
}

void (async () => {
  try {
    const is = await kapi.is();
    if (!is) return;
    await (is.tur === 'paket' ? paketli(is) : dosyali(is));
    await kapi.bitti(null);
  } catch (e) { await kapi.bitti(e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 500) : 'bilinmeyen'); }
})();
