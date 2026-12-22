import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PremCast PL — Sistema Personal de Predicciones Premier League",
  description:
    "Laboratorio personal de predicciones de la Premier League con asistente estadístico Poisson, Banker x2, tabla oficial en vivo y análisis de rendimiento.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark" suppressHydrationWarning>
      <body className="pl-pitch-bg antialiased selection:bg-[#00ff85] selection:text-[#240028]">
        {children}
      </body>
    </html>
  );
}
