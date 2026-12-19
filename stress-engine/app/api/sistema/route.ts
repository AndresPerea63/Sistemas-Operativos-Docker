import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Dentro de docker compose el monitor Flask es http://monitor:8000 (red_entorno). */
const MONITOR_URL = process.env.MONITOR_URL ?? "http://monitor:8000/stats";

/**
 * CPU% y RAM% del sistema, leídos del /stats del monitor Flask (psutil).
 * El navegador no puede llegar al monitor (no publica puertos), así que el
 * servidor de Next.js hace de intermediario. Si el monitor no responde se
 * devuelve { ok: false } con status 200 para que el dashboard siga funcionando.
 */
export async function GET() {
  try {
    const r = await fetch(MONITOR_URL, { cache: "no-store", signal: AbortSignal.timeout(2500) });
    if (!r.ok) throw new Error(`monitor respondió HTTP ${r.status}`);
    return NextResponse.json({ ok: true, ...(await r.json()) });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) });
  }
}
