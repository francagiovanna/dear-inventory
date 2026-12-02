// Guarda o token JWT da sessão.
// DECISÃO: o back-end entrega o token no corpo do login (Authorization: Bearer), então o front
// o mantém em memória e em sessionStorage (some ao fechar a aba). Isto NÃO é banco de dados:
// só dados operacionais (produtos, estoque, despesas...) são proibidos no navegador.
// Alternativa mais segura (cookie HttpOnly) exige mudança no back-end: ver docs/DECISOES.md.
const CHAVE = 'dear-sessao'
let token = null

export function lerToken() {
  if (token) return token
  try {
    token = sessionStorage.getItem(CHAVE)
  } catch {
    token = null
  }
  return token || null
}

export function salvarToken(novo) {
  // Token vazio não é sessão: evita guardar "undefined" ou string vazia
  if (!novo || typeof novo !== 'string') {
    limparToken()
    return
  }
  token = novo
  try {
    sessionStorage.setItem(CHAVE, novo)
  } catch {
    // sessionStorage indisponível: a sessão vale só até recarregar a página
  }
}

export function limparToken() {
  token = null
  try {
    sessionStorage.removeItem(CHAVE)
  } catch {
    // ignora
  }
}

// Data de expiração (ms desde 1970) lida do "exp" do JWT; null se não der para ler.
// Serve só para a interface avisar/deslogar a tempo: quem valida de verdade é o servidor.
export function expiracaoDoToken(t = lerToken()) {
  try {
    let parte = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    parte += '='.repeat((4 - (parte.length % 4)) % 4) // JWT vem em base64url, sem o "=" do final
    const json = decodeURIComponent(
      atob(parte).split('').map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join('')
    )
    const { exp } = JSON.parse(json)
    return typeof exp === 'number' ? exp * 1000 : null
  } catch {
    return null
  }
}

export function tokenExpirado(t = lerToken()) {
  const exp = expiracaoDoToken(t)
  return exp !== null && exp <= Date.now()
}