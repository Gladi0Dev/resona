import sunucu, { Oda as Asil, type Ortam } from '../src/index.ts';

type Ariza = 'sil' | 'bitir' | 'bitirSonra' | 'bitirGec' | null;

export class Oda extends Asil {
  constructor(ctx: DurableObjectState, env: Ortam) {
    const ariza = (): Ariza => ctx.storage.kv.get<Ariza>('ariza') ?? null;
    const DEPO = new Proxy(env.DEPO, {
      get(d, ad) {
        if (ad === 'delete' && ariza() === 'sil') return () => Promise.reject(new Error('sinama'));
        if (ad === 'resumeMultipartUpload') return (anahtar: string, kimlik: string) => {
          const y = d.resumeMultipartUpload(anahtar, kimlik);
          return {
            abort: () => y.abort(),
            complete: async (p: R2UploadedPart[]) => {
              const a = ariza();
              if (a === 'bitirGec') await new Promise(c => setTimeout(c, 2000));
              else if (a !== 'bitir') await y.complete(p);
              if (a === 'bitir' || a === 'bitirGec' || a === 'bitirSonra') throw new Error('sinama');
            },
          };
        };
        const v = Reflect.get(d, ad) as unknown;
        return typeof v === 'function' ? v.bind(d) : v;
      },
    });
    super(ctx, { ...env, DEPO });
  }
  private kayma(): number { return this.ctx.storage.kv.get<number>('kayma') ?? 0; }
  protected override simdi(): number { return Date.now() + this.kayma(); }
  protected override alarmYaz(zaman: number): Promise<void> { return super.alarmYaz(zaman - this.kayma()); }
  protected override async alarmOku(): Promise<number | null> { const a = await super.alarmOku(); return a === null ? null : a + this.kayma(); }

  async ilerlet(ms: number): Promise<void> { const a = await this.alarmOku(); this.ctx.storage.kv.put('kayma', this.kayma() + ms); if (a !== null) await this.alarmYaz(a); }
  arizala(a: Ariza): void { this.ctx.storage.kv.put('ariza', a); }
  doldur(n: number, hal: string): void {
    for (let i = 0; i < n; i++) this.yaz("INSERT INTO dosya VALUES (?, 'x', 'donus', 1, 'YWJj', ?, ?, ?, NULL, 0, NULL, 0)", `${hal}${i}`, i + 1, i + 1, hal);
  }
  async icerik(): Promise<{ kurulu: boolean; tablo: number; alarm: number | null; yuklemeler: string[] }> {
    return {
      kurulu: this.kurulu, tablo: this.satirlar("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('oda', 'uye', 'dosya', 'parca')").length, alarm: await super.alarmOku(),
      yuklemeler: this.kurulu ? this.satirlar<{ yukleme: string }>('SELECT yukleme FROM dosya WHERE yukleme IS NOT NULL').map(d => d.yukleme) : [],
    };
  }
}

export default {
  async fetch(i, o) {
    const u = new URL(i.url), [, on, oda, is, v] = u.pathname.split('/');
    if (on !== 'sinama') return sunucu.fetch(i as Parameters<typeof sunucu.fetch>[0], o);
    const n = o.ODA.getByName(oda!);
    if (is === 'ilerlet') await n.ilerlet(Number(v));
    else if (is === 'arizala') await n.arizala((v || null) as Ariza);
    else if (is === 'doldur') await n.doldur(Number(v), u.searchParams.get('hal') ?? 'alindi');
    else if (is === 'depo') return Response.json((await o.DEPO.list({ prefix: `o/${oda}/` })).objects.map(x => ({ ad: x.key.split('/')[2], boy: x.size })));
    else if (is === 'icerik') return Response.json(await n.icerik());
    else if (is === 'yukleme') {
      const [dosya, kimlik] = [v!, u.searchParams.get('kimlik')!], y = o.DEPO.resumeMultipartUpload(`o/${oda}/${dosya}`, kimlik);
      return Response.json(await y.uploadPart(1, 'x').then(() => 'var', (e: Error) => e.message));
    }
    return Response.json({});
  },
} satisfies ExportedHandler<{ ODA: DurableObjectNamespace<Oda> } & Omit<Ortam, 'ODA'>>;
