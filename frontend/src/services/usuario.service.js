import { api } from './api'

// Somente ADMIN (o back-end também confere).
export const usuarioService = {
  listar: (filtros) => api.get('/usuarios', filtros),
  buscar: (id) => api.get(`/usuarios/${id}`),
  criar: (dados) => api.post('/usuarios', dados),
  atualizar: (id, dados) => api.patch(`/usuarios/${id}`, dados),
  redefinirSenha: (id, dados) => api.patch(`/usuarios/${id}/senha`, dados),
}
