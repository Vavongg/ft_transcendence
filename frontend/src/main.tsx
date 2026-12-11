import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { BrowserRouter } from 'react-router-dom'
import App from './App.tsx'
import { AuthProvider } from './context/authProvider.tsx'
import { LobbyProvider } from './context/lobbyProvider.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <LobbyProvider>
          <App />
        </LobbyProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
