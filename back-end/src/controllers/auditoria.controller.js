import { auditoriaService } from '../services/auditoria.service.js';
export const auditoriaController = { async listar(req, res) { res.json(await auditoriaService.listar(req.valid.query)); } };
