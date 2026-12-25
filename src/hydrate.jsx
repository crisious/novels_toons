import { hydrateRoot } from 'react-dom/client'
import Site from './Site'
const root = document.getElementById('root')
hydrateRoot(root, <Site path={root.dataset.path} />)
