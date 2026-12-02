import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import AuthLayout from '../components/AuthLayout'
import Icon from '../components/Icon'
import { mensagemDeErro } from '../services/api'

export default function Login() {
  const { user, carregando, aviso, limparAviso, entrar } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [ver, setVer] = useState(false)
  const [erro, setErro] = useState('')
  const [ajuda, setAjuda] = useState(false)
  const [enviando, setEnviando] = useState(false)

  async function enviar(e) {
    e.preventDefault()
    setErro('')

    if (!email.trim() || !senha) {
      setErro('Informe login e senha.')
      return
    }

    if (enviando) return
    setEnviando(true)
    limparAviso()

    try {
      await entrar(email.trim(), senha)
      navigate('/', { replace: true })
    } catch (err) {
      setErro(mensagemDeErro(err))
    } finally {
      setEnviando(false)
    }
  }

  // Já autenticado (ex.: voltou para /login): vai direto ao painel.
  if (!carregando && user) return <Navigate to="/" replace />

  return (
    <AuthLayout>
      <form className="login-card" onSubmit={enviar} noValidate>
        <h1>Bem-vindo de volta</h1>
        <p className="sub">Acesse sua conta para continuar</p>

        <label htmlFor="email">Login</label>
        <div className="login-input">
          <Icon nome="user" size={20} />
          <input
            id="email"
            type="text"
            autoComplete="username"
            autoFocus
            maxLength={254}
            placeholder="Digite seu login"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <label htmlFor="senha">Senha</label>
        <div className="login-input">
          <Icon nome="lock" size={20} />
          <input
            id="senha"
            type={ver ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Digite sua senha"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
          <button
            type="button"
            className="icon-btn login-eye"
            onClick={() => setVer(!ver)}
            title={ver ? 'Ocultar senha' : 'Mostrar senha'}
            aria-label={ver ? 'Ocultar senha' : 'Mostrar senha'}
          >
            <Icon nome={ver ? 'eye' : 'eyeoff'} size={20} />
          </button>
        </div>

        <div className="login-row">
          <button type="button" className="link" onClick={() => setAjuda(!ajuda)}>
            Esqueceu sua senha?
          </button>
        </div>
        {ajuda && <div className="login-help">Para redefinir sua senha, fale com o administrador do sistema.</div>}
        {aviso && !erro && <div className="login-help" role="status">{aviso}</div>}
        {erro && <div className="err" role="alert" style={{ margin: '0 0 14px' }}>{erro}</div>}

        <button type="submit" className="btn login-btn" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
          {!enviando && <Icon nome="arrow" size={20} />}
        </button>

        <p className="login-note">Não tem uma conta? <Link to="/cadastro">Saiba como obter acesso</Link></p>
      </form>
    </AuthLayout>
  )
}