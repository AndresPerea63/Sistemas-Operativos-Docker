import { NextResponse } from "next/server";
import { dbSnapshot, estado } from "@/lib/stress";

export const dynamic = "force-dynamic";

/** Estado de los 4 mecanismos + foto de PostgreSQL (conexiones activas, locks...). */
export async function GET() {
  let db = null;
  let dbError: string | null = null;
  try {
    db = await dbSnapshot();
  } catch (e) {
    dbError = e instanceof Error ? e.message : String(e);
  }
  return NextResponse.json({ ts: Date.now(), mecanismos: estado(), db, dbError });
}
