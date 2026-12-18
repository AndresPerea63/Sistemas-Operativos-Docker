export type Mecanismo =
  | "http-flood"
  | "query-flood"
  | "insert-flood"
  | "lock-contention";

export const MECANISMOS: Mecanismo[] = [
  "http-flood",
  "query-flood",
  "insert-flood",
  "lock-contention",
];

/** Parámetros comunes a los 4 mecanismos. */
export interface StressParams {
  /** Conexiones (o "clientes") concurrentes. */
  conexiones: number;
  /** Duración en segundos. La carga se detiene sola al terminar. */
  duracion: number;
  /**
   * Tamaño de lote. Significado según mecanismo:
   *  - http-flood: peticiones paralelas por conexión en cada ciclo
   *  - query-flood: no se usa
   *  - insert-flood: filas insertadas por INSERT
   *  - lock-contention: filas bloqueadas por transacción
   */
  lote: number;
  /** http-flood: URL objetivo (por defecto STRESS_HTTP_TARGET). */
  url?: string;
  /** lock-contention: milisegundos que se retiene el lock antes del COMMIT. */
  retencionMs?: number;
}

export type Estado = "corriendo" | "detenido" | "terminado" | "error";

export interface StressStatus {
  mecanismo: Mecanismo;
  estado: Estado;
  params: StressParams;
  iniciadoEn: string;
  transcurridoS: number;
  restanteS: number;
  /** Operaciones completadas (peticiones, consultas, INSERTs o transacciones). */
  operaciones: number;
  /** Unidades procesadas: filas insertadas, filas bloqueadas, peticiones HTTP... */
  unidades: number;
  errores: number;
  opsPorSeg: number;
  latenciaMediaMs: number;
  latenciaP95Ms: number;
  latenciaMaxMs: number;
  ultimoError: string | null;
}

/** Contexto que recibe cada worker (una "conexión"). */
export interface WorkerCtx {
  index: number;
  params: StressParams;
  signal: AbortSignal;
  /** Registra una operación terminada. */
  registrar(latenciaMs: number, ok: boolean, unidades?: number, error?: unknown): void;
}

export type WorkerFn = (ctx: WorkerCtx) => Promise<void>;
