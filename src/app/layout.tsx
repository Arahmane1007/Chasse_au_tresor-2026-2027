import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "La Piste de la Hyène",
  description: "Chasse au trésor du Département Génie Informatique de l’ESP Dakar.",
};

export const viewport: Viewport = {
  themeColor: "#112e24",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
