-- Consultas de diagnóstico para correr en psql o pgAdmin MIENTRAS hay carga.
--   docker exec -it postgres psql -U admin -d entorno_db -f /dev/stdin < postgres/diagnostico.sql
-- (o copiar y pegar una a una en la Query Tool de pgAdmin)

-- 1) Conexiones agrupadas por estado
SELECT state, count(*) FROM pg_stat_activity WHERE backend_type = 'client backend' GROUP BY state;

-- 2) Qué mecanismo abrió cuántas conexiones (application_name = stress-http/query/insert/lock)
SELECT application_name, state, count(*)
FROM pg_stat_activity WHERE application_name LIKE 'stress-%'
GROUP BY application_name, state ORDER BY application_name, state;

-- 3) Consultas en ejecución, de la más antigua a la más reciente
SELECT pid, application_name, now() - query_start AS duration, state, wait_event_type, wait_event, left(query, 80) AS query
FROM pg_stat_activity
WHERE state != 'idle' AND pid <> pg_backend_pid() ORDER BY duration DESC;

-- 4) Sesiones ESPERANDO un lock y quién las bloquea
--    (en PostgreSQL no existe el estado 'lock wait': se ve como state='active' + wait_event_type='Lock')
SELECT pid, application_name, wait_event, pg_blocking_pids(pid) AS bloqueado_por,
       now() - query_start AS esperando, left(query, 80) AS query
FROM pg_stat_activity WHERE wait_event_type = 'Lock';

-- 5) Locks pedidos y no concedidos (pg_locks)
SELECT pid, locktype, relation::regclass, mode, granted FROM pg_locks WHERE NOT granted;

-- 6) Quién retiene el lock: sesiones bloqueantes
SELECT pid, application_name, state, wait_event, now() - xact_start AS transaccion_abierta, left(query, 80) AS query
FROM pg_stat_activity
WHERE pid IN (SELECT unnest(pg_blocking_pids(pid)) FROM pg_stat_activity WHERE wait_event_type = 'Lock');

-- 7) Escritura al WAL (Insert Flood): ejecutar dos veces y comparar wal_bytes
SELECT wal_records, wal_bytes, pg_size_pretty(wal_bytes) AS wal_tamano FROM pg_stat_wal;

-- 8) Tamaño de las tablas de prueba
SELECT relname AS tabla, n_live_tup AS filas, pg_size_pretty(pg_total_relation_size(relid)) AS tamano
FROM pg_stat_user_tables WHERE relname LIKE 'stress\_%' ORDER BY relname;

-- 9) Acción de recuperación: cancelar consultas activas de más de 30 s (del enunciado)
-- SELECT pg_cancel_backend(pid) FROM pg_stat_activity
-- WHERE state = 'active' AND query_start < now() - interval '30 seconds' AND pid <> pg_backend_pid();
