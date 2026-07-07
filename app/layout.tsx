import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Juez de sentadillas — Demo",
  description: "Demostración en tiempo real del juez automático de sentadillas de CrossFit (TFG).",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
