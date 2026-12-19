import { NextResponse } from "next/server";
import { detenerTodos, resetDatos } from "@/lib/stress";

export const dynamic = "force-dynamic";

/** POST /api/stress/reset: detiene todo, vacía stress_inserts y reinicia los contadores de locks. */
export async function POST() {
  try {
    await detenerTodos();
    await resetDatos();
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
