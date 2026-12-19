/**
 * Se ejecuta una vez cuando arranca el servidor de Next.js.
 * El código que usa "pg" vive en instrumentation.node.ts para que no se
 * compile para el runtime Edge (que no tiene "fs" ni "path").
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation.node");
  }
}
