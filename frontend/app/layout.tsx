import type { Metadata } from "next";
<<<<<<< HEAD
import { Hanken_Grotesk } from "next/font/google";
=======
import { Inter, JetBrains_Mono, Titillium_Web } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
>>>>>>> 220fa627d0a7b9b950861685b16b6873285420fb
import { AppShell } from "@/components/AppShell";
import { SettingsProvider } from "@/components/SettingsProvider";
import "lenis/dist/lenis.css";
import "./globals.css";

// One family for everything: headings, interface text and data. Variable font,
// so no weight list. Numbers use its equal-width digits (font-mono in Tailwind).
const body = Hanken_Grotesk({
  subsets: ["latin", "latin-ext"],
  variable: "--font-body",
  display: "swap",
});

export const metadata: Metadata = {
  title: "GridMind: AI Race Analyst",
  description:
    "Ask questions about Formula 1 races in plain English. Answers come from stored timing data, never invented.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={body.variable}>
      <body>
        <SettingsProvider>
          <AppShell>{children}</AppShell>
        </SettingsProvider>
        <Analytics />
      </body>
    </html>
  );
}
