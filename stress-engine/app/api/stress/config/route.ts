import { NextResponse } from "next/server";
import { DEFECTO, LIMITES } from "@/lib/stress";

export const dynamic = "force-dynamic";

/** Valores por defecto y límites de los parámetros, para armar los formularios. */
export async function GET() {
  return NextResponse.json({
    defecto: DEFECTO,
    limites: LIMITES,
    httpTarget: process.env.STRESS_HTTP_TARGET ?? "http://api:3000/integrantes",
  });
}
