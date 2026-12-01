import { api } from './api'

export const categoriaService = {
  listar: (filtros) => api.get('/categorias', filtros),
  criar: (dados) => api.post('/categorias', dados),
  atualizar: (id, dados) => api.patch(`/categorias/${id}`, dados),
}
