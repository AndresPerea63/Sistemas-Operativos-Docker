import { Client } from "pg";
import { DB, appName } from "./config";
import type { Mecanismo } from "./types";

/** Abre UNA conexión dedicada, identificada con application_name = stress-<mecanismo>. */
export async function conectar(app: Mecanismo | "setup" | "control"): Promise<Client> {
  const client = new Client({ ...DB, application_name: appName(app) });
  // Evita que un error de conexión (p. ej. pg_terminate_backend) tumbe el proceso.
  client.on("error", () => {});
  await client.connect();
  return client;
}

export async function cerrar(client: Client | undefined) {
  if (!client) return;
  try {
    await client.end();
  } catch {
    /* ya estaba cerrada */
  }
}

/** Termina las sesiones de un mecanismo (cancela consultas en vuelo al detener). */
export async function terminarSesiones(m: Mecanismo) {
  const c = await conectar("control");
  try {
    await c.query(
      `SELECT pg_terminate_backend(pid)
         FROM pg_stat_activity
        WHERE application_name = $1 AND pid <> pg_backend_pid()`,
      [appName(m)]
    );
  } finally {
    await cerrar(c);
  }
}
