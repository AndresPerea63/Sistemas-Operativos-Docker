-- Se ejecuta SOLO la primera vez, cuando el volumen pgdata está vacío.
-- La base de datos y el usuario principal los crea la imagen con las variables del .env.

CREATE TABLE IF NOT EXISTS integrantes (
    id      SERIAL PRIMARY KEY,
    nombre  VARCHAR(100) NOT NULL,
    codigo  VARCHAR(20),
    rol     VARCHAR(100)
);

INSERT INTO integrantes (nombre, codigo, rol) VALUES
    ('Andrés David Perea Ríos', '2559770', 'Persona 1 - Base e infraestructura'),
    ('Integrante 2', NULL, 'Persona 2 - Datos y desarrollo'),
    ('Integrante 3', NULL, 'Persona 3 - App de monitoreo');

-- Usuario adicional de solo lectura (ejemplo de gestión de usuarios y permisos)
CREATE ROLE lector WITH LOGIN PASSWORD 'lector_pass';
GRANT CONNECT ON DATABASE entorno_db TO lector;
GRANT USAGE ON SCHEMA public TO lector;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO lector;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO lector;
