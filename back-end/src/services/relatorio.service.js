import { relatorioRepository } from '../repositories/relatorio.repository.js';
import { financeiroService } from './financeiro.service.js';
import { dec } from '../utils/decimal.js';
import { resolverPeriodo } from '../utils/periodo.js';

const periodo = (f) => resolverPeriodo(f);
const q2 = (n) => dec(n).toFixed(2);
const q3 = (n) => dec(n).toFixed(3);
const paginacao = (f, total) => ({ pagina: f.pagina, limite: f.limite, total, totalPaginas: Math.ceil(total / f.limite) });
const porCategoria = (rows, campoValor = 'valor') => rows.map((x) => ({ categoriaId: x.categoriaId, categoria: x.categoria, quantidade: q3(x.quantidade), valor: q2(x[campoValor]) }));
const formatarMovimento = (m, saida = false) => ({ ...m, quantidade: q3(m.quantidade), ...(saida ? { valorUnitario: q2(m.valorUnitario), custoUnitario: q2(m.custoUnitario), total: q2(dec(m.quantidade).times(m.valorUnitario)) } : { custoUnitario: q2(m.custoUnitario), total: q2(dec(m.quantidade).times(m.custoUnitario)) }) });

export const relatorioService = {
  async entradas(f) {
    const p = periodo(f);
    const r = await relatorioRepository.entradas({ ordenarPor: 'dataEntrada', ...f, ...p });
    const total = r.agregados.reduce((a, x) => a.plus(x.valor), dec(0));
    const quantidade = r.agregados.reduce((a, x) => a.plus(x.quantidade), dec(0));
    return { periodo: p, dados: r.dados.map((x) => formatarMovimento(x)), totais: { registros: r.total, quantidade: q3(quantidade), valor: q2(total), porCategoria: porCategoria(r.agregados) }, paginacao: paginacao(f, r.total) };
  },
  async saidas(f) {
    const p = periodo(f);
    const r = await relatorioRepository.saidas({ ordenarPor: 'dataSaida', ...f, ...p });
    const somar = (xs, fn) => xs.reduce((a, x) => a.plus(fn(x)), dec(0));
    return { periodo: p, dados: r.dados.map((x) => formatarMovimento(x, true)), totais: { registros: r.total, quantidade: q3(somar(r.agregados, (x) => dec(x.quantidade))), vendas: q2(somar(r.agregados, (x) => dec(x.vendas))), custoVendas: q2(somar(r.agregados, (x) => dec(x.custoVendas))), perdasEDescartes: q2(somar(r.agregados, (x) => dec(x.perdas))), porCategoria: porCategoria(r.agregados, 'valor') }, paginacao: paginacao(f, r.total) };
  },
  async estoque(f) {
    const r = await relatorioRepository.saldos(f);
    const dados = r.dados.map((p) => ({ id: p.id, codigo: p.codigo, nome: p.nome, categoria: p.categoria, unidade: p.unidade, custo: q2(p.custo), estoqueAtual: q3(p.estoqueAtual), estoqueMinimo: q3(p.estoqueMinimo), valorEmEstoque: q2(dec(p.estoqueAtual).times(p.custo)), situacao: dec(p.estoqueAtual).lte(0) ? 'ZERADO' : dec(p.estoqueAtual).lte(p.estoqueMinimo) ? 'BAIXO' : 'OK' }));
    const somar = (campo) => r.agregados.reduce((a, x) => a.plus(x[campo] ?? 0), dec(0));
    return { dados, totais: { produtos: r.total, unidades: q3(somar('unidades')), valorEmEstoque: q2(somar('valor')), abaixoDoMinimo: Number(somar('abaixoDoMinimo')), zerados: Number(somar('zerados')), porCategoria: r.agregados.map((x) => ({ categoriaId: x.categoriaId, categoria: x.categoria, produtos: Number(x.produtos), unidades: q3(x.unidades), valor: q2(x.valor) })) }, paginacao: paginacao(f, r.total) };
  },
  async financeiro(f) { return financeiroService.resumo(f); },
  async lucro(f) { const r = await financeiroService.resumo(f); return { periodo: r.periodo, vendas: r.totalSaidas, custoMercadoriaVendida: r.custoMercadoriaVendida, despesas: r.despesasTotal, perdas: r.perdas, lucro: r.lucro, lucroAposPerdas: r.lucroAposPerdas }; },
};
