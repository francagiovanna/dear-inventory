import { AppError } from '../errors/AppError.js';
import { CODIGOS } from '../errors/codigos.js';
import {
  CATEGORIAS_DESPESA,
  calcularLucro,
  calcularLucroAposPerdas,
} from '../config/financeiro.js';
import { financeiroRepository } from '../repositories/financeiro.repository.js';
import { dataInformadaParaDate, dateParaISO, diasParaVencer, fimDoDia, hojeISO, inicioDoDia, isoParaDate } from '../utils/dates.js';
import { dec } from '../utils/decimal.js';
import { resolverPeriodo, somarDias } from '../utils/periodo.js';
import { auditoriaService } from './auditoria.service.js';

const q2 = (v) => dec(v).toFixed(2);
const LIMITE_LISTA_VENCIMENTOS = 200;

const audit = (tx, dados) => auditoriaService.registrar(dados, tx);

// Saída para o cliente: valor sempre string com 2 casas, datas em ISO
function apresentar(d) {
  const ativa = d.situacao === 'PENDENTE' && !d.cancelada;
  const dias = ativa ? diasParaVencer(d.vencimento) : null;
  return {
    id: d.id,
    descricao: d.descricao,
    categoria: d.categoria ?? null,
    observacao: d.observacao ?? null,
    valor: q2(d.valor),
    vencimento: dateParaISO(d.vencimento),
    situacao: d.situacao,
    dataLancamento: d.dataLancamento,
    dataPagamento: d.dataPagamento ?? null,
    cancelada: d.cancelada,
    canceladaEm: d.canceladaEm ?? null,
    justificativaCancelamento: d.justificativaCancelamento ?? null,
    usuario: d.usuario ?? null,
    diasParaVencer: dias, // negativo = atrasada; só para pendente
    vencida: ativa && dias < 0,
  };
}

async function buscarOu404(id, db) {
  const despesa = await financeiroRepository.buscarPorId(id, db);
  if (!despesa) throw new AppError('Despesa não encontrada', 404);
  return despesa;
}

// Traduz o estado atual da despesa no erro certo (usado antes e depois de uma disputa)
function erroPorEstado(d, acao) {
  if (d.cancelada) {
    return new AppError('Esta despesa foi cancelada e não pode mais ser alterada', 409, null, CODIGOS.DESPESA_CANCELADA);
  }
  if (d.situacao === 'PAGA') {
    const texto = {
      editar: 'Despesa paga não pode ser alterada. Peça ao administrador para reabri-la.',
      pagar: 'Esta despesa já está paga',
      cancelar: 'Despesa paga não pode ser cancelada. Peça ao administrador para reabri-la antes.',
    }[acao];
    return new AppError(texto, 409, null, CODIGOS.DESPESA_PAGA);
  }
  if (acao === 'reabrir') {
    return new AppError('Só despesas pagas podem ser reabertas', 409, null, CODIGOS.DESPESA_NAO_PAGA);
  }
  return new AppError('Esta despesa já foi processada por outra pessoa', 409, null, CODIGOS.DESPESA_JA_PROCESSADA);
}

function exigirEstado(d, acao) {
  const ok =
    !d.cancelada && (acao === 'reabrir' ? d.situacao === 'PAGA' : d.situacao === 'PENDENTE');
  if (!ok) throw erroPorEstado(d, acao);
}

function montarTotais({ porSituacao, vencidas }) {
  const de = (s) => porSituacao.find((g) => g.situacao === s) ?? { quantidade: 0, valor: '0' };
  const p = de('PENDENTE');
  const g = de('PAGA');
  return {
    quantidade: p.quantidade + g.quantidade,
    valorTotal: dec(p.valor).plus(dec(g.valor)).toFixed(2),
    pendente: { quantidade: p.quantidade, valor: q2(p.valor) },
    paga: { quantidade: g.quantidade, valor: q2(g.valor) },
    vencidas: { quantidade: vencidas.quantidade, valor: q2(vencidas.valor) },
  };
}

export const financeiroService = {
  listarCategorias: () => [...CATEGORIAS_DESPESA],

  // RF-25 + filtros e totais do filtro
  async listarDespesas(filtros) {
    const hoje = hojeISO();
    const [{ total, dados }, totais] = await Promise.all([
      financeiroRepository.listar(filtros, hoje, {
        skip: (filtros.pagina - 1) * filtros.limite,
        take: filtros.limite,
      }),
      financeiroRepository.totais(filtros, hoje),
    ]);
    return {
      dados: dados.map(apresentar),
      totais: montarTotais(totais),
      paginacao: {
        pagina: filtros.pagina,
        limite: filtros.limite,
        total,
        totalPaginas: Math.ceil(total / filtros.limite),
      },
    };
  },

  async buscarDespesa(id) {
    return apresentar(await buscarOu404(id));
  },

  async criarDespesa(dados, ator, ip) {
    return financeiroRepository.transacao(async (tx) => {
      const despesa = await financeiroRepository.criar(tx, {
        descricao: dados.descricao,
        categoria: dados.categoria,
        valor: q2(dados.valor),
        vencimento: isoParaDate(dados.vencimento),
        observacao: dados.observacao ?? null,
        usuarioId: ator.id,
      });
      await audit(tx, {
        usuarioId: ator.id,
        acao: 'CRIAR_DESPESA',
        entidade: 'despesa',
        entidadeId: despesa.id,
        detalhes: {
          descricao: dados.descricao,
          categoria: dados.categoria,
          valor: q2(dados.valor),
          vencimento: dados.vencimento,
        },
        ip,
      });
      return apresentar(despesa);
    });
  },

  // RF-30: só despesa PENDENTE e não cancelada pode mudar
  async editarDespesa(id, dados, ator, ip) {
    const atual = await buscarOu404(id);
    exigirEstado(atual, 'editar');

    const novo = {};
    if (dados.descricao !== undefined) novo.descricao = dados.descricao;
    if (dados.categoria !== undefined) novo.categoria = dados.categoria;
    if (dados.valor !== undefined) novo.valor = q2(dados.valor);
    if (dados.vencimento !== undefined) novo.vencimento = isoParaDate(dados.vencimento);
    if (dados.observacao !== undefined) novo.observacao = dados.observacao;

    return financeiroRepository.transacao(async (tx) => {
      const linhas = await financeiroRepository.atualizarSePendente(tx, id, novo);
      if (linhas === 0) throw erroPorEstado(await buscarOu404(id, tx), 'editar');

      const antes = {};
      const depois = {};
      const atualApresentado = apresentar(atual);
      for (const campo of Object.keys(novo)) {
        antes[campo] = atualApresentado[campo];
        depois[campo] = campo === 'vencimento' ? dados.vencimento : novo[campo];
      }
      await audit(tx, {
        usuarioId: ator.id,
        acao: 'EDITAR_DESPESA',
        entidade: 'despesa',
        entidadeId: id,
        detalhes: { antes, depois },
        ip,
      });
      return apresentar(await buscarOu404(id, tx));
    });
  },

  // RF-25: PENDENTE -> PAGA, protegido contra pagamento duplo
  async pagarDespesa(id, dados, ator, ip) {
    const hoje = hojeISO();
    const dataInformada = dados?.dataPagamento;
    if (dataInformada && dataInformada > hoje) {
      throw new AppError('A data do pagamento não pode ser futura', 400, null, CODIGOS.DATA_FUTURA);
    }

    const atual = await buscarOu404(id);
    exigirEstado(atual, 'pagar');

    return financeiroRepository.transacao(async (tx) => {
      const dataPagamento = dataInformadaParaDate(dataInformada);
      const linhas = await financeiroRepository.pagarSePendente(tx, id, { dataPagamento });
      if (linhas === 0) throw erroPorEstado(await buscarOu404(id, tx), 'pagar');

      await audit(tx, {
        usuarioId: ator.id,
        acao: 'PAGAR_DESPESA',
        entidade: 'despesa',
        entidadeId: id,
        detalhes: { valor: q2(atual.valor), dataPagamento: dataInformada ?? hoje },
        ip,
      });
      return apresentar(await buscarOu404(id, tx));
    });
  },

  // Só ADMIN (no route): volta PAGA -> PENDENTE
  async reabrirDespesa(id, { justificativa }, ator, ip) {
    const atual = await buscarOu404(id);
    exigirEstado(atual, 'reabrir');

    return financeiroRepository.transacao(async (tx) => {
      const linhas = await financeiroRepository.reabrirSePaga(tx, id);
      if (linhas === 0) throw erroPorEstado(await buscarOu404(id, tx), 'reabrir');

      await audit(tx, {
        usuarioId: ator.id,
        acao: 'REABRIR_DESPESA',
        entidade: 'despesa',
        entidadeId: id,
        detalhes: {
          justificativa,
          valor: q2(atual.valor),
          dataPagamentoAnterior: atual.dataPagamento ?? null,
        },
        ip,
      });
      return apresentar(await buscarOu404(id, tx));
    });
  },

  // Nunca apaga: marca como cancelada. Só despesa PENDENTE.
  async cancelarDespesa(id, { justificativa }, ator, ip) {
    const atual = await buscarOu404(id);
    exigirEstado(atual, 'cancelar');

    return financeiroRepository.transacao(async (tx) => {
      const linhas = await financeiroRepository.cancelarSePendente(tx, id, { justificativa });
      if (linhas === 0) throw erroPorEstado(await buscarOu404(id, tx), 'cancelar');

      await audit(tx, {
        usuarioId: ator.id,
        acao: 'CANCELAR_DESPESA',
        entidade: 'despesa',
        entidadeId: id,
        detalhes: { justificativa, valor: q2(atual.valor), descricao: atual.descricao },
        ip,
      });
      return apresentar(await buscarOu404(id, tx));
    });
  },

  // RF-28: pendentes vencidas e a vencer em DIAS_ALERTA_COBRANCA dias
  async vencimentos() {
    const hoje = hojeISO();
    const dias = await financeiroRepository.obterDiasAlertaCobranca();
    const ate = somarDias(hoje, dias);
    const r = await financeiroRepository.vencimentos({ hoje, ate, limite: LIMITE_LISTA_VENCIMENTOS });

    const vencidas = r.vencidas.dados.map((d) => {
      const base = apresentar(d);
      return { ...base, diasEmAtraso: Math.abs(base.diasParaVencer) };
    });
    const aVencer = r.aVencer.dados.map(apresentar);

    return {
      diasAlerta: dias,
      referencia: hoje,
      limiteAte: ate,
      vencidas,
      aVencer,
      totais: {
        vencidas: { quantidade: r.vencidas.quantidade, valor: q2(r.vencidas.valor) },
        aVencer: { quantidade: r.aVencer.quantidade, valor: q2(r.aVencer.valor) },
        geral: {
          quantidade: r.vencidas.quantidade + r.aVencer.quantidade,
          valor: dec(r.vencidas.valor).plus(dec(r.aVencer.valor)).toFixed(2),
        },
      },
      // true se alguma das listas foi cortada (os totais continuam completos)
      truncado: r.vencidas.quantidade > vencidas.length || r.aVencer.quantidade > aVencer.length,
    };
  },

  // RF-26 / RF-27
  async resumo(query = {}) {
    const periodo = resolverPeriodo(query);
    const s = await financeiroRepository.somasDoPeriodo({
      inicio: inicioDoDia(periodo.inicio),
      fim: fimDoDia(periodo.fim),
      inicioISO: periodo.inicio,
      fimISO: periodo.fim,
      categoria: query.categoria,
    });

    const despesasTotal = dec(s.despesasPagas).plus(dec(s.despesasPendentes));
    const lucro = calcularLucro({
      vendas: s.vendas,
      custoMercadoriaVendida: s.cmv,
      despesas: despesasTotal,
    });
    const lucroAposPerdas = calcularLucroAposPerdas({ lucro, perdas: s.perdas });

    return {
      periodo,
      totalEntradas: q2(s.entradas),
      totalSaidas: q2(s.vendas),
      custoMercadoriaVendida: q2(s.cmv),
      despesasPagas: q2(s.despesasPagas),
      despesasPendentes: q2(s.despesasPendentes),
      despesasTotal: despesasTotal.toFixed(2),
      perdas: q2(s.perdas),
      lucro: lucro.toFixed(2),
      lucroAposPerdas: lucroAposPerdas.toFixed(2),
    };
  },
};
