import { beforeEach, describe, expect, it, vi } from 'vitest';
import { estoqueService } from '../back-end/src/services/estoque.service.js';
import { estoqueRepository } from '../back-end/src/repositories/estoque.repository.js';
import { AppError } from '../back-end/src/errors/AppError.js';
import { CODIGOS } from '../back-end/src/errors/codigos.js';
import { db, reset, criarProduto, criarUsuario, semearEntrada } from './helpers/fakeDb.js';
import { dataDaquiA, diasAFrente, erroDe } from './helpers/util.js';

let gerente, admin, outroGerente, produto;

beforeEach(() => {
  reset();
  vi.restoreAllMocks();
  gerente = criarUsuario({ nome: 'Gerente', perfil: 'GERENTE' });
  outroGerente = criarUsuario({ nome: 'Gerente 2', perfil: 'GERENTE' });
  admin = criarUsuario({ nome: 'Dono', perfil: 'ADMIN' });
  produto = criarProduto({ estoqueMinimo: '2.000' });
  db.config.set('DIAS_ALERTA_VENCIMENTO', '30');
});

const entrada = (dados = {}) =>
  estoqueService.registrarEntrada({ produtoId: produto.id, quantidade: '10', custoUnitario: '10', ...dados }, gerente, '1.1.1.1');
const venda = (qtd, ator = gerente, extra = {}) =>
  estoqueService.registrarSaida({ produtoId: produto.id, quantidade: String(qtd), tipo: 'VENDA', ...extra }, ator, '1.1.1.1');

describe('A1 - saldoApos', () => {
  it('entrada grava o saldo depois da movimentação e o saldo do produto muda na hora', async () => {
    const e1 = await entrada({ quantidade: '10' });
    const e2 = await entrada({ quantidade: '5' });
    expect(e1.saldoApos).toBe('10.000');
    expect(e2.saldoApos).toBe('15.000');
    expect(db.produtos.get(produto.id).estoqueAtual).toBe('15.000');
  });

  it('saída concluída grava quanto restou', async () => {
    await entrada({ quantidade: '10' });
    const s = await venda(3);
    expect(s.status).toBe('CONCLUIDA');
    expect(s.saldoApos).toBe('7.000');
    expect(s.saldoAtual).toBe('7.000');
  });

  it('saída pendente fica com saldoApos nulo e só preenche ao autorizar', async () => {
    produto.controlaValidade = true;
    semearEntrada({ produtoId: produto.id, quantidade: 10, validade: dataDaquiA(5) });
    produto.estoqueAtual = '10.000';

    const pendente = await venda(4);
    expect(pendente.status).toBe('PENDENTE');
    expect(pendente.requerAutorizacao).toBe(true);
    expect(pendente.codigo).toBe(CODIGOS.AUTORIZACAO_PENDENTE);
    expect(pendente.saldoApos).toBeNull();
    expect(db.produtos.get(produto.id).estoqueAtual).toBe('10.000'); // não baixou ainda

    const autorizada = await estoqueService.autorizarSaida(pendente.id, outroGerente, '1.1.1.1');
    expect(autorizada.status).toBe('CONCLUIDA');
    expect(autorizada.saldoApos).toBe('6.000');
    expect(autorizada.autorizadaPorId).toBe(outroGerente.id);
    expect(db.produtos.get(produto.id).estoqueAtual).toBe('6.000');
  });

  it('ajuste de inventário grava a quantidade contada (para cima e para baixo)', async () => {
    await entrada({ quantidade: '10' });
    const baixo = await estoqueService.ajustarInventario(
      { produtoId: produto.id, quantidadeContada: '8', justificativa: 'Contagem do mês' },
      gerente,
      null
    );
    expect(baixo.tipoMovimentacao).toBe('SAIDA');
    expect(baixo.saldoApos).toBe('8.000');

    const cima = await estoqueService.ajustarInventario(
      { produtoId: produto.id, quantidadeContada: '12', justificativa: 'Achei uma caixa' },
      gerente,
      null
    );
    expect(cima.tipoMovimentacao).toBe('ENTRADA');
    expect(cima.saldoApos).toBe('12.000');
  });

  it('o histórico de saídas devolve saldoApos (critério: "quanto restou")', async () => {
    await entrada({ quantidade: '10' });
    await venda(2);
    await venda(3);
    const lista = await estoqueService.listarSaidas({ pagina: 1, limite: 50 });
    expect(lista.dados.map((s) => s.saldoApos)).toEqual(['5.000', '8.000']);
  });
});

describe('A4 - códigos de erro do estoque', () => {
  it('saída acima do saldo: 409, mensagem clara e SALDO_INSUFICIENTE', async () => {
    await entrada({ quantidade: '3' });
    const erro = await erroDe(venda(5));
    expect(erro).toBeInstanceOf(AppError);
    expect(erro.status).toBe(409);
    expect(erro.codigo).toBe(CODIGOS.SALDO_INSUFICIENTE);
    expect(erro.message).toMatch(/disponível 3 UN, solicitado 5 UN/);
    expect(db.saidas).toHaveLength(0);
  });

  it('lote vencido bloqueia VENDA com LOTE_VENCIDO, mas DESCARTE é permitido', async () => {
    produto.controlaValidade = true;
    semearEntrada({ produtoId: produto.id, quantidade: 5, validade: dataDaquiA(-2) });
    produto.estoqueAtual = '5.000';

    const erro = await erroDe(venda(1));
    expect(erro.codigo).toBe(CODIGOS.LOTE_VENCIDO);

    const descarte = await venda(5, gerente, { tipo: 'DESCARTE', motivo: 'Lote vencido' });
    expect(descarte.status).toBe('CONCLUIDA');
    expect(descarte.saldoApos).toBe('0.000');
  });

  it('quem pediu a saída não libera a própria (AUTORIZACAO_PROPRIA), mas o ADMIN pode', async () => {
    produto.controlaValidade = true;
    semearEntrada({ produtoId: produto.id, quantidade: 10, validade: dataDaquiA(3) });
    produto.estoqueAtual = '10.000';
    const p1 = await venda(1);
    const erro = await erroDe(estoqueService.autorizarSaida(p1.id, gerente, null));
    expect(erro.status).toBe(403);
    expect(erro.codigo).toBe(CODIGOS.AUTORIZACAO_PROPRIA);

    const p2 = await venda(1, admin);
    const ok = await estoqueService.autorizarSaida(p2.id, admin, null);
    expect(ok.status).toBe('CONCLUIDA');
  });

  it('entrada: validade obrigatória, validade vencida e data futura têm códigos próprios', async () => {
    produto.controlaValidade = true;
    expect((await erroDe(entrada())).codigo).toBe(CODIGOS.VALIDADE_OBRIGATORIA);
    expect((await erroDe(entrada({ validade: diasAFrente(-1) }))).codigo).toBe(CODIGOS.VALIDADE_VENCIDA);
    expect((await erroDe(entrada({ validade: diasAFrente(30), dataEntrada: diasAFrente(2) }))).codigo).toBe(CODIGOS.DATA_FUTURA);
  });

  it('estorno de saída duas vezes: segunda recebe MOVIMENTACAO_NAO_ESTORNAVEL; produto inativo recebe PRODUTO_INATIVO', async () => {
    await entrada();
    const s = await venda(2);
    await estoqueService.estornarSaida(s.id, { justificativa: 'Cliente desistiu da compra' }, gerente, null);
    const erro = await erroDe(estoqueService.estornarSaida(s.id, { justificativa: 'Cliente desistiu da compra' }, gerente, null));
    expect(erro.codigo).toBe(CODIGOS.MOVIMENTACAO_NAO_ESTORNAVEL);

    produto.ativo = false;
    expect((await erroDe(venda(1))).codigo).toBe(CODIGOS.PRODUTO_INATIVO);
  });
});

describe('concorrência e rollback (banco falso com travas por produto)', () => {
  it('10 saídas simultâneas de 1 unidade com saldo 5: exatamente 5 passam, saldo nunca negativo', async () => {
    produto.estoqueAtual = '5.000';
    const resultados = await Promise.allSettled(Array.from({ length: 10 }, () => venda(1)));

    const ok = resultados.filter((r) => r.status === 'fulfilled');
    const falhas = resultados.filter((r) => r.status === 'rejected');
    expect(ok).toHaveLength(5);
    expect(falhas).toHaveLength(5);
    expect(falhas.every((f) => f.reason.codigo === CODIGOS.SALDO_INSUFICIENTE)).toBe(true);

    expect(db.produtos.get(produto.id).estoqueAtual).toBe('0.000');
    expect(db.saidas).toHaveLength(5);
    // cada saída enxergou um saldo diferente: 4,3,2,1,0
    expect(db.saidas.map((s) => s.saldoApos).sort()).toEqual(['0.000', '1.000', '2.000', '3.000', '4.000']);
    // alerta de estoque baixo criado uma única vez (mínimo = 2)
    expect(db.alertas.filter((a) => a.tipo === 'ESTOQUE_BAIXO')).toHaveLength(1);
  });

  it('duas autorizações simultâneas da mesma saída: só uma vale e o saldo baixa uma vez', async () => {
    produto.controlaValidade = true;
    semearEntrada({ produtoId: produto.id, quantidade: 10, validade: dataDaquiA(4) });
    produto.estoqueAtual = '10.000';
    const pendente = await venda(3);

    const [a, b] = await Promise.allSettled([
      estoqueService.autorizarSaida(pendente.id, outroGerente, null),
      estoqueService.autorizarSaida(pendente.id, admin, null),
    ]);
    const statuses = [a, b].map((r) => r.status).sort();
    expect(statuses).toEqual(['fulfilled', 'rejected']);
    const rejeitada = [a, b].find((r) => r.status === 'rejected');
    expect(rejeitada.reason.codigo).toBe(CODIGOS.MOVIMENTACAO_JA_PROCESSADA);
    expect(db.produtos.get(produto.id).estoqueAtual).toBe('7.000');
  });

  it('dois estornos simultâneos da mesma saída: devolve o saldo uma única vez', async () => {
    await entrada({ quantidade: '10' });
    const s = await venda(4); // saldo 6
    const j = { justificativa: 'Venda lançada em duplicidade' };
    const r = await Promise.allSettled([
      estoqueService.estornarSaida(s.id, j, gerente, null),
      estoqueService.estornarSaida(s.id, j, outroGerente, null),
    ]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(db.produtos.get(produto.id).estoqueAtual).toBe('10.000');
  });

  it('recusa e autorização simultâneas da mesma saída pendente: só uma vence', async () => {
    produto.controlaValidade = true;
    semearEntrada({ produtoId: produto.id, quantidade: 10, validade: dataDaquiA(4) });
    produto.estoqueAtual = '10.000';
    const pendente = await venda(2);
    const r = await Promise.allSettled([
      estoqueService.autorizarSaida(pendente.id, outroGerente, null),
      estoqueService.recusarSaida(pendente.id, { motivo: 'Cliente cancelou' }, admin, null),
    ]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    const saldo = db.produtos.get(produto.id).estoqueAtual;
    const status = db.saidas[0].status;
    expect(status === 'CONCLUIDA' ? saldo === '8.000' : saldo === '10.000').toBe(true);
  });

  it('se a baixa condicional falhar no meio, a transação desfaz tudo (saída e auditoria não ficam)', async () => {
    produto.estoqueAtual = '5.000';
    vi.spyOn(estoqueRepository, 'baixarSaldo').mockResolvedValueOnce(0);
    const erro = await erroDe(venda(1));
    expect(erro.codigo).toBe(CODIGOS.SALDO_INSUFICIENTE);
    expect(db.saidas).toHaveLength(0);
    expect(db.auditoria).toHaveLength(0);
    expect(db.produtos.get(produto.id).estoqueAtual).toBe('5.000');
  });
});