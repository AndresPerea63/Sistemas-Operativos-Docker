import { setMaxListeners } from "node:events";
import { normalizar } from "./config";
import { ensureSchema } from "./setup";
import { terminarSesiones } from "./db";
import { httpFlood, queryFlood, insertFlood, lockContention } from "./mecanismos";
import {
  MECANISMOS,
  type Estado,
  type Mecanismo,
  type StressParams,
  type StressStatus,
  type WorkerFn,
} from "./types";

const WORKERS: Record<Mecanismo, WorkerFn> = {
  "http-flood": httpFlood,
  "query-flood": queryFlood,
  "insert-flood": insertFlood,
  "lock-contention": lockContention,
};

const VENTANA = 2000; // últimas latencias guardadas para el p95

interface Run {
  mecanismo: Mecanismo;
  params: StressParams;
  estado: Estado;
  inicio: number;
  fin?: number;
  abort: AbortController;
  timer: NodeJS.Timeout;
  operaciones: number;
  unidades: number;
  errores: number;
  sumaLat: number;
  maxLat: number;
  recientes: number[];
  ultimoError: string | null;
  terminados: Promise<unknown>;
}

// globalThis: sobrevive a las recargas de módulos de Next.js en desarrollo.
const g = globalThis as unknown as { __stressRuns?: Map<Mecanismo, Run> };
const runs = (g.__stressRuns ??= new Map<Mecanismo, Run>());

/** Inicia un mecanismo. Solo una ejecución por mecanismo a la vez. */
export async function iniciar(m: Mecanismo, entrada: Partial<StressParams> = {}): Promise<StressStatus> {
  if (!MECANISMOS.includes(m)) throw new Error(`Mecanismo desconocido: ${m}`);
  const previo = runs.get(m);
  if (previo?.estado === "corriendo") throw new Error(`${m} ya está corriendo`);

  if (m !== "http-flood") await ensureSchema(); // "la app crea las tablas al arrancar"; aquí además se garantiza

  const params = normalizar(m, entrada);
  const abort = new AbortController();
  setMaxListeners(0, abort.signal); // cada fetch() añade un listener al signal compartido
  const run: Run = {
    mecanismo: m, params, estado: "corriendo", inicio: Date.now(), abort,
    timer: undefined as unknown as NodeJS.Timeout,
    operaciones: 0, unidades: 0, errores: 0, sumaLat: 0, maxLat: 0,
    recientes: [], ultimoError: null, terminados: Promise.resolve(),
  };

  const registrar = (lat: number, ok: boolean, unidades = 1, error?: unknown) => {
    if (ok) {
      run.operaciones++;
      run.unidades += unidades;
      run.sumaLat += lat;
      if (lat > run.maxLat) run.maxLat = lat;
      run.recientes.push(lat);
      if (run.recientes.length > VENTANA) run.recientes.shift();
    } else {
      run.errores++;
      if (error) run.ultimoError = error instanceof Error ? error.message : String(error);
    }
  };

  run.terminados = Promise.allSettled(
    Array.from({ length: params.conexiones }, (_, index) =>
      WORKERS[m]({ index, params, signal: abort.signal, registrar })
    )
  ).then(() => {
    if (run.estado === "corriendo") run.estado = "terminado";
    run.fin ??= Date.now();
  });

  run.timer = setTimeout(() => { void detener(m, "terminado"); }, params.duracion * 1000);
  runs.set(m, run);
  return snapshot(run);
}

/** Detiene un mecanismo y cierra/cancela sus conexiones. */
export async function detener(m: Mecanismo, estadoFinal: Estado = "detenido"): Promise<StressStatus | null> {
  const run = runs.get(m);
  if (!run) return null;
  if (run.estado === "corriendo") {
    run.estado = estadoFinal;
    run.fin = Date.now();
    clearTimeout(run.timer);
    run.abort.abort();
    if (m !== "http-flood") await terminarSesiones(m).catch(() => {});
    await run.terminados;
  }
  return snapshot(run);
}

export async function detenerTodos() {
  await Promise.all(MECANISMOS.map((m) => detener(m)));
}

function snapshot(r: Run): StressStatus {
  const fin = r.fin ?? Date.now();
  const transcurridoS = (fin - r.inicio) / 1000;
  const orden = [...r.recientes].sort((a, b) => a - b);
  const p95 = orden.length ? orden[Math.min(orden.length - 1, Math.floor(orden.length * 0.95))] : 0;
  const redondear = (n: number) => Math.round(n * 10) / 10;
  return {
    mecanismo: r.mecanismo,
    estado: r.estado,
    params: r.params,
    iniciadoEn: new Date(r.inicio).toISOString(),
    transcurridoS: redondear(transcurridoS),
    restanteS: r.estado === "corriendo" ? Math.max(0, redondear(r.params.duracion - transcurridoS)) : 0,
    operaciones: r.operaciones,
    unidades: r.unidades,
    errores: r.errores,
    opsPorSeg: redondear(r.operaciones / Math.max(transcurridoS, 0.001)),
    latenciaMediaMs: redondear(r.operaciones ? r.sumaLat / r.operaciones : 0),
    latenciaP95Ms: redondear(p95),
    latenciaMaxMs: redondear(r.maxLat),
    ultimoError: r.ultimoError,
  };
}

/** Estado de todos los mecanismos que se han lanzado alguna vez. */
export function estado(): StressStatus[] {
  return MECANISMOS.flatMap((m) => (runs.has(m) ? [snapshot(runs.get(m)!)] : []));
}
