import { api } from './api'

export const painelService = {
  resumo: () => api.get('/painel/resumo'),
}
