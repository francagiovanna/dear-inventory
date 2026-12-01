import { api } from './api'

export const financeiroService = {
  categorias: () => api.get('/financeiro/categorias'),
  listarDespesas: (filtros) => api.get('/financeiro/despesas', filtros),
  buscarDespesa: (id) => api.get(`/financeiro/despesas/${id}`),
  criarDespesa: (dados) => api.post('/financeiro/despesas', dados),
  editarDespesa: (id, dados) => api.patch(`/financeiro/despesas/${id}`, dados),
  pagarDespesa: (id, dados) => api.patch(`/financeiro/despesas/${id}/pagar`, dados),
  reabrirDespesa: (id, justificativa) => api.post(`/financeiro/despesas/${id}/reabrir`, { justificativa }),
  cancelarDespesa: (id, justificativa) => api.post(`/financeiro/despesas/${id}/cancelar`, { justificativa }),
  vencimentos: () => api.get('/financeiro/vencimentos'),
  resumo: (periodo) => api.get('/financeiro/resumo', periodo), // { inicio, fim }
}
