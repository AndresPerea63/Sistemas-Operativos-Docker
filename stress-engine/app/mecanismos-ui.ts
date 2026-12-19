// Datos de presentación de los mecanismos. Archivo seguro para el navegador:
// no importa nada de lib/stress (que usa "pg"), solo tipos.
import type { Mecanismo } from "@/lib/stress";

export interface MecanismoUI {
  id: Mecanismo;
  titulo: string;
  descripcion: string;
  /** Dónde se ve el efecto (herramienta / métrica). */
  observar: string;
  /** Etiqueta del campo "lote" para este mecanismo; null = no aplica. */
  loteLabel: string | null;
}

export const MECS: MecanismoUI[] = [
  {
    id: "http-flood",
    titulo: "HTTP Flood",
    descripcion: "Ráfagas de peticiones GET concurrentes contra una URL. Satura el event loop de Node.js.",
    observar: "htop: CPU% de node · docker stats: contenedor api / stress-app",
    loteLabel: "Peticiones paralelas por conexión",
  },
  {
    id: "query-flood",
    titulo: "Query Flood",
    descripcion: "JOIN + agregación + ORDER BY sobre tablas de 100 mil y 1 millón de filas, sin índice en la clave del JOIN.",
    observar: "htop: CPU% de postgres · pg_stat_activity: filas 'active' con queries largas",
    loteLabel: null,
  },
  {
    id: "insert-flood",
    titulo: "Insert Flood",
    descripcion: "INSERT masivo por lotes en autocommit: cada sentencia fuerza escritura en el WAL.",
    observar: "iostat: %iowait y w/s · docker stats: Block I/O de postgres",
    loteLabel: "Filas por INSERT",
  },
  {
    id: "lock-contention",
    titulo: "Lock Contention",
    descripcion: "Las conexiones piden SELECT … FOR UPDATE sobre las mismas filas y retienen el lock antes del COMMIT.",
    observar: "pg_stat_activity: wait_event_type = 'Lock' · pg_locks: granted = false",
    loteLabel: "Filas bloqueadas por transacción",
  },
];

/** Objetivos sugeridos para el HTTP Flood (se pueden escribir otros). */
export const OBJETIVOS_HTTP = [
  { label: "API Express (contenedor api)", url: "http://api:3000/integrantes" },
  { label: "Este Next.js (CPU en el event loop)", url: "http://127.0.0.1:3000/api/ping" },
  { label: "Nginx", url: "http://nginx/" },
];
