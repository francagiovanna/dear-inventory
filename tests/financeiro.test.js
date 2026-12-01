import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../back-end/src/app.js';
import { calcularLucro } from '../back-end/src/config/financeiro.js';
import { CODIGOS } from '../back-end/src/errors/codigos.js';
import { financeiroService } from '../back-end/src/services/financeiro.service.js';
import { gerarToken } from '../back-end/src/utils/jwt.js';
import { db, reset, criarUsuario } from './helpers/fakeDb.js';
import { despesas, resetFinanceiro, semearDespesa, semearEntradaCompra, semearSaida } from './helpers/fakeFinanceiro.js';
import { diasAFrente, erroDe } from './helpers/util.js';

let tokens, admin, financeiro, gerente;
const com = (perfil) => ({ Authorization: `Bearer ${tokens[perfil]}` });
const api = (metodo, url, perfil, corpo) => {
  const r = request(app)[metodo](`/api/financeiro${url}`).set(com(perfil));
  return corpo === undefined ? r : r.send(corpo);
};
const auditoriaDe = (acao) => db.auditoria.filter((a) => a.acao === acao);

beforeEach(() => {
  reset();
  resetFinanceiro();
  admin = criarUsuario({ nome: 'Dono', perfil: 'ADMIN' });
  gerente = criarUsuario({ nome: 'Gerente', perfil: 'GERENTE' });
  financeiro = criarUsuario({ nome: 'Fin', perfil: 'FINANCEIRO' });
  tokens = Object.fromEntries(
    [admin, gerente, financeiro].map((u) => [u.perfil, gerarToken({ sub: String(u.id), perfil: u.perfil })])
  );
});

const nova = (extra = {}) => ({
  descricao: 'Conta de luz',
  categoria: 'energia/agua/internet',
  valor: '1200,50',
  vencimento: diasAFrente(5),
  ...extra,
});

describe('RF-25 / RF-31 - lançar despesa', () => {
  it('FINANCEIRO lança; categoria é normalizada, valor vira string com 2 casas e a ação é auditada', async () => {
    const r = await api('post', '/despesas', 'FINANCEIRO', nova({ observacao: 'Ref. outubro' }));
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({
      descricao: 'Conta de luz',
      categoria: 'Energia/Água/Internet',
      valor: '1200.50',
      situacao: 'PENDENTE',
      cancelada: false,
      vencida: false,
      diasParaVencer: 5,
      usuario: { id: financeiro.id },
    });
    expect(r.body.vencimento).toBe(diasAFrente(5));
    expect(auditoriaDe('CRIAR_DESPESA')).toHaveLength(1);
    expect(auditoriaDe('CRIAR_DESPESA')[0].usuarioId).toBe(financeiro.id);
  });

  it('aceita conta já vencida (lançamento atrasado)', async () => {
    const r = await api('post', '/despesas', 'ADMIN', nova({ vencimento: diasAFrente(-3) }));
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ vencida: true, diasParaVencer: -3 });
  });

  it('validação: valor zero/negativo, categoria fora da lista, data impossível e campos faltando', async () => {
    const casos = [
      [{ valor: 0 }, 'valor'],
      [{ valor: '-5' }, 'valor'],
      [{ valor: '1e3' }, 'valor'],
      [{ categoria: 'Viagens' }, 'categoria'],
      [{ vencimento: '2026-02-31' }, 'vencimento'],
      [{ vencimento: '1999-12-31' }, 'vencimento'],
      [{ descricao: 'ab' }, 'descricao'],
    ];
    for (const [parte, campo] of casos) {
      const r = await api('post', '/despesas', 'FINANCEIRO', nova(parte));
      expect(r.status, JSON.stringify(parte)).toBe(400);
      expect(r.body.codigo).toBe('VALIDACAO');
      expect(r.body.detalhes.some((d) => d.campo === campo)).toBe(true);
    }
    expect((await api('post', '/despesas', 'FINANCEIRO', {})).status).toBe(400);
    expect(despesas).toHaveLength(0);
  });

  it('GET /categorias devolve a lista padrão', async () => {
    const r = await api('get', '/categorias', 'GERENTE');
    expect(r.status).toBe(200);
    expect(r.body).toContain('Aluguel');
    expect(r.body).toHaveLength(7);
  });
});

describe('RF-30 - editar despesa', () => {
  it('pendente edita e audita antes/depois', async () => {
    const d = semearDespesa({ descricao: 'Aluguel', valor: '1000', vencimento: diasAFrente(10), categoria: 'Aluguel' });
    const r = await api('patch', `/despesas/${d.id}`, 'FINANCEIRO', { valor: '1100,00', observacao: 'reajuste' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ valor: '1100.00', observacao: 'reajuste' });
    const log = auditoriaDe('EDITAR_DESPESA');
    expect(log).toHaveLength(1);
    expect(log[0].detalhes.antes.valor).toBe('1000.00');
    expect(log[0].detalhes.depois.valor).toBe('1100.00');
  });

  it('despesa PAGA não altera valor, vencimento nem descrição: 409 DESPESA_PAGA e nada muda', async () => {
    const d = semearDespesa({ valor: '500', vencimento: diasAFrente(1), situacao: 'PAGA', dataPagamento: new Date() });
    for (const corpo of [{ valor: '1' }, { vencimento: diasAFrente(9) }, { descricao: 'Outro nome' }]) {
      const r = await api('patch', `/despesas/${d.id}`, 'ADMIN', corpo);
      expect(r.status).toBe(409);
      expect(r.body.codigo).toBe('DESPESA_PAGA');
    }
    expect(despesas[0]).toMatchObject({ valor: '500.00', descricao: 'Despesa' });
    expect(auditoriaDe('EDITAR_DESPESA')).toHaveLength(0);
  });

  it('despesa cancelada também não edita; id inexistente é 404; body vazio é 400', async () => {
    const d = semearDespesa({ vencimento: diasAFrente(1), cancelada: true });
    expect((await api('patch', `/despesas/${d.id}`, 'ADMIN', { valor: '2' })).body.codigo).toBe('DESPESA_CANCELADA');
    expect((await api('patch', '/despesas/999', 'ADMIN', { valor: '2' })).status).toBe(404);
    expect((await api('patch', `/despesas/${d.id}`, 'ADMIN', {})).status).toBe(400);
  });
});

describe('pagar despesa (RF-25) com proteção contra pagamento duplo', () => {
  it('PENDENTE -> PAGA com data de hoje por padrão, sem body', async () => {
    const d = semearDespesa({ vencimento: diasAFrente(2) });
    const r = await request(app).patch(`/api/financeiro/despesas/${d.id}/pagar`).set(com('FINANCEIRO'));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ situacao: 'PAGA', vencida: false, diasParaVencer: null });
    expect(r.body.dataPagamento).toBeTruthy();
    expect(auditoriaDe('PAGAR_DESPESA')).toHaveLength(1);
  });

  it('aceita data de pagamento passada e recusa data futura (DATA_FUTURA)', async () => {
    const d = semearDespesa({ vencimento: diasAFrente(2) });
    const futura = await api('patch', `/despesas/${d.id}/pagar`, 'ADMIN', { dataPagamento: diasAFrente(1) });
    expect(futura.status).toBe(400);
    expect(futura.body.codigo).toBe('DATA_FUTURA');
    expect(despesas[0].situacao).toBe('PENDENTE');

    const ok = await api('patch', `/despesas/${d.id}/pagar`, 'ADMIN', { dataPagamento: diasAFrente(-2) });
    expect(ok.status).toBe(200);
    expect(auditoriaDe('PAGAR_DESPESA')[0].detalhes.dataPagamento).toBe(diasAFrente(-2));
  });

  it('pagamento duplicado SIMULTÂNEO: só um vale, o outro recebe 409 DESPESA_PAGA, 1 auditoria', async () => {
    const d = semearDespesa({ vencimento: diasAFrente(2) });
    const rs = await Promise.all([
      api('patch', `/despesas/${d.id}/pagar`, 'FINANCEIRO', {}),
      api('patch', `/despesas/${d.id}/pagar`, 'ADMIN', {}),
      api('patch', `/despesas/${d.id}/pagar`, 'FINANCEIRO', {}),
    ]);
    expect(rs.filter((r) => r.status === 200)).toHaveLength(1);
    const perdedores = rs.filter((r) => r.status === 409);
    expect(perdedores).toHaveLength(2);
    expect(perdedores.every((r) => r.body.codigo === 'DESPESA_PAGA')).toBe(true);
    expect(auditoriaDe('PAGAR_DESPESA')).toHaveLength(1);
  });

  it('pagar e cancelar ao mesmo tempo: só uma operação vence', async () => {
    const d = semearDespesa({ vencimento: diasAFrente(2) });
    const [a, b] = await Promise.all([
      api('patch', `/despesas/${d.id}/pagar`, 'FINANCEIRO', {}),
      api('post', `/despesas/${d.id}/cancelar`, 'ADMIN', { justificativa: 'Lançada em duplicidade' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const final = despesas[0];
    expect(final.situacao === 'PAGA' || final.cancelada).toBe(true);
    expect(final.situacao === 'PAGA' && final.cancelada).toBe(false);
    expect(auditoriaDe('PAGAR_DESPESA').length + auditoriaDe('CANCELAR_DESPESA').length).toBe(1);
  });

  it('pagar despesa cancelada: 409 DESPESA_CANCELADA', async () => {
    const d = semearDespesa({ vencimento: diasAFrente(2), cancelada: true });
    const r = await api('patch', `/despesas/${d.id}/pagar`, 'ADMIN', {});
    expect(r.status).toBe(409);
    expect(r.body.codigo).toBe('DESPESA_CANCELADA');
  });
});

describe('reabrir (só ADMIN) e cancelar', () => {
  it('só o ADMIN reabre; justificativa mínima; volta para PENDENTE e fica auditado', async () => {
    const d = semearDespesa({ vencimento: diasAFrente(2), situacao: 'PAGA', dataPagamento: new Date(), valor: '80' });
    const corpo = { justificativa: 'Pagamento lançado no valor errado' };
    expect((await api('post', `/despesas/${d.id}/reabrir`, 'FINANCEIRO', corpo)).status).toBe(403);
    expect((await api('post', `/despesas/${d.id}/reabrir`, 'GERENTE', corpo)).status).toBe(403);
    expect((await api('post', `/despesas/${d.id}/reabrir`, 'ADMIN', { justificativa: 'curta' })).status).toBe(400);
    expect(despesas[0].situacao).toBe('PAGA');

    const r = await api('post', `/despesas/${d.id}/reabrir`, 'ADMIN', corpo);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ situacao: 'PENDENTE', dataPagamento: null });
    expect(auditoriaDe('REABRIR_DESPESA')[0].detalhes.justificativa).toBe(corpo.justificativa);

    // depois de reaberta, volta a poder ser editada
    expect((await api('patch', `/despesas/${d.id}`, 'FINANCEIRO', { valor: '90' })).status).toBe(200);
  });

  it('reabrir uma despesa que não está paga: 409 DESPESA_NAO_PAGA', async () => {
    const d = semearDespesa({ vencimento: diasAFrente(2) });
    const r = await api('post', `/despesas/${d.id}/reabrir`, 'ADMIN', { justificativa: 'Teste de reabertura' });
    expect(r.status).toBe(409);
    expect(r.body.codigo).toBe('DESPESA_NAO_PAGA');
  });

  it('cancelar: só PENDENTE; marca (nunca apaga), audita e some das listagens padrão', async () => {
    const d = semearDespesa({ vencimento: diasAFrente(2) });
    const r = await api('post', `/despesas/${d.id}/cancelar`, 'FINANCEIRO', { justificativa: 'Fornecedor cancelou o pedido' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ cancelada: true, justificativaCancelamento: 'Fornecedor cancelou o pedido' });
    expect(despesas).toHaveLength(1); // continua no banco
    expect(auditoriaDe('CANCELAR_DESPESA')).toHaveLength(1);

    expect((await api('get', '/despesas', 'ADMIN')).body.dados).toHaveLength(0);
    expect((await api('get', '/despesas?incluirCanceladas=true', 'ADMIN')).body.dados).toHaveLength(1);

    const denovo = await api('post', `/despesas/${d.id}/cancelar`, 'ADMIN', { justificativa: 'Cancelando outra vez' });
    expect(denovo.body.codigo).toBe('DESPESA_CANCELADA');
  });

  it('despesa PAGA não cancela: 409 DESPESA_PAGA', async () => {
    const d = semearDespesa({ vencimento: diasAFrente(2), situacao: 'PAGA', dataPagamento: new Date() });
    const r = await api('post', `/despesas/${d.id}/cancelar`, 'ADMIN', { justificativa: 'Tentando cancelar paga' });
    expect(r.status).toBe(409);
    expect(r.body.codigo).toBe('DESPESA_PAGA');
  });
});

describe('listagem de despesas (filtros, ordenação, totais)', () => {
  beforeEach(() => {
    semearDespesa({ descricao: 'Aluguel loja', categoria: 'Aluguel', valor: '1000', vencimento: diasAFrente(-5) }); // vencida
    semearDespesa({ descricao: 'Energia', categoria: 'Energia/Água/Internet', valor: '300.50', vencimento: diasAFrente(3) });
    semearDespesa({ descricao: 'Imposto federal', categoria: 'Impostos', valor: '200', vencimento: diasAFrente(-10), situacao: 'PAGA', dataPagamento: new Date() });
    semearDespesa({ descricao: 'Cancelada', categoria: 'Outros', valor: '999', vencimento: diasAFrente(1), cancelada: true });
  });

  it('totais cobrem todo o filtro e a lista padrão oculta canceladas', async () => {
    const r = await api('get', '/despesas', 'GERENTE');
    expect(r.status).toBe(200);
    expect(r.body.dados).toHaveLength(3);
    expect(r.body.totais).toEqual({
      quantidade: 3,
      valorTotal: '1500.50',
      pendente: { quantidade: 2, valor: '1300.50' },
      paga: { quantidade: 1, valor: '200.00' },
      vencidas: { quantidade: 1, valor: '1000.00' },
    });
    expect(r.body.paginacao).toMatchObject({ pagina: 1, total: 3, totalPaginas: 1 });
  });

  it('filtros: situação, categoria (sem acento), busca, vencidas e período', async () => {
    expect((await api('get', '/despesas?situacao=PAGA', 'ADMIN')).body.dados.map((d) => d.descricao)).toEqual(['Imposto federal']);
    expect((await api('get', '/despesas?categoria=energia/agua/internet', 'ADMIN')).body.dados).toHaveLength(1);
    expect((await api('get', '/despesas?busca=alug', 'ADMIN')).body.dados[0].descricao).toBe('Aluguel loja');
    const vencidas = await api('get', '/despesas?vencidas=true', 'ADMIN');
    expect(vencidas.body.dados.map((d) => d.descricao)).toEqual(['Aluguel loja']);
    const periodo = await api('get', `/despesas?inicio=${diasAFrente(-6)}&fim=${diasAFrente(4)}`, 'ADMIN');
    expect(periodo.body.dados.map((d) => d.descricao)).toEqual(['Aluguel loja', 'Energia']);
    // vencidas + situação PAGA = nada
    expect((await api('get', '/despesas?vencidas=true&situacao=PAGA', 'ADMIN')).body.dados).toHaveLength(0);
  });

  it('ordenação por coluna e paginação', async () => {
    const porValor = await api('get', '/despesas?ordenarPor=valor&ordem=desc', 'ADMIN');
    expect(porValor.body.dados.map((d) => d.valor)).toEqual(['1000.00', '300.50', '200.00']);
    const pag = await api('get', '/despesas?limite=2&pagina=2', 'ADMIN');
    expect(pag.body.dados).toHaveLength(1);
    expect(pag.body.paginacao).toMatchObject({ total: 3, totalPaginas: 2 });
  });

  it('parâmetros fora da whitelist ou dos limites: 400', async () => {
    for (const q of ['ordenarPor=senha', 'ordem=cima', 'limite=500', 'pagina=0', 'situacao=XYZ', 'categoria=Viagens',
      'inicio=2026-02-31', `inicio=${diasAFrente(0)}&fim=${diasAFrente(-1)}`, 'inicio=2020-01-01&fim=2026-01-01', 'vencidas=talvez']) {
      const r = await api('get', `/despesas?${q}`, 'ADMIN');
      expect(r.status, q).toBe(400);
      expect(r.body.codigo).toBe('VALIDACAO');
    }
  });

  it('GET /despesas/:id', async () => {
    expect((await api('get', '/despesas/1', 'GERENTE')).body).toMatchObject({ id: 1, descricao: 'Aluguel loja', vencida: true });
    expect((await api('get', '/despesas/999', 'GERENTE')).status).toBe(404);
    expect((await api('get', '/despesas/abc', 'GERENTE')).status).toBe(400);
  });
});

describe('RF-28 - cobranças e vencimentos', () => {
  beforeEach(() => {
    semearDespesa({ descricao: 'Vencida 5d', valor: '100', vencimento: diasAFrente(-5) });
    semearDespesa({ descricao: 'Vence hoje', valor: '50', vencimento: diasAFrente(0) });
    semearDespesa({ descricao: 'Vence em 3d', valor: '25.50', vencimento: diasAFrente(3) });
    semearDespesa({ descricao: 'Vence em 10d', valor: '10', vencimento: diasAFrente(10) });
    semearDespesa({ descricao: 'Paga', valor: '999', vencimento: diasAFrente(-2), situacao: 'PAGA', dataPagamento: new Date() });
    semearDespesa({ descricao: 'Cancelada', valor: '888', vencimento: diasAFrente(-2), cancelada: true });
  });

  it('usa DIAS_ALERTA_COBRANCA = 7 por padrão: vencidas e a vencer, com dias e totais', async () => {
    const r = await api('get', '/vencimentos', 'GERENTE');
    expect(r.status).toBe(200);
    expect(r.body.diasAlerta).toBe(7);
    expect(r.body.vencidas.map((d) => [d.descricao, d.diasEmAtraso])).toEqual([['Vencida 5d', 5]]);
    expect(r.body.aVencer.map((d) => [d.descricao, d.diasParaVencer])).toEqual([['Vence hoje', 0], ['Vence em 3d', 3]]);
    expect(r.body.totais).toEqual({
      vencidas: { quantidade: 1, valor: '100.00' },
      aVencer: { quantidade: 2, valor: '75.50' },
      geral: { quantidade: 3, valor: '175.50' },
    });
    expect(r.body.truncado).toBe(false);
  });

  it('respeita a configuração da tabela configuracoes', async () => {
    db.config.set('DIAS_ALERTA_COBRANCA', '15');
    const r = await api('get', '/vencimentos', 'FINANCEIRO');
    expect(r.body.diasAlerta).toBe(15);
    expect(r.body.aVencer.map((d) => d.descricao)).toContain('Vence em 10d');
  });
});

describe('RF-26 / RF-27 - resumo e lucro', () => {
  // Período de teste fixo: outubro de 2026. Fuso de São Paulo (UTC-3).
  const P = 'inicio=2026-10-01&fim=2026-10-31';

  function cenario() {
    // compras (entram em totalEntradas): 100 x 5,00 + 50 x 6,00 = 800,00
    semearEntradaCompra({ quantidade: 100, custoUnitario: 5, dataEntrada: new Date('2026-10-02T12:00:00-03:00') });
    semearEntradaCompra({ quantidade: 50, custoUnitario: 6, dataEntrada: new Date('2026-10-20T12:00:00-03:00') });
    // fora do total de compras: ajuste, estornada e fora do período
    semearEntradaCompra({ quantidade: 10, custoUnitario: 5, tipo: 'AJUSTE', dataEntrada: new Date('2026-10-05T12:00:00-03:00') });
    semearEntradaCompra({ quantidade: 99, custoUnitario: 5, status: 'ESTORNADA', dataEntrada: new Date('2026-10-05T12:00:00-03:00') });
    semearEntradaCompra({ quantidade: 99, custoUnitario: 5, dataEntrada: new Date('2026-09-30T23:59:00-03:00') });

    // vendas: a 1ª é às 23:30 do dia 31 em São Paulo (já é dia 1 em UTC) e TEM que entrar
    semearSaida({ quantidade: 200, valorUnitario: 10, custoUnitario: 5, dataSaida: new Date('2026-10-31T23:30:00-03:00') }); // 2000 / 1000
    semearSaida({ quantidade: 100, valorUnitario: 12.5, custoUnitario: 6, dataSaida: new Date('2026-10-10T10:00:00-03:00') }); // 1250 / 600
    // descarte e perda (custo): 4 x 5 + 2 x 6 = 32
    semearSaida({ tipo: 'DESCARTE', quantidade: 4, custoUnitario: 5, dataSaida: new Date('2026-10-12T10:00:00-03:00') });
    semearSaida({ tipo: 'PERDA', quantidade: 2, custoUnitario: 6, dataSaida: new Date('2026-10-13T10:00:00-03:00') });
    // NÃO entram: estornada, pendente, ajuste, e vendas fora do período (00:10 do dia 1/11 e 23:59 de 30/09)
    semearSaida({ quantidade: 100, valorUnitario: 10, custoUnitario: 5, status: 'ESTORNADA', dataSaida: new Date('2026-10-15T10:00:00-03:00') });
    semearSaida({ quantidade: 100, valorUnitario: 10, custoUnitario: 5, status: 'PENDENTE', dataSaida: new Date('2026-10-15T10:00:00-03:00') });
    semearSaida({ tipo: 'AJUSTE', quantidade: 50, custoUnitario: 5, dataSaida: new Date('2026-10-15T10:00:00-03:00') });
    semearSaida({ quantidade: 1, valorUnitario: 999, custoUnitario: 1, dataSaida: new Date('2026-11-01T00:10:00-03:00') });
    semearSaida({ quantidade: 1, valorUnitario: 999, custoUnitario: 1, dataSaida: new Date('2026-09-30T23:59:00-03:00') });

    // despesas por vencimento no período: 1000,00 paga + 150,50 pendente = 1150,50
    semearDespesa({ valor: '1000', vencimento: '2026-10-05', situacao: 'PAGA', dataPagamento: new Date() });
    semearDespesa({ valor: '150.50', vencimento: '2026-10-31' });
    // NÃO entram: cancelada e fora do período
    semearDespesa({ valor: '999', vencimento: '2026-10-10', cancelada: true });
    semearDespesa({ valor: '500', vencimento: '2026-11-01' });
    semearDespesa({ valor: '500', vencimento: '2026-09-30', situacao: 'PAGA', dataPagamento: new Date() });
  }

  it('o lucro bate com a fórmula: vendas - custo das mercadorias vendidas - despesas (critério 8)', async () => {
    cenario();
    const r = await api('get', `/resumo?${P}`, 'FINANCEIRO');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({
      periodo: { inicio: '2026-10-01', fim: '2026-10-31' },
      totalEntradas: '800.00',
      totalSaidas: '3250.00',
      custoMercadoriaVendida: '1600.00',
      despesasPagas: '1000.00',
      despesasPendentes: '150.50',
      despesasTotal: '1150.50',
      perdas: '32.00',
      lucro: '499.50', // 3250 - 1600 - 1150,50
      lucroAposPerdas: '467.50', // 499,50 - 32
    });
  });

  it('a fórmula está isolada em calcularLucro e não usa Float', () => {
    expect(calcularLucro({ vendas: '0.30', custoMercadoriaVendida: '0.10', despesas: '0.10' }).toFixed(2)).toBe('0.10');
    expect(calcularLucro({ vendas: '100', custoMercadoriaVendida: '30', despesas: '80' }).toFixed(2)).toBe('-10.00');
  });

  it('GERENTE e ADMIN também consultam; sem movimento tudo vem zerado', async () => {
    for (const perfil of ['GERENTE', 'ADMIN']) {
      const r = await api('get', `/resumo?${P}`, perfil);
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ lucro: '0.00', lucroAposPerdas: '0.00', totalEntradas: '0.00' });
    }
  });

  it('sem parâmetros usa o mês atual', async () => {
    const r = await api('get', '/resumo', 'ADMIN');
    expect(r.status).toBe(200);
    expect(r.body.periodo.inicio).toMatch(/^\d{4}-\d{2}-01$/);
    expect(r.body.periodo.fim >= r.body.periodo.inicio).toBe(true);
  });

  it('período inválido: só um extremo, invertido, impossível ou acima de 366 dias', async () => {
    for (const q of ['inicio=2026-10-01', 'fim=2026-10-31', 'inicio=2026-10-31&fim=2026-10-01',
      'inicio=2026-02-31&fim=2026-03-01', 'inicio=2025-01-01&fim=2026-12-31']) {
      const r = await api('get', `/resumo?${q}`, 'ADMIN');
      expect(r.status, q).toBe(400);
    }
    // exatamente 366 dias (ano bissexto) ainda é aceito
    expect((await api('get', '/resumo?inicio=2024-01-01&fim=2024-12-31', 'ADMIN')).status).toBe(200);
    // o service também confere (defesa em profundidade)
    const erro = await erroDe(financeiroService.resumo({ inicio: '2020-01-01', fim: '2026-01-01' }));
    expect(erro.codigo).toBe(CODIGOS.PERIODO_MUITO_LONGO);
  });
});

describe('RF-29 / RF-40 - permissões do financeiro (critério 4)', () => {
  it('GERENTE só consulta: lê tudo, não escreve nada', async () => {
    const d = semearDespesa({ vencimento: diasAFrente(2) });
    for (const url of ['/despesas', `/despesas/${d.id}`, '/vencimentos', '/resumo', '/categorias']) {
      expect((await api('get', url, 'GERENTE')).status, url).toBe(200);
    }
    const escritas = [
      ['post', '/despesas', nova()],
      ['patch', `/despesas/${d.id}`, { valor: '5' }],
      ['patch', `/despesas/${d.id}/pagar`, {}],
      ['post', `/despesas/${d.id}/cancelar`, { justificativa: 'Tentando cancelar' }],
      ['post', `/despesas/${d.id}/reabrir`, { justificativa: 'Tentando reabrir' }],
    ];
    for (const [metodo, url, corpo] of escritas) {
      const r = await api(metodo, url, 'GERENTE', corpo);
      expect(r.status, `${metodo} ${url}`).toBe(403);
      expect(r.body.codigo).toBe('SEM_PERMISSAO');
    }
    expect(despesas).toHaveLength(1);
    expect(despesas[0]).toMatchObject({ situacao: 'PENDENTE', cancelada: false, valor: '100.00' });
  });

  it('sem token: 401 em todas as rotas', async () => {
    for (const [metodo, url] of [['get', '/despesas'], ['get', '/resumo'], ['post', '/despesas'], ['get', '/vencimentos']]) {
      expect((await request(app)[metodo](`/api/financeiro${url}`)).status).toBe(401);
    }
  });

  it('FINANCEIRO consulta o estoque, mas não grava nenhuma movimentação de estoque', async () => {
    expect((await request(app).get('/api/estoque').set(com('FINANCEIRO'))).status).toBe(200);
    for (const [metodo, url] of [
      ['post', '/api/estoque/entradas'],
      ['post', '/api/estoque/saidas'],
      ['post', '/api/estoque/ajustes'],
      ['patch', '/api/estoque/saidas/1/autorizar'],
      ['post', '/api/estoque/saidas/1/estorno'],
    ]) {
      const r = await request(app)[metodo](url).set(com('FINANCEIRO')).send({});
      expect(r.status, url).toBe(403);
    }
  });

  it('o ciclo completo do FINANCEIRO: lança, edita, paga; ADMIN reabre', async () => {
    const criada = await api('post', '/despesas', 'FINANCEIRO', nova({ categoria: 'Aluguel', valor: 2500 }));
    const id = criada.body.id;
    expect((await api('patch', `/despesas/${id}`, 'FINANCEIRO', { valor: '2600' })).status).toBe(200);
    expect((await api('patch', `/despesas/${id}/pagar`, 'FINANCEIRO', {})).status).toBe(200);
    expect((await api('patch', `/despesas/${id}`, 'FINANCEIRO', { valor: '1' })).status).toBe(409);
    expect((await api('post', `/despesas/${id}/reabrir`, 'ADMIN', { justificativa: 'Valor pago estava errado' })).status).toBe(200);
    expect(db.auditoria.map((a) => a.acao)).toEqual(['CRIAR_DESPESA', 'EDITAR_DESPESA', 'PAGAR_DESPESA', 'REABRIR_DESPESA']);
  });
});