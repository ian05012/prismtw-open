import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ThemeProvider } from "@/lib/theme-context";
import { SnapshotProvider } from "@/lib/snapshot-context";
import { WorkspaceProvider } from "@/lib/workspace-context";
import { AppShell } from "@/components/AppShell";
import { MotionProvider } from "@/components/MotionPrimitives";
import { SEO_PAGES, SITE_INFO } from "@/config/siteCopy";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_INFO.url),
  title: {
    default: SEO_PAGES.home.title,
    template: `%s｜${SITE_INFO.name}`,
  },
  description: SEO_PAGES.home.description,
  keywords: [
    "PrismTW",
    "台股分析",
    "台股籌碼",
    "三大法人買賣超",
    "台股ETF",
    "台股族群關聯圖譜",
    "多因子篩選",
    "市場寬度",
  ],
  openGraph: {
    type: "website",
    locale: "zh_TW",
    siteName: SITE_INFO.name,
    title: SEO_PAGES.home.title,
    description: SEO_PAGES.home.description,
    images: [
      {
        url: `${SITE_INFO.url}${SITE_INFO.ogImage}`,
        width: 1200,
        height: 630,
        alt: `${SITE_INFO.name} 台股盤後數據工作台`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SEO_PAGES.home.title,
    description: SEO_PAGES.home.description,
    images: [`${SITE_INFO.url}${SITE_INFO.ogImage}`],
  },
  robots: {
    index: true,
    follow: true,
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: SITE_INFO.name,
  },
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F8FAFC" },
    { media: "(prefers-color-scheme: dark)", color: "#0B0E11" },
  ],
};

const THEME_INIT_SCRIPT = `(function(){try{var m=localStorage.getItem('prismtw_theme_v1')||localStorage.getItem('twquant_theme_mode_v1');document.documentElement.setAttribute('data-theme',m==='dark'?'dark':'light');}catch(e){document.documentElement.setAttribute('data-theme','light');}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant" data-theme="light" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Noto+Sans+TC:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <MotionProvider>
          <ThemeProvider>
            <SnapshotProvider>
              <WorkspaceProvider>
                <AppShell>{children}</AppShell>
              </WorkspaceProvider>
            </SnapshotProvider>
          </ThemeProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
