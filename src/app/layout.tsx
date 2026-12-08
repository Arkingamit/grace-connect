import type { Metadata, Viewport } from "next";
import { Inter, Montserrat, Outfit, Playfair_Display } from "next/font/google";
import Providers from "./providers";
import "@/index.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-body",
});

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-heading",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  style: "italic",
  weight: "500",
  variable: "--font-lets",
});

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: "800",
  variable: "--font-connect",
});

export const metadata: Metadata = {
  title: "Grace Community Church - Where Hearts Unite",
  description:
    "Join Grace Community Church for worship, fellowship, and spiritual growth. Live streaming, prayer wall, events, and more.",
  keywords:
    "church, faith, worship, community, prayer, events, live stream, spiritual growth",
  authors: [{ name: "Grace Community Church" }],
  openGraph: {
    title: "Grace Community Church - Where Hearts Unite",
    description:
      "A welcoming community where faith grows, hearts connect, and lives are transformed through God's love.",
    type: "website",
    images: ["https://graceconnect-psi.vercel.app/logo2.png"],
  },
  twitter: {
    card: "summary_large_image",
    site: "@lovable_dev",
    images: ["https://graceconnect-psi.vercel.app/logo2.png"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#FAF7F2",
  interactiveWidget: "resizes-content",
};

import { PublicLayoutWrapper } from "@/components/ui/public-layout-wrapper";
import GlassFilter from "@/components/ui/glass-filter";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${outfit.variable} ${playfair.variable} ${montserrat.variable}`} suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/manifest.json" />
      </head>
      <body>
        <GlassFilter />
        <Providers>
          <PublicLayoutWrapper>
            {children}
          </PublicLayoutWrapper>
        </Providers>
      </body>
    </html>
  );
}
