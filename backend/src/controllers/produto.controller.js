import { produtoService } from '../services/produto.service.js';

export const produtoController = {
  async listar(req, res) {
    res.json(await produtoService.listar(req.valid.query));
  },

  async buscar(req, res) {
    res.json(await produtoService.buscar(req.valid.params.id));
  },

  async criar(req, res) {
    const produto = await produtoService.criar(req.body, req.user, req.ip);
    res.status(201).json(produto);
  },

  async atualizar(req, res) {
    const produto = await produtoService.atualizar(req.valid.params.id, req.body, req.user, req.ip);
    res.json(produto);
  },

  async excluir(req, res) {
    await produtoService.excluir(req.valid.params.id, req.user, req.ip);
    res.status(204).send();
  },
};
