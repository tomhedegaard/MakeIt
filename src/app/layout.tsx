import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Schibsted_Grotesk } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import "./globals.css";
import CookieBanner from "@/components/marketing/CookieBanner";
import SWRegister from "@/components/pwa/SWRegister";
import NativeChrome from "@/components/native/NativeChrome";
import { COMPANY } from "@/lib/company";

// Nord (spec 2026-09-26 §4) has ONE typographic voice: Schibsted Grotesk in
// 400 and 500. Display, body and numerals are the same family, so a single
// next/font call feeds all three token stacks (see @theme inline in
// globals.css) and no surface can reach for a second font.
const sans = Schibsted_Grotesk({
  variable: "--font-sans-stack",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500"],
});

// Glas og Grafit (DESIGN.md) har også én stemme: Instrument Sans. Den
// ligger på <html>, fordi sheets portalleres til <body>; globals.css
// vælger den kun inde i et glas- eller grafit-scope (--font-ui).
// Variabel skrift: 400 og 500, og 600 til "HQ" i navnet.
const glas = Instrument_Sans({
  variable: "--font-glas-stack",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: COMPANY.product,
  description: `${COMPANY.product}: ${COMPANY.tagline} Made in Denmark.`,
  metadataBase: new URL(COMPANY.appUrl),
  openGraph: {
    title: COMPANY.product,
    description: COMPANY.tagline,
    type: "website",
  },
  robots: { index: false, follow: false },
  icons: {
    icon: [{ url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" }],
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: COMPANY.name,
  },
};

export const viewport: Viewport = {
  themeColor: "#FFFFFF",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();

  return (
    <html
      lang={locale}
      className={`${sans.variable} ${glas.variable} antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <NextIntlClientProvider>
          <SWRegister />
          <NativeChrome />
          {children}
          <CookieBanner />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
