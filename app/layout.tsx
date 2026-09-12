import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import { SerwistProvider } from "@serwist/turbopack/react";
import "./globals.css";
import { BooksProvider } from "@/store/books";

const serif = Fraunces({
  variable: "--font-serif",
  subsets: ["latin"],
  display: "swap",
});

const sans = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  applicationName: "Bookkeeper",
  title: "Bookkeeper — a calm personal book ledger",
  description: "Track what you read, reading, and want to read. A calmer mind, one book at a time.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Bookkeeper",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#435c46",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} h-full antialiased`}>
      <body className="min-h-full bg-cream-50 font-sans text-ink-900">
        <SerwistProvider swUrl="/serwist/sw.js">
          <BooksProvider>{children}</BooksProvider>
        </SerwistProvider>
      </body>
    </html>
  );
}
