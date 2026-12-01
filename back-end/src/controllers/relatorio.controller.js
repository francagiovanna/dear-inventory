import { relatorioService } from '../services/relatorio.service.js';
export const relatorioController = Object.fromEntries(['entradas', 'saidas', 'estoque', 'financeiro', 'lucro'].map((nome) => [nome, async (req, res) => res.json(await relatorioService[nome](req.valid.query))]));
