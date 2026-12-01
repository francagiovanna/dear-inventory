import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { MENU } from './config/menu'
import Layout from './components/Layout'
import Login from './pages/Login'
import Cadastro from './pages/Cadastro'
import Painel from './pages/Painel'
import Produtos from './pages/Produtos'
import Estoque from './pages/Estoque'
import Financeiro from './pages/Financeiro'
import Relatorios from './pages/Relatorios'
import Usuarios from './pages/Usuarios'
import Alertas from './pages/Alertas'

const PAGINAS = {
  '/': <Painel />,
  '/alertas': <Alertas />,
  '/produtos': <Produtos />,
  '/estoque': <Estoque />,
  '/financeiro': <Financeiro />,
  '/relatorios': <Relatorios />,
  '/usuarios': <Usuarios />,
}

// Bloqueia rota sem login ou sem o perfil certo (RF-01, RF-05).
// Isto só organiza a navegação: a autorização de verdade é feita pela API em cada requisição (RNF-04).
function Protegida({ perfis, children }) {
  const { user, carregando } = useAuth()
  if (carregando) return <div className="splash">Carregando…</div>
  if (!user) return <Navigate to="/login" replace />
  if (perfis && !perfis.includes(user.perfil)) return <Navigate to="/" replace />
  return children
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/cadastro" element={<Cadastro />} />
      <Route element={<Protegida><Layout /></Protegida>}>
        {MENU.map((m) => (
          <Route
            key={m.to}
            path={m.to}
            element={<Protegida perfis={m.perfis}>{PAGINAS[m.to]}</Protegida>}
          />
        ))}
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}