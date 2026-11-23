import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import '@fontsource-variable/saira/wdth.css'
import '@fontsource-variable/martian-mono/wdth.css'
import './styles/index.css'
import App from './App'

// The hero enters once on load. Set from this module rather than an
// inline head script, which the Content Security Policy does not allow.
document.documentElement.classList.add('m-enter')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
