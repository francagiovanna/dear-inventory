import { api } from './api'

export const estoqueService = {
  saldos: (filtros) => api.get('/estoque', filtros),
  vencimentos: (filtros) => api.get('/estoque/vencimentos', filtros),
  detalharProduto: (id) => api.get(`/estoque/produtos/${id}`),
  movimentacoes: (filtros) => api.get('/estoque/movimentacoes', filtros),

  entradas: (filtros) => api.get('/estoque/entradas', filtros),
  buscarEntrada: (id) => api.get(`/estoque/entradas/${id}`),
  registrarEntrada: (dados) => api.post('/estoque/entradas', dados),
  estornarEntrada: (id, justificativa) => api.post(`/estoque/entradas/${id}/estorno`, { justificativa }),

  saidas: (filtros) => api.get('/estoque/saidas', filtros),
  buscarSaida: (id) => api.get(`/estoque/saidas/${id}`),
  registrarSaida: (dados) => api.post('/estoque/saidas', dados), // pode voltar 201 com requerAutorizacao: true
  autorizarSaida: (id) => api.patch(`/estoque/saidas/${id}/autorizar`),
  recusarSaida: (id, motivo) => api.patch(`/estoque/saidas/${id}/recusar`, { motivo }),
  estornarSaida: (id, justificativa) => api.post(`/estoque/saidas/${id}/estorno`, { justificativa }),

  ajustarInventario: (dados) => api.post('/estoque/ajustes', dados),
}
