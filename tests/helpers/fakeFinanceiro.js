// Banco falso do financeiro (mesma interface do financeiro.repository). Usa o "db" do fakeDb para usuários,
// configurações, entradas e saídas. LIMITE: as somas do resumo são calculadas em JavaScript aqui; o SQL real
// ($queryRaw) só pode ser validado contra MySQL (teste de integração da Etapa H).
import { dateParaISO, isoParaDate } from '../../back-end/src/utils/dates.js';
import { dec } from '../../back-end/src/utils/decimal.js';
import { db } from './fakeDb.js';

export const despesas = [];
let seq = 0;
let seqMov = 100000;

export function resetFinanceiro() {
  despesas.length = 0;
  seq = 0;
}

const tick = () => new Promise((r) => setImmediate(r));
const clone = (o) => (o == null ? o : structuredClone(o));
const desfazer = (tx, fn) => tx?.undo?.push(fn);

const comUsuario = (d) => ({
  ...clone(d),
  usuario: (() => {
    const u = db.usuarios.find((x) => x.id === d.usuarioId);
    return u ? { id: u.id, nome: u.nome } : null;
  })(),
});

// ------------------------------------------------------------ helpers de cenário
export function semearDespesa({
  descricao = 'Despesa',
  categoria = 'Outros',
  valor = '100.00',
  vencimento,
  situacao = 'PENDENTE',
  dataPagamento = null,
  cancelada = false,
  usuarioId = 1,
} = {}) {
  const d = {
    id: ++seq,
    descricao,
    categoria,
    valor: dec(valor).toFixed(2),
    dataLancamento: new Date(),
    vencimento: isoParaDate(vencimento),
    situacao,
    dataPagamento,
    observacao: null,
    cancelada,
    canceladaEm: null,
    justificativaCancelamento: null,
    usuarioId,
  };
  despesas.push(d);
  return d;
}

export function semearSaida({ tipo = 'VENDA', quantidade, valorUnitario = '0', custoUnitario, dataSaida = new Date(), status = 'CONCLUIDA' }) {
  const s = {
    id: ++seqMov,
    produtoId: 1,
    quantidade: dec(quantidade).toFixed(3),
    valorUnitario: dec(valorUnitario).toFixed(2),
    custoUnitario: dec(custoUnitario).toFixed(2),
    tipo,
    dataSaida,
    usuarioId: 1,
    status,
    saldoApos: null,
  };
  db.saidas.push(s);
  return s;
}

export function semearEntradaCompra({ quantidade, custoUnitario, dataEntrada = new Date(), tipo = 'COMPRA', status = 'CONCLUIDA' }) {
  const e = {
    id: ++seqMov,
    produtoId: 1,
    quantidade: dec(quantidade).toFixed(3),
    custoUnitario: dec(custoUnitario).toFixed(2),
    lote: null,
    validade: null,
    dataEntrada,
    usuarioId: 1,
    status,
    tipo,
    saldoApos: null,
  };
  db.entradas.push(e);
  return e;
}

// ------------------------------------------------------------ filtros (mesma lógica do repository real)
const filtrar = (f, hoje) =>
  despesas.filter((d) => {
    const v = dateParaISO(d.vencimento);
    if (!f.incluirCanceladas && d.cancelada) return false;
    if (f.situacao && d.situacao !== f.situacao) return false;
    if (f.categoria && d.categoria !== f.categoria) return false;
    if (f.busca && !d.descricao.toLowerCase().includes(f.busca.toLowerCase())) return false;
    if (f.inicio && v < f.inicio) return false;
    if (f.fim && v > f.fim) return false;
    if (f.vencidas && !(d.situacao === 'PENDENTE' && !d.cancelada && v < hoje)) return false;
    return true;
  });

const somar = (lista) => lista.reduce((t, d) => t.plus(dec(d.valor)), dec(0)).toFixed(2);

export const financeiroRepository = {
  async transacao(fn) {
    const tx = { undo: [], liberar: [] };
    try {
      return await fn(tx);
    } catch (erro) {
      for (const f of tx.undo.reverse()) f();
      throw erro;
    }
  },

  async criar(tx, data) {
    await tick();
    const d = {
      id: ++seq,
      dataLancamento: new Date(),
      situacao: 'PENDENTE',
      dataPagamento: null,
      observacao: null,
      cancelada: false,
      canceladaEm: null,
      justificativaCancelamento: null,
      ...data,
    };
    despesas.push(d);
    desfazer(tx, () => despesas.splice(despesas.indexOf(d), 1));
    return comUsuario(d);
  },

  async buscarPorId(id) {
    await tick();
    const d = despesas.find((x) => x.id === id);
    return d ? comUsuario(d) : null;
  },

  // cada uma confere o estado e altera sem "await" entre o teste e a escrita (como o UPDATE ... WHERE)
  async atualizarSePendente(tx, id, data) {
    await tick();
    const d = despesas.find((x) => x.id === id && x.situacao === 'PENDENTE' && !x.cancelada);
    if (!d) return 0;
    const antes = clone(d);
    Object.assign(d, data);
    desfazer(tx, () => Object.assign(d, antes));
    return 1;
  },

  async pagarSePendente(tx, id, { dataPagamento }) {
    await tick();
    const d = despesas.find((x) => x.id === id && x.situacao === 'PENDENTE' && !x.cancelada);
    if (!d) return 0;
    const antes = clone(d);
    Object.assign(d, { situacao: 'PAGA', dataPagamento });
    desfazer(tx, () => Object.assign(d, antes));
    return 1;
  },

  async reabrirSePaga(tx, id) {
    await tick();
    const d = despesas.find((x) => x.id === id && x.situacao === 'PAGA' && !x.cancelada);
    if (!d) return 0;
    const antes = clone(d);
    Object.assign(d, { situacao: 'PENDENTE', dataPagamento: null });
    desfazer(tx, () => Object.assign(d, antes));
    return 1;
  },

  async cancelarSePendente(tx, id, { justificativa }) {
    await tick();
    const d = despesas.find((x) => x.id === id && x.situacao === 'PENDENTE' && !x.cancelada);
    if (!d) return 0;
    const antes = clone(d);
    Object.assign(d, { cancelada: true, canceladaEm: new Date(), justificativaCancelamento: justificativa });
    desfazer(tx, () => Object.assign(d, antes));
    return 1;
  },

  async listar(filtros, hoje, { skip, take }) {
    await tick();
    const lista = filtrar(filtros, hoje);
    const k = filtros.ordenarPor;
    const dir = filtros.ordem === 'desc' ? -1 : 1;
    const valorDe = (d) => (k === 'valor' ? Number(d.valor) : k === 'vencimento' ? dateParaISO(d.vencimento) : d[k] ?? '');
    lista.sort((a, b) => (valorDe(a) > valorDe(b) ? dir : valorDe(a) < valorDe(b) ? -dir : b.id - a.id));
    return { total: lista.length, dados: lista.slice(skip, skip + take).map(comUsuario) };
  },

  async totais(filtros, hoje) {
    await tick();
    const lista = filtrar(filtros, hoje);
    const grupos = ['PENDENTE', 'PAGA']
      .map((s) => ({ situacao: s, itens: lista.filter((d) => d.situacao === s) }))
      .filter((g) => g.itens.length > 0)
      .map((g) => ({ situacao: g.situacao, quantidade: g.itens.length, valor: somar(g.itens) }));
    const venc = lista.filter((d) => d.situacao === 'PENDENTE' && !d.cancelada && dateParaISO(d.vencimento) < hoje);
    return { porSituacao: grupos, vencidas: { quantidade: venc.length, valor: somar(venc) } };
  },

  async vencimentos({ hoje, ate, limite }) {
    await tick();
    const ativas = despesas.filter((d) => d.situacao === 'PENDENTE' && !d.cancelada);
    const ordenar = (l) => l.sort((a, b) => dateParaISO(a.vencimento).localeCompare(dateParaISO(b.vencimento)) || a.id - b.id);
    const venc = ordenar(ativas.filter((d) => dateParaISO(d.vencimento) < hoje));
    const aVencer = ordenar(ativas.filter((d) => dateParaISO(d.vencimento) >= hoje && dateParaISO(d.vencimento) <= ate));
    return {
      vencidas: { dados: venc.slice(0, limite).map(comUsuario), quantidade: venc.length, valor: somar(venc) },
      aVencer: { dados: aVencer.slice(0, limite).map(comUsuario), quantidade: aVencer.length, valor: somar(aVencer) },
    };
  },

  async obterDiasAlertaCobranca() {
    const d = Number(db.config.get('DIAS_ALERTA_COBRANCA'));
    return Number.isInteger(d) && d >= 0 ? d : 7;
  },

  async somasDoPeriodo({ inicio, fim, inicioISO, fimISO }) {
    await tick();
    const soma = (itens, f) => itens.reduce((t, i) => t.plus(f(i)), dec(0)).toFixed(2);
    const saidas = db.saidas.filter((s) => s.status === 'CONCLUIDA' && s.dataSaida >= inicio && s.dataSaida <= fim);
    const vendas = saidas.filter((s) => s.tipo === 'VENDA');
    const perdas = saidas.filter((s) => ['DESCARTE', 'PERDA'].includes(s.tipo));
    const compras = db.entradas.filter(
      (e) => e.status === 'CONCLUIDA' && e.tipo === 'COMPRA' && e.dataEntrada >= inicio && e.dataEntrada <= fim
    );
    const doPeriodo = despesas.filter((d) => {
      const v = dateParaISO(d.vencimento);
      return !d.cancelada && v >= inicioISO && v <= fimISO;
    });
    return {
      vendas: soma(vendas, (s) => dec(s.quantidade).times(dec(s.valorUnitario))),
      cmv: soma(vendas, (s) => dec(s.quantidade).times(dec(s.custoUnitario))),
      perdas: soma(perdas, (s) => dec(s.quantidade).times(dec(s.custoUnitario))),
      entradas: soma(compras, (e) => dec(e.quantidade).times(dec(e.custoUnitario))),
      despesasPagas: somar(doPeriodo.filter((d) => d.situacao === 'PAGA')),
      despesasPendentes: somar(doPeriodo.filter((d) => d.situacao === 'PENDENTE')),
    };
  },
};