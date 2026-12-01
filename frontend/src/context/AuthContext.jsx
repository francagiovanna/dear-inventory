import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { authService } from '../services/auth.service'
import { EVENTO_SESSAO_EXPIRADA } from '../services/api'
import { expiracaoDoToken, lerToken, limparToken, salvarToken, tokenExpirado } from '../services/sessao'

const Ctx = createContext(null)
const MSG_EXPIRADA = 'Sua sessão expirou. Entre novamente.'
const MAX_TIMEOUT = 2 ** 31 - 1

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  // Com token salvo, ainda é preciso confirmar com o servidor quem é o usuário (ao recarregar a página).
  const [carregando, setCarregando] = useState(() => !!lerToken())
  const [aviso, setAviso] = useState('')

  const encerrar = useCallback((mensagem = '') => {
    limparToken()
    setUser(null)
    setAviso(mensagem)
  }, [])

  // Recupera a sessão ao abrir/atualizar a página (GET /auth/me).
  useEffect(() => {
    const token = lerToken()
    if (!token) { setCarregando(false); return undefined }
    if (tokenExpirado(token)) {
      encerrar(MSG_EXPIRADA)
      setCarregando(false)
      return undefined
    }
    let ativo = true
    authService.me()
      .then((u) => { if (ativo) setUser(u) })
      .catch(() => { /* 401 já limpa a sessão em api.js; falha de rede deixa o usuário no login */ })
      .finally(() => { if (ativo) setCarregando(false) })
    return () => { ativo = false }
  }, [encerrar])

  // Servidor respondeu 401 em qualquer chamada: volta ao login.
  useEffect(() => {
    const aoExpirar = () => encerrar(MSG_EXPIRADA)
    window.addEventListener(EVENTO_SESSAO_EXPIRADA, aoExpirar)
    return () => window.removeEventListener(EVENTO_SESSAO_EXPIRADA, aoExpirar)
  }, [encerrar])

  // Desloga no instante em que o token vence (e confere ao voltar para a aba).
  useEffect(() => {
    if (!user) return undefined
    const exp = expiracaoDoToken()
    if (exp === null) return undefined
    const conferir = () => { if (tokenExpirado()) encerrar(MSG_EXPIRADA) }
    const timer = setTimeout(conferir, Math.min(Math.max(exp - Date.now(), 0), MAX_TIMEOUT))
    document.addEventListener('visibilitychange', conferir)
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', conferir) }
  }, [user, encerrar])

  // Lança ApiError em caso de falha (o Login mostra a mensagem do servidor).
  const entrar = useCallback(async (login, senha) => {
    const { token, usuario } = await authService.login(login, senha)
    salvarToken(token)
    setAviso('')
    setUser(usuario)
    return true
  }, [])

  const sair = useCallback(() => encerrar(''), [encerrar])

  // PATCH /auth/senha. Lança ApiError (SENHA_ATUAL_INCORRETA, SENHA_IGUAL_ATUAL, VALIDACAO...).
  const trocarSenha = useCallback((senhaAtual, novaSenha) => authService.trocarSenha({ senhaAtual, novaSenha }), [])

  const limparAviso = useCallback(() => setAviso(''), [])

  const valor = useMemo(
    () => ({ user, carregando, aviso, limparAviso, entrar, sair, trocarSenha }),
    [user, carregando, aviso, limparAviso, entrar, sair, trocarSenha]
  )
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export const useAuth = () => useContext(Ctx)
