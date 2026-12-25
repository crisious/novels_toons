import Site from '../src/Site'
import Head from 'next/head'
export default function Page({ path = '/' }) {
  return (
    <>
      <Head>
        <title>Stories &amp; Ink · 웹소설과 웹툰</title>
      </Head>
      <Site path={path} />
    </>
  )
}
