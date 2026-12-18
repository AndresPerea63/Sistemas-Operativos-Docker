/**
 * Ejecuta el motor desde la terminal, sin Next.js.
 *
 *   npx tsx scripts/run-stress.ts setup
 *   npx tsx scripts/run-stress.ts query-flood --conexiones 20 --duracion 30
 *   npx tsx scripts/run-stress.ts insert-flood --conexiones 10 --lote 1000 --duracion 20
 *   npx tsx scripts/run-stress.ts lock-contention --conexiones 15 --lote 2 --retencion 800
 *   npx tsx scripts/run-stress.ts http-flood --url http://localhost:3000/integrantes
 *   npx tsx scripts/run-stress.ts todos --duracion 30      # los 4 a la vez (prueba simultánea)
 *   npx tsx scripts/run-stress.ts reset
 */
import { ensureSchema, resetDatos, iniciar, detenerTodos, estado, dbSnapshot, MECANISMOS } from "../lib/stress";
import type { Mecanismo, StressParams } from "../lib/stress";

const [cmd, ...resto] = process.argv.slice(2);
const flag = (n: string) => {
  const i = resto.indexOf(`--${n}`);
  return i >= 0 ? resto[i + 1] : undefined;
};

async function main() {
  if (cmd === "setup") {
    console.log("Creando tablas y datos de prueba (puede tardar unos segundos)...");
    console.log(await ensureSchema());
    return;
  }
  if (cmd === "reset") {
    await resetDatos();
    console.log("Datos reiniciados.");
    return;
  }
  if (!cmd || !(cmd === "todos" || MECANISMOS.includes(cmd as Mecanismo))) {
    console.log("Uso: run-stress.ts <setup|reset|todos|http-flood|query-flood|insert-flood|lock-contention> [--conexiones N] [--duracion S] [--lote N] [--retencion MS] [--url URL]");
    process.exit(1);
  }

  const p: Partial<StressParams> = {
    ...(flag("conexiones") && { conexiones: Number(flag("conexiones")) }),
    ...(flag("duracion") && { duracion: Number(flag("duracion")) }),
    ...(flag("lote") && { lote: Number(flag("lote")) }),
    ...(flag("retencion") && { retencionMs: Number(flag("retencion")) }),
    ...(flag("url") && { url: flag("url") }),
  };

  await ensureSchema();
  const lista = cmd === "todos" ? MECANISMOS : [cmd as Mecanismo];
  await Promise.all(lista.map((m) => iniciar(m, p)));

  process.on("SIGINT", async () => { await detenerTodos(); process.exit(0); });

  const ticker = setInterval(async () => {
    const st = estado();
    const db = await dbSnapshot().catch(() => null);
    console.clear();
    console.table(
      st.map((s) => ({
        mecanismo: s.mecanismo, estado: s.estado, restante_s: s.restanteS, ops: s.operaciones,
        "ops/s": s.opsPorSeg, "lat_media_ms": s.latenciaMediaMs, "lat_p95_ms": s.latenciaP95Ms,
        errores: s.errores,
      }))
    );
    if (db)
      console.log(
        `PostgreSQL → conexiones activas: ${db.conexionesActivas} | totales: ${db.conexionesTotales}/${db.maxConnections} | ` +
        `sesiones bloqueadas: ${db.sesionesBloqueadas} | locks no concedidos: ${db.locksNoConcedidos}`
      );
    for (const s of st) if (s.ultimoError) console.log(`  [${s.mecanismo}] último error: ${s.ultimoError}`);
    if (st.every((s) => s.estado !== "corriendo")) {
      clearInterval(ticker);
      process.exit(0);
    }
  }, 1000);
}

main().catch((e) => { console.error(e); process.exit(1); });
