-- Se ejecuta SOLO la primera vez, cuando el volumen pgdata está vacío.
-- La base de datos y el usuario principal los crea la imagen con las variables del .env.

CREATE TABLE IF NOT EXISTS integrantes (
    id      SERIAL PRIMARY KEY,
    nombre  VARCHAR(100) NOT NULL,
    codigo  VARCHAR(20),
    rol     VARCHAR(100)
);

INSERT INTO integrantes (nombre, codigo, rol) VALUES
    ('Andrés David Perea Ríos', '2559770', 'Base e infraestructura'),
    ('Santiago Romero Restrepo', '2559949', 'Servicios de datos y desarrollo'),
    ('Jhon Kennedy Isaza Velez', '2559887', 'App de monitoreo');

-- Usuario adicional de solo lectura (ejemplo de gestión de usuarios y permisos)
CREATE ROLE lector WITH LOGIN PASSWORD 'lector_pass';
GRANT CONNECT ON DATABASE entorno_db TO lector;
GRANT USAGE ON SCHEMA public TO lector;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO lector;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO lector;
