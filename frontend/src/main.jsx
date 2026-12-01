import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import { NotificacaoProvider } from './context/NotificacaoContext'
import './styles.css'

// Tema claro por padrão; a preferência visual (só ela) fica salva no navegador
try {
  document.documentElement.dataset.theme = localStorage.getItem('dear-tema') || 'light'
} catch {
  document.documentElement.dataset.theme = 'light'
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <NotificacaoProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </NotificacaoProvider>
    </BrowserRouter>
  </React.StrictMode>
)
