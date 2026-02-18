import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Image Generator — Replicate",
  description: "Generate images with Replicate AI models",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body className="antialiased">{children}</body>
    </html>
  );
}
