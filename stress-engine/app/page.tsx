"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DbSnapshot, Mecanismo, StressParams, StressStatus } from "@/lib/stress";
import { MECS, OBJETIVOS_HTTP } from "./mecanismos-ui";

interface Config {
  defecto: Record<Mecanismo, StressParams>;
  limites: Record<"conexiones" | "duracion" | "lote" | "retencionMs", { min: number; max: number }>;
  httpTarget: string;
}

interface Sistema {
  ok: boolean;
  error?: string;
  sistema?: { nucleos: number };
  cpu?: { total: number; carga: number[] };
  ram?: { total: number; usada: number; porcentaje: number };
  swap?: { porcentaje: number };
  procesos?: { pid: number; nombre: string; cpu: number; ram: number }[];
}

interface EstadoResp {
  mecanismos: StressStatus[];
  db: DbSnapshot | null;
  dbError: string | null;
}

/** Una muestra por segundo; se exporta a CSV para las tablas del informe. */
interface Muestra {
  ts: string;
  cpu: number | null;
  ram: number | null;
  swap: number | null;
  carga1m: number | null;
  conexionesActivas: number | null;
  conexionesTotales: number | null;
  sesionesBloqueadas: number | null;
  locksNoConcedidos: number | null;
  mec: Partial<Record<Mecanismo, { opsPorSeg: number; latMediaMs: number; latP95Ms: number; errores: number }>>;
}

const HISTORIAL = 90;

const gb = (b: number) => (b / 1024 ** 3).toFixed(1);

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { cache: "no-store", ...init });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((data as { error?: string }).error ?? `HTTP ${r.status}`);
  return data as T;
}

function Sparkline({ valores, max, color }: { valores: (number | null)[]; max: number; color: string }) {
  const pts = valores
    .map((v, i) => (v == null ? null : `${(i / Math.max(HISTORIAL - 1, 1)) * 100},${30 - (Math.min(v, max) / max) * 28 - 1}`))
    .filter(Boolean)
    .join(" ");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function colorPct(v: number | null | undefined) {
  if (v == null) return "var(--suave)";
  return v >= 85 ? "var(--rojo)" : v >= 60 ? "var(--ambar)" : "var(--verde)";
}

export default function Dashboard() {
  const [config, setConfig] = useState<Config | null>(null);
  const [params, setParams] = useState<Record<Mecanismo, StressParams> | null>(null);
  const [estado, setEstado] = useState<StressStatus[]>([]);
  const [db, setDb] = useState<DbSnapshot | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);
  const [sis, setSis] = useState<Sistema | null>(null);
  const [historial, setHistorial] = useState<Muestra[]>([]);
  const [error, setError] = useState<string | null>(null);
  const muestras = useRef<Muestra[]>([]);
  const enVuelo = useRef(false);

  // Parámetros por defecto, una sola vez.
  useEffect(() => {
    api<Config>("/api/stress/config")
      .then((c) => {
        setConfig(c);
        setParams(c.defecto);
      })
      .catch((e) => setError(String(e.message)));
  }, []);

  const refrescar = useCallback(async () => {
    if (enVuelo.current) return;
    enVuelo.current = true;
    try {
      const [e, s] = await Promise.all([
        api<EstadoResp>("/api/stress/estado"),
        api<Sistema>("/api/sistema"),
      ]);
      setEstado(e.mecanismos);
      setDb(e.db);
      setDbError(e.dbError);
      setSis(s);

      const m: Muestra = {
        ts: new Date().toISOString(),
        cpu: s.ok ? s.cpu?.total ?? null : null,
        ram: s.ok ? s.ram?.porcentaje ?? null : null,
        swap: s.ok ? s.swap?.porcentaje ?? null : null,
        carga1m: s.ok ? s.cpu?.carga?.[0] ?? null : null,
        conexionesActivas: e.db?.conexionesActivas ?? null,
        conexionesTotales: e.db?.conexionesTotales ?? null,
        sesionesBloqueadas: e.db?.sesionesBloqueadas ?? null,
        locksNoConcedidos: e.db?.locksNoConcedidos ?? null,
        mec: Object.fromEntries(
          e.mecanismos
            .filter((x) => x.estado === "corriendo")
            .map((x) => [
              x.mecanismo,
              { opsPorSeg: x.opsPorSeg, latMediaMs: x.latenciaMediaMs, latP95Ms: x.latenciaP95Ms, errores: x.errores },
            ])
        ),
      };
      muestras.current.push(m);
      setHistorial(muestras.current.slice(-HISTORIAL));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      enVuelo.current = false;
    }
  }, []);

  useEffect(() => {
    void refrescar();
    const id = setInterval(refrescar, 1000);
    return () => clearInterval(id);
  }, [refrescar]);

  const accion = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    void refrescar();
  };

  const iniciar = (m: Mecanismo) =>
    accion(() => api(`/api/stress/${m}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(params?.[m]) }));
  const detener = (m: Mecanismo) => accion(() => api(`/api/stress/${m}`, { method: "DELETE" }));
  const iniciarTodos = () =>
    accion(async () => {
      const r = await api<{ errores: { mecanismo: string; error: string }[] }>("/api/stress/todos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ params }),
      });
      const reales = r.errores.filter((x) => !x.error.includes("ya está corriendo"));
      if (reales.length) throw new Error(reales.map((x) => `${x.mecanismo}: ${x.error}`).join(" | "));
    });
  const detenerTodos = () => accion(() => api("/api/stress/todos", { method: "DELETE" }));
  const reiniciarDatos = () => {
    if (!confirm("Detiene todo, vacía stress_inserts y reinicia los contadores de locks. ¿Continuar?")) return;
    void accion(() => api("/api/stress/reset", { method: "POST" }));
  };

  const cambiar = (m: Mecanismo, campo: keyof StressParams, valor: string | number) =>
    setParams((p) => (p ? { ...p, [m]: { ...p[m], [campo]: valor } } : p));

  const descargarCsv = () => {
    const filas = muestras.current;
    const mecs = MECS.map((x) => x.id);
    const cab = [
      "timestamp", "cpu_pct", "ram_pct", "swap_pct", "carga_1m",
      "conexiones_activas", "conexiones_totales", "sesiones_bloqueadas", "locks_no_concedidos",
      ...mecs.flatMap((m) => [`${m}_ops_s`, `${m}_lat_media_ms`, `${m}_lat_p95_ms`, `${m}_errores`]),
    ];
    const celda = (v: unknown) => (v == null ? "" : String(v));
    const lineas = filas.map((f) =>
      [
        f.ts, f.cpu, f.ram, f.swap, f.carga1m, f.conexionesActivas, f.conexionesTotales,
        f.sesionesBloqueadas, f.locksNoConcedidos,
        ...mecs.flatMap((m) => {
          const x = f.mec[m];
          return [x?.opsPorSeg, x?.latMediaMs, x?.latP95Ms, x?.errores];
        }),
      ].map(celda).join(",")
    );
    const blob = new Blob([[cab.join(","), ...lineas].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `metricas_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const hayCorriendo = estado.some((s) => s.estado === "corriendo");
  const cpu = sis?.ok ? sis.cpu?.total ?? null : null;
  const ram = sis?.ok ? sis.ram?.porcentaje ?? null : null;
  const nucleos = sis?.sistema?.nucleos;
  const carga = sis?.ok ? sis.cpu?.carga?.[0] : undefined;

  return (
    <div className="wrap">
      <header className="top">
        <div>
          <h1>Servidor de aplicaciones bajo estrés</h1>
          <p>Generador de carga para Next.js, PostgreSQL y el kernel de Linux · muestras: {muestras.current.length}</p>
        </div>
        <div className="acciones">
          <button className="primario" onClick={iniciarTodos} disabled={!params}>Iniciar los 4</button>
          <button className="peligro" onClick={detenerTodos} disabled={!hayCorriendo}>Detener todo</button>
          <button onClick={descargarCsv} disabled={muestras.current.length === 0}>Descargar CSV</button>
          <button className="fantasma" onClick={reiniciarDatos}>Reiniciar datos</button>
        </div>
      </header>

      {error && <div className="aviso error">⚠ {error}</div>}
      {dbError && <div className="aviso warn">PostgreSQL no respondió al consultar métricas: {dbError}</div>}
      {sis && !sis.ok && (
        <div className="aviso warn">Monitor no disponible ({sis.error}). CPU% y RAM% se muestran cuando responda <code>MONITOR_URL</code>.</div>
      )}

      <section className="metricas">
        <div className="tile">
          <div className="etq">Conexiones activas (PostgreSQL)</div>
          <div className="valor">
            {db ? db.conexionesActivas : "–"}
            <small> / {db ? `${db.conexionesTotales} totales · máx ${db.maxConnections}` : "…"}</small>
          </div>
          <div className="sub">state = &apos;active&apos; en pg_stat_activity</div>
          <Sparkline valores={historial.map((h) => h.conexionesActivas)} max={Math.max(10, db?.maxConnections ?? 100)} color="var(--azul)" />
        </div>
        <div className="tile">
          <div className="etq">CPU %</div>
          <div className="valor" style={{ color: colorPct(cpu) }}>{cpu != null ? cpu.toFixed(1) : "–"}<small> %</small></div>
          <div className="sub">
            {nucleos ? `${nucleos} núcleos` : "promedio de todos los núcleos"}
            {carga != null && nucleos ? ` · carga 1m: ${carga} (${carga > nucleos ? "saturado" : "ok"})` : ""}
          </div>
          <Sparkline valores={historial.map((h) => h.cpu)} max={100} color="var(--ambar)" />
        </div>
        <div className="tile">
          <div className="etq">RAM %</div>
          <div className="valor" style={{ color: colorPct(ram) }}>{ram != null ? ram.toFixed(1) : "–"}<small> %</small></div>
          <div className="sub">{sis?.ok && sis.ram ? `${gb(sis.ram.usada)} / ${gb(sis.ram.total)} GB` : "memoria del sistema"}</div>
          <Sparkline valores={historial.map((h) => h.ram)} max={100} color="var(--verde)" />
        </div>
      </section>

      <section className="secundarias">
        <div className="mini"><div className="etq">Sesiones bloqueadas</div><div className="valor" style={{ color: db && db.sesionesBloqueadas > 0 ? "var(--rojo)" : undefined }}>{db?.sesionesBloqueadas ?? "–"}</div></div>
        <div className="mini"><div className="etq">Locks no concedidos</div><div className="valor" style={{ color: db && db.locksNoConcedidos > 0 ? "var(--rojo)" : undefined }}>{db?.locksNoConcedidos ?? "–"}</div></div>
        <div className="mini"><div className="etq">Swap</div><div className="valor" style={{ color: colorPct(sis?.ok ? sis.swap?.porcentaje : null) }}>{sis?.ok && sis.swap ? `${sis.swap.porcentaje.toFixed(1)} %` : "–"}</div></div>
        <div className="mini"><div className="etq">WAL generado</div><div className="valor">{db?.wal ? `${(db.wal.bytes / 1024 ** 2).toFixed(0)} MB` : "–"}</div></div>
      </section>

      <section className="grilla">
        {MECS.map((ui) => {
          const st = estado.find((s) => s.mecanismo === ui.id);
          const corriendo = st?.estado === "corriendo";
          const p = corriendo && st ? st.params : params?.[ui.id];
          const lim = config?.limites;
          const avance = st && st.params.duracion > 0 ? Math.min(100, (st.transcurridoS / st.params.duracion) * 100) : 0;
          return (
            <article className="card" key={ui.id}>
              <div className="cab">
                <h2>{ui.titulo}</h2>
                <span className={`badge ${st?.estado ?? ""}`}>{st ? st.estado : "inactivo"}</span>
              </div>
              <p className="desc">{ui.descripcion}</p>
              <p className="obs">Observar → {ui.observar}</p>

              {p && lim && (
                <div className="form">
                  <label>Conexiones
                    <input type="number" min={lim.conexiones.min} max={lim.conexiones.max} value={p.conexiones} disabled={corriendo}
                      onChange={(e) => cambiar(ui.id, "conexiones", Number(e.target.value))} />
                  </label>
                  <label>Duración (s)
                    <input type="number" min={lim.duracion.min} max={lim.duracion.max} value={p.duracion} disabled={corriendo}
                      onChange={(e) => cambiar(ui.id, "duracion", Number(e.target.value))} />
                  </label>
                  <label>{ui.loteLabel ?? "Lote (no aplica)"}
                    <input type="number" min={lim.lote.min} max={lim.lote.max} value={p.lote} disabled={corriendo || !ui.loteLabel}
                      onChange={(e) => cambiar(ui.id, "lote", Number(e.target.value))} />
                  </label>
                  {ui.id === "lock-contention" && (
                    <label>Retención del lock (ms)
                      <input type="number" min={lim.retencionMs.min} max={lim.retencionMs.max} value={p.retencionMs ?? 500} disabled={corriendo}
                        onChange={(e) => cambiar(ui.id, "retencionMs", Number(e.target.value))} />
                    </label>
                  )}
                  {ui.id === "http-flood" && (
                    <label className="ancho">URL objetivo
                      <input list="objetivos-http" value={p.url ?? config?.httpTarget ?? ""} disabled={corriendo}
                        onChange={(e) => cambiar(ui.id, "url", e.target.value)} />
                    </label>
                  )}
                </div>
              )}

              <div className="botones">
                <button className="primario" onClick={() => iniciar(ui.id)} disabled={!params || corriendo}>Iniciar</button>
                <button className="peligro" onClick={() => detener(ui.id)} disabled={!corriendo}>Detener</button>
              </div>

              {st && (
                <>
                  <div className="barra"><div style={{ width: `${corriendo ? avance : st.estado === "terminado" ? 100 : avance}%` }} /></div>
                  <div className="stats">
                    <div><span className="etq">Restante</span><span className="v">{st.restanteS} s</span></div>
                    <div><span className="etq">Operaciones</span><span className="v">{st.operaciones.toLocaleString()}</span></div>
                    <div><span className="etq">Ops/s</span><span className="v">{st.opsPorSeg}</span></div>
                    <div><span className="etq">Unidades</span><span className="v">{st.unidades.toLocaleString()}</span></div>
                    <div><span className="etq">Latencia media</span><span className="v">{st.latenciaMediaMs} ms</span></div>
                    <div><span className="etq">Latencia p95</span><span className="v">{st.latenciaP95Ms} ms</span></div>
                    <div><span className="etq">Latencia máx</span><span className="v">{st.latenciaMaxMs} ms</span></div>
                    <div><span className="etq">Errores</span><span className="v" style={{ color: st.errores ? "var(--rojo)" : undefined }}>{st.errores}</span></div>
                  </div>
                  {st.ultimoError && <div className="err">Último error: {st.ultimoError}</div>}
                </>
              )}
            </article>
          );
        })}
      </section>

      <datalist id="objetivos-http">
        {OBJETIVOS_HTTP.map((o) => <option key={o.url} value={o.url}>{o.label}</option>)}
      </datalist>

      {sis?.ok && sis.procesos && (
        <section className="procesos">
          <h3>Procesos que más CPU consumen (monitor)</h3>
          <table>
            <thead><tr><th>PID</th><th>Proceso</th><th>CPU %</th><th>RAM %</th></tr></thead>
            <tbody>
              {sis.procesos.map((x) => (
                <tr key={x.pid}><td className="mono">{x.pid}</td><td className="mono">{x.nombre}</td><td>{x.cpu}</td><td>{x.ram}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
