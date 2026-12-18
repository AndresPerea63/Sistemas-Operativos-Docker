import type { Client } from "pg";
import { conectar, cerrar } from "./db";
import { TAMANO } from "./config";
import type { WorkerFn } from "./types";

const pausa = (ms: number, signal: AbortSignal) =>
  new Promise<void>((res) => {
    if (signal.aborted) return res();
    const alAbortar = () => { clearTimeout(t); res(); };
    const t = setTimeout(() => { signal.removeEventListener("abort", alAbortar); res(); }, ms);
    signal.addEventListener("abort", alAbortar, { once: true });
  });

/** 1) HTTP Flood: ráfagas de peticiones GET contra la API (proceso Node + Express + pool de pg). */
export const httpFlood: WorkerFn = async ({ params, signal, registrar }) => {
  const url = params.url!;
  while (!signal.aborted) {
    const t0 = performance.now();
    const peticiones = Array.from({ length: params.lote }, async () => {
      const t = performance.now();
      try {
        const r = await fetch(url, { signal, cache: "no-store" });
        await r.arrayBuffer();
        registrar(performance.now() - t, r.ok, 1, r.ok ? undefined : `HTTP ${r.status}`);
      } catch (e) {
        if (!signal.aborted) registrar(performance.now() - t, false, 1, e);
      }
    });
    await Promise.all(peticiones);
    // Si el servidor responde instantáneo no se bloquea el event loop.
    if (performance.now() - t0 < 1) await pausa(1, signal);
  }
};

/** 2) Query Flood: JOIN + agregación + ordenamiento sobre las tablas grandes (CPU y memoria de Postgres). */
export const queryFlood: WorkerFn = async ({ index, signal, registrar }) => {
  let c: Client | undefined;
  try {
    c = await conectar("query-flood");
    while (!signal.aborted) {
      const t = performance.now();
      try {
        await c.query(
          `SELECT c.ciudad, count(*) AS pedidos, sum(p.monto) AS total, avg(p.monto) AS promedio
             FROM stress_clientes c
             JOIN stress_pedidos  p ON p.cliente_id = c.id
            WHERE p.monto > $1
            GROUP BY c.ciudad
            ORDER BY total DESC`,
          [Math.random() * 50]
        );
        registrar(performance.now() - t, true);
      } catch (e) {
        if (signal.aborted) break;
        registrar(performance.now() - t, false, 1, e);
        await pausa(200, signal);
      }
    }
  } catch (e) {
    if (!signal.aborted) registrar(0, false, 0, e);
  } finally {
    await cerrar(c);
  }
  void index;
};

/** 3) Insert Flood: INSERT por lotes en autocommit (cada uno fuerza escritura en WAL). */
export const insertFlood: WorkerFn = async ({ index, params, signal, registrar }) => {
  let c: Client | undefined;
  try {
    c = await conectar("insert-flood");
    while (!signal.aborted) {
      const t = performance.now();
      try {
        await c.query(
          `INSERT INTO stress_inserts (worker, payload)
           SELECT $1, md5(random()::text) || md5(random()::text) FROM generate_series(1, $2)`,
          [index, params.lote]
        );
        registrar(performance.now() - t, true, params.lote);
      } catch (e) {
        if (signal.aborted) break;
        registrar(performance.now() - t, false, 0, e);
        await pausa(200, signal);
      }
    }
  } catch (e) {
    if (!signal.aborted) registrar(0, false, 0, e);
  } finally {
    await cerrar(c);
  }
};

/**
 * 4) Lock Contention: todas las conexiones piden FOR UPDATE sobre las MISMAS filas de
 * stress_locks (en orden ascendente, sin deadlocks) y retienen el lock `retencionMs`.
 * La latencia medida incluye el tiempo esperando el lock; en pg_stat_activity se ve
 * wait_event_type = 'Lock' y en pg_locks filas con granted = false.
 */
export const lockContention: WorkerFn = async ({ params, signal, registrar }) => {
  const filas = Math.min(params.lote, TAMANO.locks);
  const retencion = params.retencionMs ?? 500;
  let c: Client | undefined;
  try {
    c = await conectar("lock-contention");
    await c.query("SET lock_timeout = '60s'");
    while (!signal.aborted) {
      const t = performance.now();
      let abierta = false;
      try {
        await c.query("BEGIN");
        abierta = true;
        await c.query(
          `SELECT id FROM stress_locks WHERE id <= $1 ORDER BY id FOR UPDATE`,
          [filas]
        );
        await pausa(retencion, signal);
        if (signal.aborted) break;
        await c.query(
          `UPDATE stress_locks SET contador = contador + 1, ultima_modif = now() WHERE id <= $1`,
          [filas]
        );
        await c.query("COMMIT");
        abierta = false;
        registrar(performance.now() - t, true, filas);
      } catch (e) {
        if (!signal.aborted) {
          registrar(performance.now() - t, false, 0, e);
          if (abierta) await c.query("ROLLBACK").catch(() => {});
          await pausa(200, signal);
        }
      }
    }
    if (c) await c.query("ROLLBACK").catch(() => {});
  } catch (e) {
    if (!signal.aborted) registrar(0, false, 0, e);
  } finally {
    await cerrar(c);
  }
};
