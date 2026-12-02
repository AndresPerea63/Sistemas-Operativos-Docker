const express = require('express');
const { Pool } = require('pg');

const app = express();
const puerto = process.env.PORT || 3000;

const pool = new Pool({
  host: process.env.DB_HOST || 'postgres',
  port: 5432,
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB
});

app.get('/', (req, res) => {
  res.json({
    mensaje: 'La API está funcionando',
    hora: new Date()
  });
});

app.get('/salud', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ api: 'ok', base_de_datos: 'ok' });
  } catch (error) {
    res.status(500).json({ api: 'ok', base_de_datos: 'sin conexión' });
  }
});

app.get('/integrantes', async (req, res) => {
  try {
    const resultado = await pool.query('SELECT * FROM integrantes ORDER BY id');
    res.json(resultado.rows);
  } catch (error) {
    res.status(500).json({ error: 'No se pudo consultar la base de datos' });
  }
});

app.listen(puerto, () => {
  console.log(`API escuchando en el puerto ${puerto}`);
});