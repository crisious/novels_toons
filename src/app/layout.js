import "./globals.css";
import Header from "@/components/Header";
import CookieBanner from "@/components/CookieBanner";
import Footer from "@/components/Footer";
import { Suspense } from "react";
import { buildSiteMetadata } from "@/lib/seo.mjs";

export const metadata = buildSiteMetadata(process.env.NEXT_PUBLIC_BASE_PATH || "");

export const viewport = { width: "device-width", initialScale: 1 };

const themeScript = `try{if(localStorage.getItem('mn_theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="antialiased">
        <Suspense fallback={<div className="h-24" />}>
          <Header />
        </Suspense>
        {children}
        <Footer />
        <CookieBanner />
      </body>
    </html>
  );
}
