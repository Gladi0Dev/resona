export async function yetis(is: Promise<unknown>, ms: number, dur?: AbortSignal): Promise<boolean> {
  let z: NodeJS.Timeout | undefined, birak: (() => void) | undefined;
  const sinir = new Promise<false>(c => {
    if (!dur) { z = setTimeout(() => c(false), ms); return; }
    birak = () => { z = setTimeout(() => c(false), ms); };
    if (dur.aborted) birak(); else dur.addEventListener('abort', birak, { once: true });
  });
  try { return await Promise.race([is.then(() => true as const), sinir]); } finally { clearTimeout(z); if (birak) dur?.removeEventListener('abort', birak); }
}
