// Banco falso em memória, com a mesma interface dos repositories.
// - travarProduto simula SELECT ... FOR UPDATE (fila por produto até o fim da transação)
// - transacao() desfaz tudo (log de desfazer) se a função lançar erro
// - cada operação cede o controle (setImmediate) para que requisições paralelas realmente se intercalem
// LIMITE: isto NÃO prova o comportamento do MySQL real (locks, isolamento). Para isso há o teste de integração (Etapa H).
import { dec } from '../../back-end/src/utils/decimal.js';

export const db = {};
let seq;

export function reset() {
  db.usuarios = [];
  db.produtos = new Map();
  db.entradas = [];
  db.saidas = [];
  db.alertas = [];
  db.despesas = [];
  db.auditoria = [];
  db.config = new Map();
  db.locks = new Map();
  seq = { usuario: 0, produto: 0, entrada: 0, saida: 0, alerta: 0, auditoria: 0 };
}
reset();

const tick = () => new Promise((r) => setImmediate(r));
const clone = (o) => (o == null ? o : structuredClone(o));
const desfazer = (tx, fn) => tx?.undo?.push(fn);

// ------------------------------------------------------------ helpers de cenário
export function criarUsuario({ nome = 'Fulano', perfil = 'GERENTE', login, senhaHash = 'x', ativo = true } = {}) {
  const u = {
    id: ++seq.usuario,
    nome,
    cargo: 'Cargo',
    login: login ?? `${perfil.toLowerCase()}${seq.usuario}`,
    senhaHash,
    perfil,
    ativo,
    tentativasLogin: 0,
    bloqueadoAte: null,
    ultimoLogin: null,
  };
  db.usuarios.push(u);
  return u;
}

export function criarProduto(dados = {}) {
  const p = {
    id: ++seq.produto,
    codigo: `P${seq.produto}`,
    nome: `Produto ${seq.produto}`,
    unidade: 'UN',
    ativo: true,
    controlaValidade: false,
    custo: '10.00',
    precoVenda: '20.00',
    estoqueAtual: '0.000',
    estoqueMinimo: '0.000',
    categoria: { id: 1, nome: 'Geral' },
    ...dados,
  };
  db.produtos.set(p.id, p);
  return p;
}

// Entrada "histórica" inserida direto (para montar cenários, como lote já vencido)
export function semearEntrada({ produtoId, quantidade, validade = null, lote = null, usuarioId = 1 }) {
  const e = {
    id: ++seq.entrada,
    produtoId,
    quantidade: dec(quantidade).toFixed(3),
    custoUnitario: '10.00',
    lote,
    validade,
    dataEntrada: new Date(),
    usuarioId,
    observacao: null,
    status: 'CONCLUIDA',
    tipo: 'COMPRA',
    saldoApos: null,
  };
  db.entradas.push(e);
  return e;
}

const comRelacoes = (m, extra = {}) => ({
  ...clone(m),
  produto: (() => {
    const p = db.produtos.get(m.produtoId);
    return p && { id: p.id, codigo: p.codigo, nome: p.nome, unidade: p.unidade };
  })(),
  usuario: (() => {
    const u = db.usuarios.find((x) => x.id === m.usuarioId);
    return u && { id: u.id, nome: u.nome };
  })(),
  estornadaPor: (() => {
    const u = db.usuarios.find((x) => x.id === m.estornadaPorId);
    return u ? { id: u.id, nome: u.nome } : null;
  })(),
  ...extra,
});
const saidaComRelacoes = (s) =>
  comRelacoes(s, {
    autorizadaPor: (() => {
      const u = db.usuarios.find((x) => x.id === s.autorizadaPorId);
      return u ? { id: u.id, nome: u.nome } : null;
    })(),
  });

// ------------------------------------------------------------ estoqueRepository
export const estoqueRepository = {
  async transacao(fn) {
    const tx = { undo: [], liberar: [] };
    try {
      return await fn(tx);
    } catch (erro) {
      for (const f of tx.undo.reverse()) f(); // rollback
      throw erro;
    } finally {
      for (const l of tx.liberar) l(); // libera as travas
    }
  },

  async travarProduto(tx, id) {
    const anterior = db.locks.get(id) ?? Promise.resolve();
    let liberar;
    const minha = new Promise((r) => (liberar = r));
    db.locks.set(id, anterior.then(() => minha));
    await anterior;
    tx.liberar.push(liberar);
    await tick();
    const p = db.produtos.get(id);
    if (!p) return null;
    return {
      id: p.id,
      codigo: p.codigo,
      nome: p.nome,
      unidade: p.unidade,
      ativo: p.ativo,
      controlaValidade: p.controlaValidade,
      custo: String(p.custo),
      precoVenda: String(p.precoVenda),
      estoqueAtual: String(p.estoqueAtual),
      estoqueMinimo: String(p.estoqueMinimo),
    };
  },

  async baixarSaldo(tx, produtoId, quantidade) {
    await tick();
    const p = db.produtos.get(produtoId);
    if (!dec(p.estoqueAtual).gte(dec(quantidade))) return 0;
    const antes = p.estoqueAtual;
    p.estoqueAtual = dec(antes).minus(dec(quantidade)).toFixed(3);
    desfazer(tx, () => (p.estoqueAtual = antes));
    return 1;
  },

  async acrescentarSaldo(tx, produtoId, quantidade) {
    await tick();
    const p = db.produtos.get(produtoId);
    const antes = p.estoqueAtual;
    p.estoqueAtual = dec(antes).plus(dec(quantidade)).toFixed(3);
    desfazer(tx, () => (p.estoqueAtual = antes));
  },

  async atualizarCusto(tx, produtoId, custo) {
    await tick();
    const p = db.produtos.get(produtoId);
    const antes = p.custo;
    p.custo = custo;
    desfazer(tx, () => (p.custo = antes));
  },

  async criarEntrada(tx, data) {
    await tick();
    const e = { status: 'CONCLUIDA', tipo: 'COMPRA', dataEntrada: new Date(), saldoApos: null, validade: null, lote: null, ...data, id: ++seq.entrada };
    db.entradas.push(e);
    desfazer(tx, () => db.entradas.splice(db.entradas.indexOf(e), 1));
    return comRelacoes(e);
  },

  async criarSaida(tx, data) {
    await tick();
    const s = { status: 'CONCLUIDA', dataSaida: new Date(), saldoApos: null, autorizadaPorId: null, ...data, id: ++seq.saida };
    db.saidas.push(s);
    desfazer(tx, () => db.saidas.splice(db.saidas.indexOf(s), 1));
    return saidaComRelacoes(s);
  },

  async buscarEntrada(id) {
    await tick();
    const e = db.entradas.find((x) => x.id === id);
    return e ? comRelacoes(e) : null;
  },

  async buscarSaida(id) {
    await tick();
    const s = db.saidas.find((x) => x.id === id);
    return s ? saidaComRelacoes(s) : null;
  },

  async marcarEntradaEstornada(tx, id, { usuarioId, justificativa }) {
    await tick();
    const e = db.entradas.find((x) => x.id === id && x.status === 'CONCLUIDA');
    if (!e) return 0;
    const antes = clone(e);
    Object.assign(e, { status: 'ESTORNADA', estornadaEm: new Date(), estornadaPorId: usuarioId, justificativaEstorno: justificativa });
    desfazer(tx, () => Object.assign(e, antes));
    return 1;
  },

  async marcarSaidaEstornada(tx, id, { usuarioId, justificativa }) {
    await tick();
    const s = db.saidas.find((x) => x.id === id && x.status === 'CONCLUIDA');
    if (!s) return 0;
    const antes = clone(s);
    Object.assign(s, { status: 'ESTORNADA', estornadaEm: new Date(), estornadaPorId: usuarioId, justificativaEstorno: justificativa });
    desfazer(tx, () => Object.assign(s, antes));
    return 1;
  },

  async concluirSaidaPendente(tx, id, { autorizadaPorId, custoUnitario, saldoApos }) {
    await tick();
    const s = db.saidas.find((x) => x.id === id && x.status === 'PENDENTE');
    if (!s) return 0;
    const antes = clone(s);
    Object.assign(s, { status: 'CONCLUIDA', autorizadaPorId, custoUnitario, saldoApos, dataSaida: new Date() });
    desfazer(tx, () => Object.assign(s, antes));
    return 1;
  },

  async recusarSaidaPendente(tx, id, { usuarioId, motivo }) {
    await tick();
    const s = db.saidas.find((x) => x.id === id && x.status === 'PENDENTE');
    if (!s) return 0;
    const antes = clone(s);
    Object.assign(s, { status: 'RECUSADA', estornadaEm: new Date(), estornadaPorId: usuarioId, justificativaEstorno: motivo });
    desfazer(tx, () => Object.assign(s, antes));
    return 1;
  },

  async entradasConcluidas(_db, produtoIds) {
    await tick();
    return db.entradas
      .filter((e) => produtoIds.includes(e.produtoId) && e.status === 'CONCLUIDA')
      .map(({ id, produtoId, quantidade, lote, validade }) => ({ id, produtoId, quantidade, lote, validade }));
  },

  async obterDiasAlertaVencimento() {
    const d = Number(db.config.get('DIAS_ALERTA_VENCIMENTO'));
    return Number.isInteger(d) ? d : 30;
  },

  async listarSaldos({ pagina = 1, limite = 50 }) {
    await tick();
    const todos = [...db.produtos.values()].filter((p) => p.ativo);
    return { total: todos.length, dados: clone(todos).slice((pagina - 1) * limite, pagina * limite) };
  },

  async produtosComValidadeEmEstoque() {
    await tick();
    return clone([...db.produtos.values()].filter((p) => p.ativo && p.controlaValidade && dec(p.estoqueAtual).gt(0)));
  },

  async listarEntradas(filtros, { skip, take }) {
    await tick();
    const l = db.entradas
      .filter((e) => (!filtros.produtoId || e.produtoId === filtros.produtoId) && (!filtros.status || e.status === filtros.status))
      .sort((a, b) => b.id - a.id);
    return { total: l.length, dados: l.slice(skip, skip + take).map((e) => comRelacoes(e)) };
  },

  async listarSaidas(filtros, { skip, take }) {
    await tick();
    const l = db.saidas
      .filter(
        (s) =>
          (!filtros.produtoId || s.produtoId === filtros.produtoId) &&
          (!filtros.status || s.status === filtros.status) &&
          (!filtros.tipoSaida || s.tipo === filtros.tipoSaida)
      )
      .sort((a, b) => b.id - a.id);
    return { total: l.length, dados: l.slice(skip, skip + take).map(saidaComRelacoes) };
  },
};

// ------------------------------------------------------------ demais repositories
export const alertaRepository = {
  async criarEstoqueBaixoSeNaoExiste(tx, produto, saldo) {
    await tick();
    const existe = db.alertas.some((a) => a.tipo === 'ESTOQUE_BAIXO' && a.produtoId === produto.id && !a.lido);
    if (existe) return null;
    const a = { id: ++seq.alerta, tipo: 'ESTOQUE_BAIXO', produtoId: produto.id, lido: false, mensagem: `Estoque baixo: ${produto.nome} (${saldo})` };
    db.alertas.push(a);
    desfazer(tx, () => db.alertas.splice(db.alertas.indexOf(a), 1));
    return a;
  },
  async criarSeNaoExiste(data) {
    await tick();
    const found = db.alertas.find((a) => a.chaveDedupe === data.chaveDedupe);
    if (found) return found;
    const a = { id: ++seq.alerta, lido: false, criadoEm: new Date(), ...clone(data) };
    db.alertas.push(a);
    return a;
  },
  async sincronizar() { await tick(); return { produtos: clone([...db.produtos.values()]), despesas: clone(db.despesas) }; },
  async listar({ tipos, lido, skip, take }) {
    await tick();
    const rows = db.alertas.filter((a) => tipos.includes(a.tipo) && (lido === undefined || a.lido === lido)).sort((a, b) => Number(a.lido) - Number(b.lido) || b.id - a.id);
    return clone(rows.slice(skip, skip + take));
  },
  async contar({ tipos, lido }) { return db.alertas.filter((a) => tipos.includes(a.tipo) && (lido === undefined || a.lido === lido)).length; },
  async buscar(id) { return clone(db.alertas.find((a) => a.id === id) ?? null); },
  async marcarLido(id) { const a = db.alertas.find((x) => x.id === id); if (a) a.lido = true; return { count: a ? 1 : 0 }; },
};

export const relatorioRepository = {
  async entradas() { return { total: 0, dados: [], agregados: [] }; },
  async saidas() { return { total: 0, dados: [], agregados: [] }; },
  async saldos({ categoriaId, pagina = 1, limite = 50 }) {
    await tick();
    const rows = [...db.produtos.values()].filter((p) => !categoriaId || p.categoria?.id === categoriaId);
    const groups = new Map();
    for (const p of rows) {
      const c = p.categoria ?? { id: null, nome: 'Sem categoria' };
      const x = groups.get(c.id) ?? { categoriaId: c.id, categoria: c.nome, produtos: 0, unidades: dec(0), valor: dec(0), abaixoDoMinimo: 0, zerados: 0 };
      x.produtos++; x.unidades = x.unidades.plus(p.estoqueAtual); x.valor = x.valor.plus(dec(p.estoqueAtual).times(p.custo));
      if (dec(p.estoqueAtual).gt(0) && dec(p.estoqueAtual).lte(p.estoqueMinimo)) x.abaixoDoMinimo++;
      if (dec(p.estoqueAtual).lte(0)) x.zerados++;
      groups.set(c.id, x);
    }
    return { total: rows.length, dados: clone(rows).slice((pagina - 1) * limite, pagina * limite), agregados: [...groups.values()] };
  },
};

export const auditoriaRepository = {
  async criar(data, tx) {
    await tick();
    const r = { id: ++seq.auditoria, ...clone(data), criadoEm: new Date() };
    db.auditoria.push(r);
    desfazer(tx, () => db.auditoria.splice(db.auditoria.indexOf(r), 1));
    return r;
  },
  async listar() { return { total: db.auditoria.length, dados: clone(db.auditoria) }; },
};

export const produtoRepository = {
  async buscarPorId(id) {
    await tick();
    return clone(db.produtos.get(id)) ?? null;
  },
};

const semSenha = ({ senhaHash, tentativasLogin, bloqueadoAte, ...resto }) => resto; // eslint-disable-line no-unused-vars

export const usuarioRepository = {
  async buscarPorId(id) {
    await tick();
    const u = db.usuarios.find((x) => x.id === id);
    return u ? semSenha(clone(u)) : null;
  },
  async buscarPorIdComSenha(id) {
    await tick();
    return clone(db.usuarios.find((x) => x.id === id)) ?? null;
  },
  async buscarPorLogin(login) {
    await tick();
    return clone(db.usuarios.find((x) => x.login === login)) ?? null;
  },
  async criar(data) {
    await tick();
    const u = { id: ++seq.usuario, ativo: true, cargo: '', tentativasLogin: 0, bloqueadoAte: null, ultimoLogin: null, ...data };
    db.usuarios.push(u);
    return semSenha(clone(u));
  },
  async atualizar(id, data) {
    await tick();
    const u = db.usuarios.find((x) => x.id === id);
    Object.assign(u, data);
    return semSenha(clone(u));
  },
  async contarAdminsAtivos() {
    return db.usuarios.filter((u) => u.perfil === 'ADMIN' && u.ativo).length;
  },

  // Mesma semântica do repository real: incremento atômico + bloqueio condicional
  async registrarFalhaLogin(id, { maxTentativas, bloqueioMinutos }) {
    await tick();
    const u = db.usuarios.find((x) => x.id === id);
    u.tentativasLogin += 1; // leitura+escrita sem "await" no meio = atômico (como o UPDATE ... +1)
    const tentativas = u.tentativasLogin;
    if (tentativas < maxTentativas) return { bloqueado: false, tentativas };
    await tick();
    if (u.tentativasLogin >= maxTentativas) {
      u.tentativasLogin = 0;
      u.bloqueadoAte = new Date(Date.now() + bloqueioMinutos * 60000);
    }
    return { bloqueado: true, tentativas };
  },
  async registrarLoginSucesso(id) {
    await tick();
    const u = db.usuarios.find((x) => x.id === id);
    if (u.bloqueadoAte && u.bloqueadoAte > new Date()) return false;
    Object.assign(u, { tentativasLogin: 0, bloqueadoAte: null, ultimoLogin: new Date() });
    return true;
  },
};
