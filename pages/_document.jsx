import { Html, Head, Main, NextScript } from 'next/document'
export default function Document() {
  return (
    <Html lang="ko">
      <Head>
        <link rel="icon" href="/ink.svg" />
        <link rel="stylesheet" href="/font.css" />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
