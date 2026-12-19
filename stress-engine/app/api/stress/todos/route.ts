import { NextResponse } from "next/server";
import { MECANISMOS, detenerTodos, estado, iniciar } from "@/lib/stress";
import type { Mecanismo, StressParams } from "@/lib/stress";

export const dynamic = "force-dynamic";

/**
 * POST /api/stress/todos  body: { params?: { "<mecanismo>": {...} } }
 * Inicia los 4 mecanismos a la vez (omite los que ya están corriendo).
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    params?: Partial<Record<Mecanismo, Partial<StressParams>>>;
  };
  const resultados = await Promise.allSettled(
    MECANISMOS.map((m) => iniciar(m, body.params?.[m] ?? {}))
  );
  const errores = resultados.flatMap((r, i) =>
    r.status === "rejected"
      ? [{ mecanismo: MECANISMOS[i], error: r.reason instanceof Error ? r.reason.message : String(r.reason) }]
      : []
  );
  return NextResponse.json({ mecanismos: estado(), errores });
}

/** DELETE /api/stress/todos  detiene todo. */
export async function DELETE() {
  await detenerTodos();
  return NextResponse.json({ mecanismos: estado() });
}
