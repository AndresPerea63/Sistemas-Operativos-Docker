import type { StressParams, Mecanismo } from "./types";

/** Nombre de aplicación que ven pg_stat_activity y diagnostico.sql (LIKE 'stress-%'). */
export const appName = (m: Mecanismo | "setup" | "control") => `stress-${m}`;

export const DB = {
  // Dentro de docker compose el host es "postgres"; desde el anfitrión, "localhost".
  host: process.env.DB_HOST ?? "localhost",
  port: Number(process.env.DB_PORT ?? 5432),
  user: process.env.POSTGRES_USER ?? "admin",
  password: process.env.POSTGRES_PASSWORD ?? "sistemas_operativos1",
  database: process.env.POSTGRES_DB ?? "entorno_db",
};

/** Tamaño de las tablas de prueba (configurable por entorno). */
export const TAMANO = {
  clientes: Number(process.env.STRESS_ROWS_CLIENTES ?? 100_000),
  pedidos: Number(process.env.STRESS_ROWS_PEDIDOS ?? 1_000_000),
  locks: Number(process.env.STRESS_ROWS_LOCKS ?? 10),
};

export const HTTP_TARGET = process.env.STRESS_HTTP_TARGET ?? "http://api:3000/integrantes";

/**
 * Postgres permite 100 conexiones por defecto (max_connections). Se deja margen
 * para pgAdmin, la API y las consultas de diagnóstico.
 */
export const LIMITES = {
  conexiones: { min: 1, max: Number(process.env.STRESS_MAX_CONEXIONES ?? 80) },
  duracion: { min: 1, max: 600 },
  lote: { min: 1, max: 10_000 },
  retencionMs: { min: 0, max: 30_000 },
};

export const DEFECTO: Record<Mecanismo, StressParams> = {
  "http-flood": { conexiones: 20, duracion: 30, lote: 1 },
  "query-flood": { conexiones: 10, duracion: 30, lote: 1 },
  "insert-flood": { conexiones: 10, duracion: 30, lote: 500 },
  "lock-contention": { conexiones: 10, duracion: 30, lote: 1, retencionMs: 500 },
};

const acotar = (v: unknown, min: number, max: number, def: number) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, Math.round(n)));
};

/** Completa con valores por defecto y acota a los límites. */
export function normalizar(m: Mecanismo, p: Partial<StressParams> = {}): StressParams {
  const d = DEFECTO[m];
  const out: StressParams = {
    conexiones: acotar(p.conexiones, LIMITES.conexiones.min, LIMITES.conexiones.max, d.conexiones),
    duracion: acotar(p.duracion, LIMITES.duracion.min, LIMITES.duracion.max, d.duracion),
    lote: acotar(p.lote, LIMITES.lote.min, LIMITES.lote.max, d.lote),
  };
  if (m === "http-flood") out.url = p.url || HTTP_TARGET;
  if (m === "lock-contention")
    out.retencionMs = acotar(p.retencionMs, LIMITES.retencionMs.min, LIMITES.retencionMs.max, d.retencionMs ?? 500);
  return out;
}
