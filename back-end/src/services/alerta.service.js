import { alertaRepository } from '../repositories/alerta.repository.js';
import { estoqueRepository } from '../repositories/estoque.repository.js';
import { financeiroRepository } from '../repositories/financeiro.repository.js';
import { tiposDeAlertaDoPerfil } from '../config/permissoes.js';
import { AppError } from '../errors/AppError.js';
import { hojeISO, dateParaISO, diasParaVencer } from '../utils/dates.js';
import { lotesRestantes } from '../utils/estoque.js';

const limiteData = (iso, dias) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + dias); return d.toISOString().slice(0, 10); };

async function sincronizar() {
  const { produtos, despesas } = await alertaRepository.sincronizar();
  const hoje = hojeISO();
  const [diasValidade, diasCobranca] = await Promise.all([estoqueRepository.obterDiasAlertaVencimento(), financeiroRepository.obterDiasAlertaCobranca()]);
  const ate = limiteData(hoje, diasCobranca);
  for (const p of produtos) {
    if (Number(p.estoqueAtual) <= Number(p.estoqueMinimo)) {
      await alertaRepository.criarSeNaoExiste({ tipo: 'ESTOQUE_BAIXO', produtoId: p.id, chaveDedupe: `ESTOQUE_BAIXO:${p.id}`, mensagem: `Estoque baixo: ${p.nome} (${p.estoqueAtual} ${p.unidade}, mínimo ${p.estoqueMinimo})`.slice(0, 255) });
    }
    if (!p.controlaValidade || Number(p.estoqueAtual) <= 0) continue;
    const entradas = await estoqueRepository.entradasConcluidas(undefined, [p.id]);
    const lotes = lotesRestantes(entradas, p.estoqueAtual);
    for (const lote of lotes.filter((x) => x.validade <= limiteData(hoje, diasValidade))) {
      const vencido = lote.validade < hoje;
      const tipo = vencido ? 'PRODUTO_VENCIDO' : 'PRODUTO_VENCENDO';
      await alertaRepository.criarSeNaoExiste({ tipo, produtoId: p.id, chaveDedupe: `${tipo}:${p.id}:${lote.entradaId}:${lote.validade}`, mensagem: `${vencido ? 'Produto vencido' : 'Produto próximo do vencimento'}: ${p.nome}, lote ${lote.lote ?? lote.entradaId}, validade ${lote.validade}`.slice(0, 255) });
    }
  }
  for (const d of despesas) {
    const vencimento = dateParaISO(d.vencimento);
    const dias = diasParaVencer(vencimento);
    if (dias > diasCobranca) continue;
    const vencido = dias < 0;
    const tipo = vencido ? 'COBRANCA_VENCIDA' : 'COBRANCA_VENCENDO';
    await alertaRepository.criarSeNaoExiste({ tipo, despesaId: d.id, chaveDedupe: `${tipo}:${d.id}`, mensagem: `${vencido ? 'Cobrança vencida' : 'Cobrança próxima do vencimento'}: ${d.descricao}, vencimento ${vencimento}`.slice(0, 255) });
  }
}

export const alertaService = {
  async listar(perfil, filtros) {
    const tipos = tiposDeAlertaDoPerfil(perfil);
    await sincronizar();
    const where = { tipos, lido: filtros.lido };
    const [total, dados] = await Promise.all([alertaRepository.contar(where), alertaRepository.listar({ ...where, skip: (filtros.pagina - 1) * filtros.limite, take: filtros.limite })]);
    return { dados, paginacao: { pagina: filtros.pagina, limite: filtros.limite, total, totalPaginas: Math.ceil(total / filtros.limite) } };
  },
  async marcarLido(id, perfil) {
    const a = await alertaRepository.buscar(id);
    if (!a || !tiposDeAlertaDoPerfil(perfil).includes(a.tipo)) throw new AppError('Alerta não encontrado', 404);
    if (!a.lido) await alertaRepository.marcarLido(id);
    return { ...a, lido: true };
  },
};
