import { AppError } from '../errors/AppError.js';
import { CODIGOS } from '../errors/codigos.js';
import { alertaRepository } from '../repositories/alerta.repository.js';
import { estoqueRepository } from '../repositories/estoque.repository.js';
import { produtoRepository } from '../repositories/produto.repository.js';
import { dataInformadaParaDate, hojeISO, isoParaDate } from '../utils/dates.js';
import { dec } from '../utils/decimal.js';
import { calcularCustoMedio, lotesRestantes, resumoValidade, situacaoSaldo } from '../utils/estoque.js';
import { auditoriaService } from './auditoria.service.js';

const q3 = (v) => dec(v).toFixed(3);
const q2 = (v) => dec(v).toFixed(2);
const txt = (v) => dec(v).toString(); // "5.000" -> "5", para mensagens

function exigirProduto(produto, { exigirAtivo = true } = {}) {
  if (!produto) throw new AppError('Produto não encontrado', 404);
  if (exigirAtivo && !produto.ativo) {
    throw new AppError(
      'O produto está desativado. Reative-o para movimentar o estoque.',
      409,
      null,
      CODIGOS.PRODUTO_INATIVO
    );
  }
  return produto;
}

// Lotes que ainda estão no estoque e situação de validade (RF-21)
async function avaliarValidade(db, produto) {
  if (!produto.controlaValidade) return null;
  const [entradas, dias] = await Promise.all([
    estoqueRepository.entradasConcluidas(db, [produto.id]),
    estoqueRepository.obterDiasAlertaVencimento(db),
  ]);
  const restantes = lotesRestantes(entradas, produto.estoqueAtual);
  return { restantes, resumo: resumoValidade(restantes, dias), dias };
}

// RF-41 / RN-09: alerta quando o saldo chega ao mínimo ou abaixo
async function verificarEstoqueBaixo(tx, produto, saldoNovo) {
  if (dec(saldoNovo).lte(dec(produto.estoqueMinimo))) {
    await alertaRepository.criarEstoqueBaixoSeNaoExiste(tx, produto, txt(saldoNovo));
  }
}

// Baixa o saldo. Devolve falso se outra operação já consumiu o estoque.
async function baixar(tx, produto, quantidade) {
  const linhas = await estoqueRepository.baixarSaldo(tx, produto.id, q3(quantidade));
  if (linhas === 0) {
    throw new AppError(
      'Saldo insuficiente: o estoque mudou durante a operação. Tente novamente.',
      409,
      null,
      CODIGOS.SALDO_INSUFICIENTE
    );
  }
  const saldoNovo = dec(produto.estoqueAtual).minus(quantidade);
  await verificarEstoqueBaixo(tx, produto, saldoNovo);
  return saldoNovo;
}

const audit = (tx, dados) => auditoriaService.registrar(dados, tx);

export const estoqueService = {
  // ---------------------------------------------------------------- RF-14, RF-16
  async registrarEntrada(dados, ator, ip) {
    return estoqueRepository.transacao(async (tx) => {
      const produto = exigirProduto(await estoqueRepository.travarProduto(tx, dados.produtoId));

      if (produto.controlaValidade && !dados.validade) {
        throw new AppError(
          'Este produto controla validade: informe a validade da entrada',
          400,
          null,
          CODIGOS.VALIDADE_OBRIGATORIA
        );
      }
      if (!produto.controlaValidade && dados.validade) {
        throw new AppError(
          'Este produto não controla validade. Remova a validade ou altere o cadastro.',
          400,
          null,
          CODIGOS.VALIDADE_NAO_APLICAVEL
        );
      }
      if (dados.validade && dados.validade < hojeISO()) {
        throw new AppError(
          'Não é possível dar entrada em produto com validade vencida',
          400,
          null,
          CODIGOS.VALIDADE_VENCIDA
        );
      }
      if (dados.dataEntrada && dados.dataEntrada > hojeISO()) {
        throw new AppError('A data da entrada não pode ser futura', 400, null, CODIGOS.DATA_FUTURA);
      }

      const quantidade = dec(dados.quantidade);
      const custoAnterior = produto.custo;
      const custoNovo = calcularCustoMedio(
        produto.estoqueAtual,
        custoAnterior,
        quantidade,
        dados.custoUnitario
      );

      const saldoNovo = dec(produto.estoqueAtual).plus(quantidade);

      const entrada = await estoqueRepository.criarEntrada(tx, {
        produtoId: produto.id,
        quantidade: q3(quantidade),
        saldoApos: q3(saldoNovo),
        custoUnitario: q2(dados.custoUnitario),
        lote: dados.lote ?? null,
        validade: dados.validade ? isoParaDate(dados.validade) : null,
        dataEntrada: dataInformadaParaDate(dados.dataEntrada),
        usuarioId: ator.id,
        observacao: dados.observacao ?? null,
        tipo: 'COMPRA',
      });

      await estoqueRepository.acrescentarSaldo(tx, produto.id, q3(quantidade));
      await estoqueRepository.atualizarCusto(tx, produto.id, custoNovo.toFixed(2));

      await audit(tx, {
        usuarioId: ator.id,
        acao: 'CRIAR_ENTRADA',
        entidade: 'entrada',
        entidadeId: entrada.id,
        detalhes: {
          produto: produto.codigo,
          quantidade: q3(quantidade),
          custoUnitario: q2(dados.custoUnitario),
          lote: dados.lote ?? null,
          validade: dados.validade ?? null,
          saldoAnterior: q3(produto.estoqueAtual),
          saldoNovo: q3(saldoNovo),
          custoMedioAnterior: q2(custoAnterior),
          custoMedioNovo: custoNovo.toFixed(2),
        },
        ip,
      });

      return { ...entrada, saldoAtual: q3(saldoNovo) };
    });
  },

  // ---------------------------------------------------------------- RF-15, RF-17, RF-22
  async registrarSaida(dados, ator, ip) {
    return estoqueRepository.transacao(async (tx) => {
      const produto = exigirProduto(await estoqueRepository.travarProduto(tx, dados.produtoId));
      const quantidade = dec(dados.quantidade);
      const saldo = dec(produto.estoqueAtual);

      // RN-01 / RF-17: nunca sai mais do que o saldo
      if (quantidade.gt(saldo)) {
        throw new AppError(
          `Saldo insuficiente: disponível ${txt(saldo)} ${produto.unidade}, solicitado ${txt(quantidade)} ${produto.unidade}`,
          409,
          null,
          CODIGOS.SALDO_INSUFICIENTE
        );
      }

      const valorUnitario = dados.tipo === 'VENDA' ? dados.valorUnitario ?? produto.precoVenda : '0';

      // RF-21 / RF-22 / RN-03: regras de validade valem para VENDA.
      // Descarte, perda e devolução saem sem autorização (é a forma correta de tirar lote vencido).
      const validade = await avaliarValidade(tx, produto);
      const situacao = validade?.resumo?.situacao;

      if (dados.tipo === 'VENDA' && situacao === 'VENCIDA') {
        throw new AppError(
          `Há lote vencido em estoque (validade ${validade.resumo.proximaValidade}). Registre um DESCARTE antes de vender este produto.`,
          409,
          null,
          CODIGOS.LOTE_VENCIDO
        );
      }

      const base = {
        produtoId: produto.id,
        quantidade: q3(quantidade),
        valorUnitario: q2(valorUnitario),
        custoUnitario: q2(produto.custo),
        tipo: dados.tipo,
        usuarioId: ator.id,
        motivo: dados.motivo ?? null,
      };

      // Produto próximo do vencimento: a saída fica pendente até um gerente liberar
      if (dados.tipo === 'VENDA' && situacao === 'PROXIMA') {
        const pendente = await estoqueRepository.criarSaida(tx, { ...base, status: 'PENDENTE' });
        await audit(tx, {
          usuarioId: ator.id,
          acao: 'SOLICITAR_SAIDA',
          entidade: 'saida',
          entidadeId: pendente.id,
          detalhes: {
            produto: produto.codigo,
            quantidade: q3(quantidade),
            proximaValidade: validade.resumo.proximaValidade,
            diasParaVencer: validade.resumo.diasParaVencer,
          },
          ip,
        });
        return {
          ...pendente,
          requerAutorizacao: true,
          codigo: CODIGOS.AUTORIZACAO_PENDENTE,
          mensagem: 'Produto próximo do vencimento: a saída aguarda a liberação de um gerente.',
        };
      }

      const saida = await estoqueRepository.criarSaida(tx, {
        ...base,
        status: 'CONCLUIDA',
        saldoApos: q3(saldo.minus(quantidade)),
      });
      const saldoNovo = await baixar(tx, produto, quantidade);
      await audit(tx, {
        usuarioId: ator.id,
        acao: 'CRIAR_SAIDA',
        entidade: 'saida',
        entidadeId: saida.id,
        detalhes: {
          produto: produto.codigo,
          tipo: dados.tipo,
          quantidade: q3(quantidade),
          valorUnitario: q2(valorUnitario),
          saldoAnterior: q3(saldo),
          saldoNovo: q3(saldoNovo),
        },
        ip,
      });

      return { ...saida, requerAutorizacao: false, saldoAtual: q3(saldoNovo) };
    });
  },

  // ---------------------------------------------------------------- RF-22: liberação do gerente
  async autorizarSaida(id, ator, ip) {
    const pendente = await buscarSaidaOu404(id);
    if (pendente.status !== 'PENDENTE') {
      throw new AppError(
        `Esta saída não está pendente (situação: ${pendente.status})`,
        409,
        null,
        CODIGOS.SAIDA_NAO_PENDENTE
      );
    }

    // Quem pediu não libera a própria saída, exceto o administrador (dono)
    const propria = pendente.usuarioId === ator.id;
    if (propria && ator.perfil !== 'ADMIN') {
      throw new AppError(
        'A liberação deve ser feita por outro gerente ou pelo administrador',
        403,
        null,
        CODIGOS.AUTORIZACAO_PROPRIA
      );
    }

    return estoqueRepository.transacao(async (tx) => {
      const produto = exigirProduto(await estoqueRepository.travarProduto(tx, pendente.produtoId));
      const quantidade = dec(pendente.quantidade);
      const saldo = dec(produto.estoqueAtual);

      if (quantidade.gt(saldo)) {
        throw new AppError(
          `Saldo insuficiente para liberar: disponível ${txt(saldo)} ${produto.unidade}. Recuse a solicitação.`,
          409,
          null,
          CODIGOS.SALDO_INSUFICIENTE
        );
      }

      const validade = await avaliarValidade(tx, produto);
      if (validade?.resumo?.situacao === 'VENCIDA') {
        throw new AppError(
          'O lote venceu depois da solicitação. Recuse a venda e registre o descarte.',
          409,
          null,
          CODIGOS.LOTE_VENCIDO
        );
      }

      const linhas = await estoqueRepository.concluirSaidaPendente(tx, id, {
        autorizadaPorId: ator.id,
        custoUnitario: q2(produto.custo),
        saldoApos: q3(saldo.minus(quantidade)),
      });
      if (linhas === 0) {
        throw new AppError(
          'Esta saída já foi processada por outra pessoa',
          409,
          null,
          CODIGOS.MOVIMENTACAO_JA_PROCESSADA
        );
      }

      const saldoNovo = await baixar(tx, produto, quantidade);
      await audit(tx, {
        usuarioId: ator.id,
        acao: 'AUTORIZAR_SAIDA',
        entidade: 'saida',
        entidadeId: id,
        detalhes: {
          produto: produto.codigo,
          quantidade: q3(quantidade),
          solicitanteId: pendente.usuarioId,
          autoAutorizada: propria,
          saldoNovo: q3(saldoNovo),
        },
        ip,
      });

      return { ...(await estoqueRepository.buscarSaida(id, tx)), saldoAtual: q3(saldoNovo) };
    });
  },

  async recusarSaida(id, { motivo }, ator, ip) {
    const pendente = await buscarSaidaOu404(id);
    if (pendente.status !== 'PENDENTE') {
      throw new AppError(
        `Esta saída não está pendente (situação: ${pendente.status})`,
        409,
        null,
        CODIGOS.SAIDA_NAO_PENDENTE
      );
    }

    return estoqueRepository.transacao(async (tx) => {
      const linhas = await estoqueRepository.recusarSaidaPendente(tx, id, { usuarioId: ator.id, motivo });
      if (linhas === 0) {
        throw new AppError(
          'Esta saída já foi processada por outra pessoa',
          409,
          null,
          CODIGOS.MOVIMENTACAO_JA_PROCESSADA
        );
      }

      await audit(tx, {
        usuarioId: ator.id,
        acao: 'RECUSAR_SAIDA',
        entidade: 'saida',
        entidadeId: id,
        detalhes: { motivo, solicitanteId: pendente.usuarioId },
        ip,
      });
      return estoqueRepository.buscarSaida(id, tx);
    });
  },

  // ---------------------------------------------------------------- RF-23: estorno (nunca apaga)
  async estornarEntrada(id, { justificativa }, ator, ip) {
    const entrada = await buscarEntradaOu404(id);
    if (entrada.status !== 'CONCLUIDA') {
      throw new AppError(
        `Esta entrada não pode ser estornada (situação: ${entrada.status})`,
        409,
        null,
        CODIGOS.MOVIMENTACAO_NAO_ESTORNAVEL
      );
    }

    return estoqueRepository.transacao(async (tx) => {
      const produto = exigirProduto(await estoqueRepository.travarProduto(tx, entrada.produtoId), {
        exigirAtivo: false,
      });
      const quantidade = dec(entrada.quantidade);
      const saldo = dec(produto.estoqueAtual);

      if (quantidade.gt(saldo)) {
        throw new AppError(
          `Parte desta entrada já saiu do estoque (saldo ${txt(saldo)} ${produto.unidade}, entrada ${txt(quantidade)}). Estorne as saídas relacionadas ou faça um ajuste de inventário.`,
          409,
          null,
          CODIGOS.ENTRADA_JA_CONSUMIDA
        );
      }

      const linhas = await estoqueRepository.marcarEntradaEstornada(tx, id, {
        usuarioId: ator.id,
        justificativa,
      });
      if (linhas === 0) {
        throw new AppError('Esta entrada já foi estornada', 409, null, CODIGOS.MOVIMENTACAO_JA_PROCESSADA);
      }

      const saldoNovo = await baixar(tx, produto, quantidade);
      await audit(tx, {
        usuarioId: ator.id,
        acao: 'ESTORNAR_ENTRADA',
        entidade: 'entrada',
        entidadeId: id,
        detalhes: { produto: produto.codigo, quantidade: q3(quantidade), justificativa, saldoNovo: q3(saldoNovo) },
        ip,
      });
      return { ...(await estoqueRepository.buscarEntrada(id, tx)), saldoAtual: q3(saldoNovo) };
    });
  },

  async estornarSaida(id, { justificativa }, ator, ip) {
    const saida = await buscarSaidaOu404(id);
    if (saida.status === 'PENDENTE') {
      throw new AppError('Saída pendente não tem estorno: use a recusa', 409, null, CODIGOS.MOVIMENTACAO_NAO_ESTORNAVEL);
    }
    if (saida.status !== 'CONCLUIDA') {
      throw new AppError(
        `Esta saída não pode ser estornada (situação: ${saida.status})`,
        409,
        null,
        CODIGOS.MOVIMENTACAO_NAO_ESTORNAVEL
      );
    }

    return estoqueRepository.transacao(async (tx) => {
      const produto = exigirProduto(await estoqueRepository.travarProduto(tx, saida.produtoId));
      const quantidade = dec(saida.quantidade);

      const linhas = await estoqueRepository.marcarSaidaEstornada(tx, id, {
        usuarioId: ator.id,
        justificativa,
      });
      if (linhas === 0) {
        throw new AppError('Esta saída já foi estornada', 409, null, CODIGOS.MOVIMENTACAO_JA_PROCESSADA);
      }

      await estoqueRepository.acrescentarSaldo(tx, produto.id, q3(quantidade));
      const saldoNovo = dec(produto.estoqueAtual).plus(quantidade);
      await audit(tx, {
        usuarioId: ator.id,
        acao: 'ESTORNAR_SAIDA',
        entidade: 'saida',
        entidadeId: id,
        detalhes: { produto: produto.codigo, quantidade: q3(quantidade), justificativa, saldoNovo: q3(saldoNovo) },
        ip,
      });
      return { ...(await estoqueRepository.buscarSaida(id, tx)), saldoAtual: q3(saldoNovo) };
    });
  },

  // ---------------------------------------------------------------- RF-24: inventário
  async ajustarInventario({ produtoId, quantidadeContada, justificativa }, ator, ip) {
    return estoqueRepository.transacao(async (tx) => {
      const produto = exigirProduto(await estoqueRepository.travarProduto(tx, produtoId));
      const saldo = dec(produto.estoqueAtual);
      const contada = dec(quantidadeContada);
      const diferenca = contada.minus(saldo);

      if (diferenca.isZero()) {
        throw new AppError(
          'A quantidade contada é igual ao saldo do sistema: nada a ajustar',
          400,
          null,
          CODIGOS.AJUSTE_SEM_DIFERENCA
        );
      }

      let movimentacao;
      if (diferenca.lt(0)) {
        const sobra = diferenca.abs();
        movimentacao = await estoqueRepository.criarSaida(tx, {
          produtoId: produto.id,
          quantidade: q3(sobra),
          valorUnitario: '0.00',
          custoUnitario: q2(produto.custo),
          tipo: 'AJUSTE',
          usuarioId: ator.id,
          motivo: justificativa,
          status: 'CONCLUIDA',
          saldoApos: q3(contada),
        });
        await baixar(tx, produto, sobra);
      } else {
        movimentacao = await estoqueRepository.criarEntrada(tx, {
          produtoId: produto.id,
          quantidade: q3(diferenca),
          saldoApos: q3(contada),
          custoUnitario: q2(produto.custo),
          dataEntrada: new Date(),
          usuarioId: ator.id,
          observacao: `Ajuste de inventário: ${justificativa}`.slice(0, 255),
          tipo: 'AJUSTE',
        });
        await estoqueRepository.acrescentarSaldo(tx, produto.id, q3(diferenca));
      }

      await audit(tx, {
        usuarioId: ator.id,
        acao: 'AJUSTE_ESTOQUE',
        entidade: diferenca.lt(0) ? 'saida' : 'entrada',
        entidadeId: movimentacao.id,
        detalhes: {
          produto: produto.codigo,
          saldoAnterior: q3(saldo),
          quantidadeContada: q3(contada),
          diferenca: q3(diferenca),
          justificativa,
        },
        ip,
      });

      return { ...movimentacao, tipoMovimentacao: diferenca.lt(0) ? 'SAIDA' : 'ENTRADA', saldoAtual: q3(contada) };
    });
  },

  // ---------------------------------------------------------------- consultas (RF-18 a RF-21)
  async listarSaldos(filtros) {
    const { total, dados } = await estoqueRepository.listarSaldos(filtros);

    const comValidade = dados.filter((p) => p.controlaValidade);
    const entradas = comValidade.length
      ? await estoqueRepository.entradasConcluidas(undefined, comValidade.map((p) => p.id))
      : [];
    const dias = comValidade.length ? await estoqueRepository.obterDiasAlertaVencimento() : 30;

    return {
      dados: dados.map((p) => {
        const doProduto = entradas.filter((e) => e.produtoId === p.id);
        const validade = p.controlaValidade
          ? resumoValidade(lotesRestantes(doProduto, p.estoqueAtual), dias)
          : null;
        return montarSaldo(p, validade);
      }),
      paginacao: {
        pagina: filtros.pagina,
        limite: filtros.limite,
        total,
        totalPaginas: Math.ceil(total / filtros.limite),
      },
    };
  },

  async detalharProduto(id) {
    const produto = await produtoRepository.buscarPorId(id);
    if (!produto) throw new AppError('Produto não encontrado', 404);

    let lotes = [];
    let validade = null;
    if (produto.controlaValidade) {
      const [entradas, dias] = await Promise.all([
        estoqueRepository.entradasConcluidas(undefined, [id]),
        estoqueRepository.obterDiasAlertaVencimento(),
      ]);
      lotes = lotesRestantes(entradas, produto.estoqueAtual);
      validade = resumoValidade(lotes, dias);
    }
    return { ...montarSaldo(produto, validade), lotes };
  },

  // RF-21: produtos com lote próximo do vencimento ou vencido
  async listarVencimentos() {
    const produtos = await estoqueRepository.produtosComValidadeEmEstoque();
    if (produtos.length === 0) return [];

    const [entradas, dias] = await Promise.all([
      estoqueRepository.entradasConcluidas(undefined, produtos.map((p) => p.id)),
      estoqueRepository.obterDiasAlertaVencimento(),
    ]);

    const hoje = hojeISO();
    const limite = somarDias(hoje, dias);

    return produtos
      .map((p) => {
        const lotes = lotesRestantes(entradas.filter((e) => e.produtoId === p.id), p.estoqueAtual);
        const resumo = resumoValidade(lotes, dias);
        return { p, lotes, resumo };
      })
      .filter(({ resumo }) => resumo && resumo.situacao !== 'OK')
      .sort((a, b) => a.resumo.proximaValidade.localeCompare(b.resumo.proximaValidade))
      .map(({ p, lotes, resumo }) => ({
        ...montarSaldo(p, resumo),
        lotesEmRisco: lotes
          .filter((l) => l.validade <= limite)
          .map((l) => ({ ...l, situacao: l.validade < hoje ? 'VENCIDA' : 'PROXIMA' })),
      }));
  },

  // RF-19: histórico (entradas e saídas juntas, da mais recente para a mais antiga)
  async listarMovimentacoes(filtros) {
    const { pagina, limite, tipo, tipoSaida } = filtros;
    const take = pagina * limite;
    const vazio = { total: 0, dados: [] };

    const [entradas, saidas] = await Promise.all([
      tipo === 'SAIDA' || tipoSaida ? vazio : estoqueRepository.listarEntradas(filtros, { skip: 0, take }),
      tipo === 'ENTRADA' ? vazio : estoqueRepository.listarSaidas(filtros, { skip: 0, take }),
    ]);

    const todos = [
      ...entradas.dados.map((e) => ({ ...e, tipoMovimentacao: 'ENTRADA', data: e.dataEntrada })),
      ...saidas.dados.map((s) => ({ ...s, tipoMovimentacao: 'SAIDA', data: s.dataSaida })),
    ].sort((a, b) => b.data - a.data || b.id - a.id);

    const total = entradas.total + saidas.total;
    return {
      dados: todos.slice((pagina - 1) * limite, pagina * limite),
      paginacao: { pagina, limite, total, totalPaginas: Math.ceil(total / limite) },
    };
  },

  async listarEntradas(filtros) {
    const { total, dados } = await estoqueRepository.listarEntradas(filtros, {
      skip: (filtros.pagina - 1) * filtros.limite,
      take: filtros.limite,
    });
    return paginar(dados, filtros, total);
  },

  async listarSaidas(filtros) {
    const { total, dados } = await estoqueRepository.listarSaidas(filtros, {
      skip: (filtros.pagina - 1) * filtros.limite,
      take: filtros.limite,
    });
    return paginar(dados, filtros, total);
  },

  buscarEntrada: (id) => buscarEntradaOu404(id),
  buscarSaida: (id) => buscarSaidaOu404(id),
};

// ------------------------------------------------------------------ auxiliares
async function buscarEntradaOu404(id) {
  const entrada = await estoqueRepository.buscarEntrada(id);
  if (!entrada) throw new AppError('Entrada não encontrada', 404);
  return entrada;
}

async function buscarSaidaOu404(id) {
  const saida = await estoqueRepository.buscarSaida(id);
  if (!saida) throw new AppError('Saída não encontrada', 404);
  return saida;
}

function paginar(dados, { pagina, limite }, total) {
  return { dados, paginacao: { pagina, limite, total, totalPaginas: Math.ceil(total / limite) } };
}

// "AAAA-MM-DD" + n dias. Lote em risco = vence até essa data (ou já venceu).
function somarDias(iso, dias) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// RF-18: saldo, valor em estoque, mínimo e situação por produto
function montarSaldo(p, validade) {
  return {
    id: p.id,
    codigo: p.codigo,
    nome: p.nome,
    categoria: p.categoria ?? null,
    unidade: p.unidade,
    ativo: p.ativo,
    custo: String(p.custo),
    precoVenda: String(p.precoVenda),
    estoqueMinimo: String(p.estoqueMinimo),
    estoqueAtual: String(p.estoqueAtual),
    valorEmEstoque: dec(p.estoqueAtual).times(dec(p.custo)).toFixed(2),
    situacao: situacaoSaldo(p.estoqueAtual, p.estoqueMinimo),
    controlaValidade: p.controlaValidade,
    validade,
  };
}