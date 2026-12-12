import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/lib/sync";
import { PaletteProvider } from "@/components/command-palette";

export const metadata: Metadata = {
  title: { default: "PBI Quest", template: "%s · PBI Quest" },
  description: "Learn DAX, Power Query M, SQL, Python and R for Power BI with bite-sized, hands-on lessons.",
  applicationName: "PBI Quest",
  appleWebApp: { capable: true, title: "PBI Quest", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef1f4" },
    { media: "(prefers-color-scheme: dark)", color: "#0f151b" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Instrument+Sans:wght@400..700&family=JetBrains+Mono:wght@400;600;700&display=swap"
        />
      </head>
      <body className="min-h-full">
        <AuthProvider>
          <PaletteProvider>{children}</PaletteProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
