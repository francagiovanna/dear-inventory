import { estoqueService } from '../services/estoque.service.js';

export const estoqueController = {
  async listarSaldos(req, res) {
    res.json(await estoqueService.listarSaldos(req.valid.query));
  },

  async detalharProduto(req, res) {
    res.json(await estoqueService.detalharProduto(req.valid.params.id));
  },

  async listarVencimentos(req, res) {
    res.json(await estoqueService.listarVencimentos());
  },

  async listarMovimentacoes(req, res) {
    res.json(await estoqueService.listarMovimentacoes(req.valid.query));
  },

  async listarEntradas(req, res) {
    res.json(await estoqueService.listarEntradas(req.valid.query));
  },

  async listarSaidas(req, res) {
    res.json(await estoqueService.listarSaidas(req.valid.query));
  },

  async buscarEntrada(req, res) {
    res.json(await estoqueService.buscarEntrada(req.valid.params.id));
  },

  async buscarSaida(req, res) {
    res.json(await estoqueService.buscarSaida(req.valid.params.id));
  },

  async registrarEntrada(req, res) {
    res.status(201).json(await estoqueService.registrarEntrada(req.body, req.user, req.ip));
  },

  async registrarSaida(req, res) {
    const saida = await estoqueService.registrarSaida(req.body, req.user, req.ip);
    res.status(201).json(saida);
  },

  async autorizarSaida(req, res) {
    res.json(await estoqueService.autorizarSaida(req.valid.params.id, req.user, req.ip));
  },

  async recusarSaida(req, res) {
    res.json(await estoqueService.recusarSaida(req.valid.params.id, req.body, req.user, req.ip));
  },

  async estornarEntrada(req, res) {
    res.json(await estoqueService.estornarEntrada(req.valid.params.id, req.body, req.user, req.ip));
  },

  async estornarSaida(req, res) {
    res.json(await estoqueService.estornarSaida(req.valid.params.id, req.body, req.user, req.ip));
  },

  async ajustarInventario(req, res) {
    res.status(201).json(await estoqueService.ajustarInventario(req.body, req.user, req.ip));
  },
};