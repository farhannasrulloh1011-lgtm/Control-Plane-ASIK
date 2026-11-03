import "./globals.css";
import type { Metadata } from "next";
import { Hanken_Grotesk, Inter } from "next/font/google";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const hanken = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-hanken" });

export const metadata: Metadata = {
  title: "ASIK Control Plane",
  description: "Admin panel - lisensi, sekolah, heartbeat",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className={`${inter.variable} ${hanken.variable}`}>
      <body>{children}</body>
    </html>
  );
}
