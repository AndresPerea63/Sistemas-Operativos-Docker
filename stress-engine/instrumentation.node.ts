import { ensureSchema } from "./lib/stress";

/**
 * Crea las tablas de prueba y las llena (idempotente) para que la app esté
 * lista sin pasos manuales. No bloquea el arranque y reintenta si PostgreSQL
 * todavía no responde.
 */
void (async () => {
  for (let intento = 1; intento <= 10; intento++) {
    try {
      const r = await ensureSchema();
      console.log(`[stress] tablas listas: clientes=${r.clientes} pedidos=${r.pedidos} locks=${r.locks}`);
      return;
    } catch (e) {
      console.warn(
        `[stress] esquema no disponible (intento ${intento}/10): ${e instanceof Error ? e.message : e}`
      );
      await new Promise((res) => setTimeout(res, 3000));
    }
  }
  console.error("[stress] no se pudo crear el esquema; se reintentará al iniciar un mecanismo.");
})();
