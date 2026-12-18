export { ensureSchema, resetDatos } from "./setup";
export { iniciar, detener, detenerTodos, estado } from "./manager";
export { dbSnapshot } from "./diagnostico";
export { DEFECTO, LIMITES, normalizar } from "./config";
export { MECANISMOS } from "./types";
export type { Mecanismo, StressParams, StressStatus, Estado } from "./types";
export type { DbSnapshot } from "./diagnostico";
