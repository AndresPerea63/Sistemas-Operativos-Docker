import { conectar, cerrar } from "./db";

export interface DbSnapshot {
  /** Conexiones de clientes por estado (active, idle, idle in transaction...). */
  conexionesPorEstado: Record<string, number>;
  conexionesActivas: number;
  conexionesTotales: number;
  maxConnections: number;
  /** Conexiones abiertas por el motor de estrés, por mecanismo. */
  stress: Record<string, number>;
  /** Sesiones esperando un lock ahora mismo. */
  sesionesBloqueadas: number;
  /** Locks pedidos y no concedidos (pg_locks.granted = false). */
  locksNoConcedidos: number;
  wal: { registros: number; bytes: number } | null;
  tablas: { tabla: string; filas: number; tamanoBytes: number }[];
}

/** Foto del estado de PostgreSQL: lo que usa el dashboard (conexiones activas) y el análisis. */
export async function dbSnapshot(): Promise<DbSnapshot> {
  const c = await conectar("control");
  try {
    const estados = await c.query(
      `SELECT coalesce(state,'sin estado') AS state, count(*)::int AS n
         FROM pg_stat_activity
        WHERE backend_type = 'client backend' AND application_name <> 'stress-control'
        GROUP BY state`
    );
    const stress = await c.query(
      `SELECT application_name, count(*)::int AS n
         FROM pg_stat_activity
        WHERE backend_type = 'client backend' -- sin los parallel workers, que heredan el application_name
          AND application_name LIKE 'stress-%' AND application_name NOT IN ('stress-control','stress-setup')
        GROUP BY application_name`
    );
    const bloq = await c.query(
      `SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock'`
    );
    const noConc = await c.query(`SELECT count(*)::int AS n FROM pg_locks WHERE NOT granted`);
    const max = await c.query(`SHOW max_connections`);
    const wal = await c
      .query(`SELECT wal_records::bigint AS r, wal_bytes::bigint AS b FROM pg_stat_wal`)
      .then((r) => ({ registros: Number(r.rows[0].r), bytes: Number(r.rows[0].b) }))
      .catch(() => null);
    const tablas = await c
      .query(
        `SELECT relname AS tabla, n_live_tup::bigint AS filas, pg_total_relation_size(relid)::bigint AS bytes
           FROM pg_stat_user_tables WHERE relname LIKE 'stress\\_%' ORDER BY relname`
      )
      .then((r) => r.rows.map((x) => ({ tabla: x.tabla as string, filas: Number(x.filas), tamanoBytes: Number(x.bytes) })))
      .catch(() => []);

    const conexionesPorEstado: Record<string, number> = {};
    for (const r of estados.rows) conexionesPorEstado[r.state] = r.n;
    const total = Object.values(conexionesPorEstado).reduce((a, b) => a + b, 0);
    return {
      conexionesPorEstado,
      conexionesActivas: conexionesPorEstado["active"] ?? 0,
      conexionesTotales: total,
      maxConnections: Number(max.rows[0].max_connections),
      stress: Object.fromEntries(stress.rows.map((r) => [r.application_name as string, r.n as number])),
      sesionesBloqueadas: bloq.rows[0].n,
      locksNoConcedidos: noConc.rows[0].n,
      wal,
      tablas,
    };
  } finally {
    await cerrar(c);
  }
}
