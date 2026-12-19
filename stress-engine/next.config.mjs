/** @type {import('next').NextConfig} */
const nextConfig = {
  // Imagen Docker mínima: .next/standalone contiene server.js y solo lo necesario.
  output: "standalone",
  experimental: {
    // Permite instrumentation.ts (crea las tablas de prueba al arrancar).
    instrumentationHook: true,
    // "pg" se carga desde node_modules en el servidor, sin pasar por webpack.
    serverComponentsExternalPackages: ["pg"],
  },
};

export default nextConfig;
