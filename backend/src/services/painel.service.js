import { relatorioService } from './relatorio.service.js';
import { estoqueService } from './estoque.service.js';
import { financeiroService } from './financeiro.service.js';
import { hojeISO } from '../utils/dates.js';
import { mesAtual } from '../utils/periodo.js';

export const painelService = {
  async resumo() {
    const periodo = mesAtual(hojeISO());
    const [estoque, vendas, financeiro, vencimentos] = await Promise.all([
      relatorioService.estoque({ pagina: 1, limite: 100 }),
      relatorioService.saidas({ ...periodo, pagina: 1, limite: 5, ordenarPor: 'dataSaida', ordem: 'desc' }),
      financeiroService.resumo({}),
      estoqueService.listarVencimentos(),
    ]);
    return { geradoEm: new Date().toISOString(), periodo, estoque: estoque.totais, vendas: { total: vendas.totais.vendas, registros: vendas.totais.registros, recentes: vendas.dados }, financeiro, validade: { produtosEmRisco: vencimentos.length, vencidos: vencimentos.reduce((n, p) => n + p.lotesEmRisco.filter((l) => l.situacao === 'VENCIDA').length, 0), proximos: vencimentos.reduce((n, p) => n + p.lotesEmRisco.filter((l) => l.situacao === 'PROXIMA').length, 0) } };
  },
};
