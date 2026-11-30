import { financeiroService } from '../services/financeiro.service.js';

export const financeiroController = {
  async listarCategorias(req, res) {
    res.json(financeiroService.listarCategorias());
  },

  async listarDespesas(req, res) {
    res.json(await financeiroService.listarDespesas(req.valid.query));
  },

  async buscarDespesa(req, res) {
    res.json(await financeiroService.buscarDespesa(req.valid.params.id));
  },

  async criarDespesa(req, res) {
    res.status(201).json(await financeiroService.criarDespesa(req.body, req.user, req.ip));
  },

  async editarDespesa(req, res) {
    res.json(await financeiroService.editarDespesa(req.valid.params.id, req.body, req.user, req.ip));
  },

  async pagarDespesa(req, res) {
    res.json(await financeiroService.pagarDespesa(req.valid.params.id, req.body ?? {}, req.user, req.ip));
  },

  async reabrirDespesa(req, res) {
    res.json(await financeiroService.reabrirDespesa(req.valid.params.id, req.body, req.user, req.ip));
  },

  async cancelarDespesa(req, res) {
    res.json(await financeiroService.cancelarDespesa(req.valid.params.id, req.body, req.user, req.ip));
  },

  async vencimentos(req, res) {
    res.json(await financeiroService.vencimentos());
  },

  async resumo(req, res) {
    res.json(await financeiroService.resumo(req.valid.query));
  },
};