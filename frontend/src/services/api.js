import { lerToken, limparToken } from './sessao'

// URL base da API vem do ambiente (.env: VITE_API_URL). Sem ela, usa o mesmo domínio em /api.
export const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '')
const TIMEOUT_MS = 30000

// Evento disparado quando o servidor diz que a sessão não vale mais (401).
export const EVENTO_SESSAO_EXPIRADA = 'dear:sessao-expirada'

// Mensagens padrão por status, usadas quando o servidor não manda texto.
const MENSAGENS = {
  0: 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
  400: 'Dados inválidos. Revise as informações e tente novamente.',
  401: 'Sua sessão expirou. Entre novamente.',
  403: 'Você não tem permissão para esta ação.',
  404: 'Registro não encontrado.',
  409: 'Esta operação entra em conflito com os dados atuais.',
  423: 'Acesso bloqueado temporariamente. Tente novamente em alguns minutos.',
  429: 'Muitas requisições em pouco tempo. Aguarde um instante e tente de novo.',
  500: 'Erro interno do servidor. Tente novamente em instantes.',
}

// Formato de erro do back-end: { erro, detalhes?: [{ campo, mensagem }], codigo }
export class ApiError extends Error {
  constructor({ status = 0, codigo = null, mensagem, detalhes = null }) {
    super(mensagem || MENSAGENS[status] || 'Erro inesperado.')
    this.name = 'ApiError'
    this.status = status
    this.codigo = codigo
    this.detalhes = detalhes
  }
}

// Texto pronto para mostrar ao usuário (inclui o 1º detalhe de validação, se houver).
export function mensagemDeErro(erro) {
  if (!(erro instanceof ApiError)) return 'Ocorreu um erro inesperado. Tente novamente.'
  const d = Array.isArray(erro.detalhes) ? erro.detalhes[0] : null
  return d?.mensagem && erro.status === 400 ? `${erro.message} ${d.mensagem}.`.replace('..', '.') : erro.message
}

function montarUrl(caminho, query) {
  const url = `${API_URL}${caminho.startsWith('/') ? '' : '/'}${caminho}`
  if (!query) return url
  const params = new URLSearchParams()
  Object.entries(query).forEach(([chave, valor]) => {
    if (valor === undefined || valor === null || valor === '') return
    params.append(chave, String(valor))
  })
  const texto = params.toString()
  return texto ? `${url}?${texto}` : url
}

async function lerCorpo(resposta) {
  if (resposta.status === 204) return null
  const texto = await resposta.text()
  if (!texto) return null
  try {
    return JSON.parse(texto)
  } catch {
    return null // resposta não-JSON (ex.: página de erro de proxy)
  }
}

async function enviar(metodo, url, { body, auth, tokenUsado }) {
  const controle = new AbortController()
  const timer = setTimeout(() => controle.abort(), TIMEOUT_MS)
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth && tokenUsado) headers.Authorization = `Bearer ${tokenUsado}`

  let resposta
  try {
    resposta = await fetch(url, {
      method: metodo,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controle.signal,
    })
  } catch (e) {
    const mensagem = e?.name === 'AbortError'
      ? 'O servidor demorou demais para responder. Tente novamente.'
      : undefined
    throw new ApiError({ status: 0, mensagem })
  } finally {
    clearTimeout(timer)
  }

  const dados = await lerCorpo(resposta)
  if (resposta.ok) return dados

  const erro = new ApiError({
    status: resposta.status,
    codigo: dados?.codigo ?? null,
    mensagem: dados?.erro,
    detalhes: dados?.detalhes ?? null,
  })

  // 401 = token ausente/expirado/inválido: encerra a sessão. Exceção: login errado é erro de formulário.
  // Só age se o token enviado ainda é o atual (evita derrubar uma sessão nova por resposta atrasada).
  if (resposta.status === 401 && auth && erro.codigo !== 'CREDENCIAIS_INVALIDAS' && tokenUsado === lerToken()) {
    limparToken()
    window.dispatchEvent(new Event(EVENTO_SESSAO_EXPIRADA))
  }
  throw erro
}

// Consultas (GET) idênticas e simultâneas compartilham a mesma requisição.
const emAndamento = new Map()

export function requisitar(metodo, caminho, { query, body, auth = true } = {}) {
  const url = montarUrl(caminho, query)
  const tokenUsado = auth ? lerToken() : null
  const opcoes = { body, auth, tokenUsado }

  if (metodo !== 'GET') return enviar(metodo, url, opcoes)

  const chave = `${tokenUsado || ''}|${url}`
  if (!emAndamento.has(chave)) {
    const p = enviar(metodo, url, opcoes).finally(() => emAndamento.delete(chave))
    emAndamento.set(chave, p)
  }
  return emAndamento.get(chave)
}

export const api = {
  get: (caminho, query, opcoes) => requisitar('GET', caminho, { query, ...opcoes }),
  post: (caminho, body, opcoes) => requisitar('POST', caminho, { body: body ?? {}, ...opcoes }),
  patch: (caminho, body, opcoes) => requisitar('PATCH', caminho, { body: body ?? {}, ...opcoes }),
  delete: (caminho, opcoes) => requisitar('DELETE', caminho, opcoes),
}
