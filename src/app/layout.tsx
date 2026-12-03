import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Kanit, Mitr, Prompt } from "next/font/google";
import "./globals.css";

const prompt = Prompt({ weight: ["400", "500", "600"], subsets: ["thai", "latin"], display: "swap", variable: "--font-prompt" });
const kanit = Kanit({ weight: ["500", "600"], subsets: ["thai", "latin"], display: "swap", variable: "--font-kanit" });
const mitr = Mitr({ weight: "500", subsets: ["thai", "latin"], display: "swap", variable: "--font-mitr", preload: false });

export const metadata: Metadata = {
  title: "Trading Journal",
  description: "Private trading journal for you and your friends.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="th" className={`${prompt.variable} ${kanit.variable} ${mitr.variable}`}>
      <body>{children}</body>
    </html>
  );
}
