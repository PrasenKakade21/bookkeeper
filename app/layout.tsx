import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import { SerwistProvider } from "@serwist/turbopack/react";
import "./globals.css";
import { BooksProvider } from "@/store/books";
import AutoSync from "@/components/AutoSync";
import CommandPalette from "@/components/CommandPalette";
import DbErrorToast from "@/components/DbErrorToast";
import DbRoleBadge from "@/components/DbRoleBadge";
import { ThemeProvider } from "@/components/ThemeProvider";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import OnboardingGate from "@/components/OnboardingGate";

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
    <html
      lang="en"
      className={`${serif.variable} ${sans.variable} h-full antialiased`}
      // The blocking theme boot script below sets data-theme/data-accent on
      // this element pre-paint (no flash), so the hydrated DOM always
      // carries attributes SSR didn't render — expected, not a mismatch.
      suppressHydrationWarning
    >
      <head>
        {/* Apply the saved theme before first paint (no flash). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full bg-cream-50 font-sans text-ink-900">
        <SerwistProvider swUrl="/serwist/sw.js">
          <ThemeProvider>
            <BooksProvider>
              <AutoSync />
              <DbErrorToast />
              <DbRoleBadge />
              <CommandPalette />
              <OnboardingGate>{children}</OnboardingGate>
            </BooksProvider>
          </ThemeProvider>
        </SerwistProvider>
      </body>
    </html>
  );
}
