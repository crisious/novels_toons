import "./globals.css";
import Header from "@/components/Header";
import CookieBanner from "@/components/CookieBanner";
import Footer from "@/components/Footer";
import { Suspense } from "react";

export const metadata = {
  title: "Novels&Toons - 직접 쓰고 연재하는 나만의 AI 소설·웹툰",
  description: "집필실에서 쓴 소설을 그대로 가져와 연재하는 나만의 AI 허용 웹소설·웹툰 사이트.",
  icons: { icon: `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/favicon.ico` },
};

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
