import { api } from './api'

export const produtoService = {
  listar: (filtros) => api.get('/produtos', filtros),
  buscar: (id) => api.get(`/produtos/${id}`),
  criar: (dados) => api.post('/produtos', dados),
  atualizar: (id, dados) => api.patch(`/produtos/${id}`, dados), // inclui ativar/desativar
  excluir: (id) => api.delete(`/produtos/${id}`), // só ADMIN; produto com histórico deve ser desativado (RN-11)
}
