import { painelService } from '../services/painel.service.js';
export const painelController = { async resumo(req, res) { res.json(await painelService.resumo()); } };
