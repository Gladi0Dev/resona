import type { KopruApi } from '../ortak/sozlesme.ts';

declare global { interface Window { resona?: KopruApi } }

let api: KopruApi | null = null;
export async function kopruKur(): Promise<KopruApi | null> {
  api = window.resona ?? null;
  if (!api && import.meta.env.DEV) api = (await import('./sahteKopru.ts')).sahteKopru();
  return api;
}
export function kopru(): KopruApi {
  if (!api) throw new Error('Köprü kurulmadı');
  return api;
}
