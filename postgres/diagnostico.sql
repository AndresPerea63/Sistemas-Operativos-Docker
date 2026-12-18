SELECT state, count(*)
FROM pg_stat_activity
WHERE backend_type = 'client backend' AND pid <> pg_backend_pid()
GROUP BY state;

SELECT application_name, state, count(*)
FROM pg_stat_activity
WHERE application_name LIKE 'stress-%' 
  AND backend_type = 'client backend'
GROUP BY application_name, state ORDER BY application_name, state;

SELECT pid, application_name, now() - query_start AS duration, state, wait_event_type, wait_event, left(query, 80) AS query
FROM pg_stat_activity
WHERE state != 'idle' AND pid <> pg_backend_pid() ORDER BY duration DESC;

SELECT pid, application_name, wait_event, pg_blocking_pids(pid) AS bloqueado_por,
       now() - query_start AS esperando, left(query, 80) AS query
FROM pg_stat_activity WHERE wait_event_type = 'Lock';

SELECT pid, locktype, relation::regclass, mode, granted FROM pg_locks WHERE NOT granted;

SELECT pid, application_name, state, wait_event, now() - xact_start AS transaccion_abierta, left(query, 80) AS query
FROM pg_stat_activity
WHERE pid IN (SELECT unnest(pg_blocking_pids(pid)) FROM pg_stat_activity WHERE wait_event_type = 'Lock');

SELECT wal_records, wal_bytes, pg_size_pretty(wal_bytes) AS wal_tamano FROM pg_stat_wal;

SELECT relname AS tabla, n_live_tup AS filas, pg_size_pretty(pg_total_relation_size(relid)) AS tamano
FROM pg_stat_user_tables WHERE relname LIKE 'stress\_%' ORDER BY relname;
