export interface KodlayiciIsi { oran: number; kanal: number; bit: number }
export interface KodlayiciSonu { hata: string | null; tanim: Uint8Array | null; atla: number }
interface Kapi {
  is(): Promise<KodlayiciIsi | null>;
  sonraki(): Promise<Float32Array | null>;
  yaz(boylar: number[], veri: Uint8Array): Promise<{ tamam: boolean }>;
  bitti(s: KodlayiciSonu): Promise<unknown>;
}
const kapi = (globalThis as unknown as { kodlayici: Kapi }).kodlayici;
const KOD = 'mp4a.40.2', KARE = 1024, ON_DOLGU = 1024, DILIM = 4096;

class Kodlayici {
  paketler: Uint8Array[] = []; tanim: Uint8Array | null = null; hata: Error | null = null; private e: AudioEncoder; private n = 0; private is: KodlayiciIsi;
  constructor(is: KodlayiciIsi) {
    this.is = is;
    this.e = new AudioEncoder({
      output: (p, m) => {
        const b = new Uint8Array(p.byteLength), t = m?.decoderConfig?.description;
        p.copyTo(b); this.paketler.push(b);
        if (t && !this.tanim) this.tanim = ArrayBuffer.isView(t) ? new Uint8Array(t.buffer, t.byteOffset, t.byteLength).slice() : new Uint8Array(t).slice();
      },
      error: h => { this.hata = h; },
    });
    this.e.configure({ codec: KOD, sampleRate: is.oran, numberOfChannels: is.kanal, bitrate: is.bit });
  }
  async ver(v: Float32Array): Promise<void> {
    const { oran, kanal } = this.is, kare = v.length / kanal;
    for (let k = 0; k < kare; k += DILIM) {
      const m = Math.min(DILIM, kare - k), a = new AudioData({ format: 'f32', sampleRate: oran, numberOfChannels: kanal, numberOfFrames: m, timestamp: Math.round(this.n * 1e6 / oran), data: v.slice(k * kanal, (k + m) * kanal) });
      this.e.encode(a); a.close(); this.n += m;
      while (this.e.encodeQueueSize > 32 && !this.hata) await new Promise(r => { this.e.addEventListener('dequeue', r, { once: true }); setTimeout(r, 50); });
      if (this.hata) throw this.hata;
    }
  }
  async bitir(): Promise<void> { await this.e.flush(); if (this.hata) throw this.hata; this.e.close(); }
}

async function gecikmeOlc(is: KodlayiciIsi): Promise<number> {
  const { oran, kanal } = is, n = 20 * KARE, yerler = [2600, 8711, 14947], BOY = 96, v = new Float32Array(n * kanal), kalip = Float32Array.from({ length: BOY }, (_, i) => 0.5 * Math.sin(2 * Math.PI * i * (0.02 + i * 0.0008)) * Math.sin(Math.PI * i / BOY));
  for (const y of yerler) for (let i = 0; i < BOY; i++) for (let c = 0; c < kanal; c++) v[(y + i) * kanal + c] = kalip[i]!;
  const k = new Kodlayici(is);
  await k.ver(v); await k.bitir();
  const s: Float32Array[] = [];
  let hata: Error | null = null;
  const d = new AudioDecoder({ output: a => { const t = new Float32Array(a.numberOfFrames); a.copyTo(t, { planeIndex: 0, format: 'f32-planar' }); s.push(t); a.close(); }, error: h => { hata = h; } });
  d.configure({ codec: KOD, sampleRate: oran, numberOfChannels: kanal, ...(k.tanim ? { description: k.tanim } : {}) });
  k.paketler.forEach((p, i) => d.decode(new EncodedAudioChunk({ type: 'key', timestamp: Math.round(i * KARE * 1e6 / oran), data: p })));
  await d.flush();
  if (hata) throw hata;
  d.close();
  const h = new Float32Array(s.reduce((t, x) => t + x.length, 0));
  let y0 = 0;
  for (const x of s) { h.set(x, y0); y0 += x.length; }
  const enerji = kalip.reduce((t, x) => t + x * x, 0), bulunan = yerler.map(y => {
    let en = -1, at = 0;
    for (let g = -KARE; g <= 4 * KARE; g++) { let t = 0; for (let i = 0; i < BOY; i++) t += kalip[i]! * (h[y + g + i] ?? 0); if (t > en) { en = t; at = g; } }
    return { at, benzer: en / enerji };
  });
  if (bulunan.some(b => b.at !== bulunan[0]!.at || b.benzer < 0.8 || b.benzer > 1.2)) throw new Error('kodlayıcının gecikmesi ölçülemedi');
  return bulunan[0]!.at;
}

async function kodla(is: KodlayiciIsi): Promise<KodlayiciSonu> {
  const destek = typeof AudioEncoder === 'function' && (await AudioEncoder.isConfigSupported({ codec: KOD, sampleRate: is.oran, numberOfChannels: is.kanal, bitrate: is.bit })).supported;
  if (!destek) return { hata: 'desteklenmiyor', tanim: null, atla: 0 };
  const gecikme = await gecikmeOlc(is), k = new Kodlayici(is);
  const gonder = async (hepsi: boolean): Promise<void> => {
    while (k.paketler.length >= (hepsi ? 1 : 256)) {
      const l = k.paketler.splice(0, 1024), veri = new Uint8Array(l.reduce((n, x) => n + x.length, 0));
      let y = 0;
      for (const x of l) { veri.set(x, y); y += x.length; }
      if (!(await kapi.yaz(l.map(x => x.length), veri)).tamam) throw new Error('durduruldu');
    }
  };
  await k.ver(new Float32Array(ON_DOLGU * is.kanal));
  for (let v = await kapi.sonraki(); v; v = await kapi.sonraki()) { await k.ver(v); await gonder(false); }
  await k.ver(new Float32Array((2 * KARE + Math.max(0, gecikme)) * is.kanal));
  await k.bitir(); await gonder(true);
  return { hata: null, tanim: k.tanim, atla: ON_DOLGU + gecikme };
}

void (async () => {
  try {
    const is = await kapi.is();
    if (is) await kapi.bitti(await kodla(is));
  } catch (e) { await kapi.bitti({ hata: e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 500) : 'bilinmeyen', tanim: null, atla: 0 }); }
})();
