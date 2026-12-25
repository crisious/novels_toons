import { routes } from '../src/catalog.mjs'
export { default } from './index'
export function getStaticPaths() {
  return {
    paths: routes.slice(1).map((path) => ({ params: { path: path.split('/').filter(Boolean) } })),
    fallback: false,
  }
}
export function getStaticProps({ params }) {
  return { props: { path: '/' + params.path.join('/') + '/' } }
}
