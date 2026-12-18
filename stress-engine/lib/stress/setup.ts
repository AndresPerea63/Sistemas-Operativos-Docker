import { conectar, cerrar } from "./db";
import { TAMANO } from "./config";

/**
 * Crea las tablas de prueba y las llena SOLO si están vacías.
 * Es idempotente: puede llamarse en cada arranque de la app.
 *
 *  stress_clientes / stress_pedidos : tablas grandes para los JOINs (Query Flood)
 *  stress_inserts                   : destino del Insert Flood (genera WAL)
 *  stress_locks                     : pocas filas "calientes" (Lock Contention)
 *
 * stress_pedidos.cliente_id NO tiene índice a propósito: el JOIN recorre la
 * tabla completa y consume CPU, que es lo que se quiere medir.
 */
export async function ensureSchema(): Promise<{ clientes: number; pedidos: number; locks: number }> {
  const c = await conectar("setup");
  try {
    // Un solo proceso a la vez (si Next arranca varios workers o se llama dos veces).
    await c.query("SELECT pg_advisory_lock(727001)");

    await c.query(`
      CREATE TABLE IF NOT EXISTS stress_clientes (
        id      integer PRIMARY KEY,
        nombre  text NOT NULL,
        ciudad  text NOT NULL,
        saldo   numeric(12,2) NOT NULL
      );
      CREATE TABLE IF NOT EXISTS stress_pedidos (
        id          integer PRIMARY KEY,
        cliente_id  integer NOT NULL,
        producto    text NOT NULL,
        monto       numeric(12,2) NOT NULL,
        creado      timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS stress_inserts (
        id      bigserial PRIMARY KEY,
        worker  integer NOT NULL,
        payload text NOT NULL,
        creado  timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS stress_locks (
        id            integer PRIMARY KEY,
        contador      bigint NOT NULL DEFAULT 0,
        ultima_modif  timestamptz NOT NULL DEFAULT now()
      );
    `);

    const vacia = async (t: string) =>
      (await c.query(`SELECT NOT EXISTS (SELECT 1 FROM ${t} LIMIT 1) AS vacia`)).rows[0].vacia as boolean;

    if (await vacia("stress_clientes")) {
      await c.query(
        `INSERT INTO stress_clientes (id, nombre, ciudad, saldo)
         SELECT g, 'cliente_' || g,
                (ARRAY['Tuluá','Cali','Bogotá','Medellín','Cartagena','Pereira','Armenia','Palmira'])[1 + (g % 8)],
                round((random() * 10000)::numeric, 2)
           FROM generate_series(1, $1) g`,
        [TAMANO.clientes]
      );
    }
    if (await vacia("stress_pedidos")) {
      await c.query(
        `INSERT INTO stress_pedidos (id, cliente_id, producto, monto)
         SELECT g, 1 + floor(random() * $2)::int,
                'producto_' || (g % 500),
                round((random() * 500)::numeric, 2)
           FROM generate_series(1, $1) g`,
        [TAMANO.pedidos, TAMANO.clientes]
      );
    }
    // stress_locks se (re)siembra siempre: son pocas filas y los contadores se pueden reiniciar.
    await c.query(
      `INSERT INTO stress_locks (id) SELECT g FROM generate_series(1, $1) g ON CONFLICT (id) DO NOTHING`,
      [TAMANO.locks]
    );

    await c.query("ANALYZE stress_clientes; ANALYZE stress_pedidos;");

    const cuenta = async (t: string) =>
      Number((await c.query(`SELECT count(*) AS n FROM ${t}`)).rows[0].n);
    return {
      clientes: await cuenta("stress_clientes"),
      pedidos: await cuenta("stress_pedidos"),
      locks: await cuenta("stress_locks"),
    };
  } finally {
    try {
      await c.query("SELECT pg_advisory_unlock(727001)");
    } catch {
      /* conexión ya cerrada */
    }
    await cerrar(c);
  }
}

/** Vacía stress_inserts y reinicia los contadores de stress_locks (entre pruebas). */
export async function resetDatos() {
  const c = await conectar("setup");
  try {
    await c.query("TRUNCATE stress_inserts RESTART IDENTITY");
    await c.query("UPDATE stress_locks SET contador = 0, ultima_modif = now()");
  } finally {
    await cerrar(c);
  }
}
