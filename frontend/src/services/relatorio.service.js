import { api } from './api'

export const relatorioService = {
  consultar: (tipo, filtros) => api.get(`/relatorios/${tipo}`, filtros),
}
