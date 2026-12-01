import { api } from './api'

// POST /auth/login -> { token, usuario: { id, nome, cargo, login, perfil } }
export const authService = {
  login: (login, senha) => api.post('/auth/login', { login: login.trim(), senha }, { auth: false }),
  // GET /auth/me -> { id, nome, cargo, login, perfil, ativo, ... }
  me: () => api.get('/auth/me'),
  // PATCH /auth/senha -> 204
  trocarSenha: ({ senhaAtual, novaSenha }) => api.patch('/auth/senha', { senhaAtual, novaSenha }),
}
