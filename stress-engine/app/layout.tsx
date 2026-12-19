import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Servidor bajo estrés | Dashboard",
  description: "Generador de carga controlada para Linux, Docker y PostgreSQL",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
