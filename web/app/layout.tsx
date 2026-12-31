import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

// No stand-in font: symbols Geist lacks (▲ ▼ ★) must fall to the system font, as in the designs.
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  adjustFontFallback: false,
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  adjustFontFallback: false,
});

const DESCRIPTION = "Equal highs and equal lows across 25 markets and five timeframes, ranked on one page.";

export const metadata: Metadata = {
  // The address links and previews are built from.
  metadataBase: new URL("https://www.bs-liquidity.com"),
  title: "BS Liquidity",
  description: DESCRIPTION,
  openGraph: { title: "BS Liquidity", description: DESCRIPTION, url: "/", siteName: "BS Liquidity", type: "website" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
