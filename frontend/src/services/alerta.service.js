import { api } from './api'

export const alertaService = {
  listar: (filtros) => api.get('/alertas', filtros),
  marcarComoLido: (id) => api.patch(`/alertas/${id}/lido`),
}
