/** Entry for the development-only car lab (lab.html). */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import Lab from './Lab'

createRoot(document.getElementById('lab')!).render(
  <StrictMode>
    <Lab />
  </StrictMode>,
)
