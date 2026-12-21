import type { Metadata } from "next";
import { Hanken_Grotesk } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { AppShell } from "@/components/AppShell";
import { SettingsProvider } from "@/components/SettingsProvider";
import { DISPLAY_PREFS_SCRIPT } from "@/lib/displayPrefs";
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
    // The script below sets data attributes here before React loads.
    <html lang="en" className={body.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: DISPLAY_PREFS_SCRIPT }} />
      </head>
      <body>
        <SettingsProvider>
          <AppShell>{children}</AppShell>
        </SettingsProvider>
        <Analytics />
      </body>
    </html>
  );
}
