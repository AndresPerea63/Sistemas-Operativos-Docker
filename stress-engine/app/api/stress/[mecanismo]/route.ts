import { NextResponse } from "next/server";
import { MECANISMOS, detener, iniciar } from "@/lib/stress";
import type { Mecanismo, StressParams } from "@/lib/stress";

export const dynamic = "force-dynamic";

type Ctx = { params: { mecanismo: string } };

function validar(nombre: string): Mecanismo | null {
  return MECANISMOS.includes(nombre as Mecanismo) ? (nombre as Mecanismo) : null;
}

/** POST /api/stress/<mecanismo>  body: { conexiones, duracion, lote, url?, retencionMs? } */
export async function POST(req: Request, { params }: Ctx) {
  const m = validar(params.mecanismo);
  if (!m) return NextResponse.json({ error: `Mecanismo desconocido: ${params.mecanismo}` }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as Partial<StressParams>;
  try {
    return NextResponse.json(await iniciar(m, body));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: msg.includes("ya está corriendo") ? 409 : 500 });
  }
}

/** DELETE /api/stress/<mecanismo>  detiene el mecanismo y cierra sus conexiones. */
export async function DELETE(_req: Request, { params }: Ctx) {
  const m = validar(params.mecanismo);
  if (!m) return NextResponse.json({ error: `Mecanismo desconocido: ${params.mecanismo}` }, { status: 404 });
  return NextResponse.json((await detener(m)) ?? { mecanismo: m, estado: "detenido" });
}
