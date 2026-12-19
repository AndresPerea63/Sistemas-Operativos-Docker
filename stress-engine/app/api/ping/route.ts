import { createHash } from "node:crypto";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Objetivo opcional del HTTP Flood para estresar al propio servidor Next.js.
 * Cada petición hace un poco de trabajo de CPU (hashes SHA-256) en el hilo
 * principal de Node, de modo que muchas peticiones simultáneas saturan el
 * event loop. ?n=<iteraciones> (por defecto 2000, máximo 50000).
 * También sirve como healthcheck del contenedor.
 */
export async function GET(req: Request) {
  const n = Math.min(50_000, Math.max(1, Number(new URL(req.url).searchParams.get("n")) || 2000));
  let h = "seed";
  for (let i = 0; i < n; i++) h = createHash("sha256").update(h).digest("hex");
  return NextResponse.json({ ok: true, iteraciones: n, hash: h.slice(0, 12), ts: Date.now() });
}
