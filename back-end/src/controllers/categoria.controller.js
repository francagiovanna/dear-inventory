import { categoriaService } from '../services/categoria.service.js';

export const categoriaController = {
  async listar(req, res) {
    res.json(await categoriaService.listar(req.valid.query));
  },

  async buscar(req, res) {
    res.json(await categoriaService.buscar(req.valid.params.id));
  },

  async criar(req, res) {
    const categoria = await categoriaService.criar(req.body, req.user, req.ip);
    res.status(201).json(categoria);
  },

  async atualizar(req, res) {
    const categoria = await categoriaService.atualizar(req.valid.params.id, req.body, req.user, req.ip);
    res.json(categoria);
  },
};
