import { alertaService } from '../services/alerta.service.js';
export const alertaController = {
  async listar(req, res) { res.json(await alertaService.listar(req.user.perfil, req.valid.query)); },
  async marcarLido(req, res) { res.json(await alertaService.marcarLido(req.valid.params.id, req.user.perfil)); },
};
