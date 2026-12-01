import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../back-end/src/app.js';
import { gerarToken } from '../back-end/src/utils/jwt.js';
import { PERMISSOES, tiposDeAlertaDoPerfil } from '../back-end/src/config/permissoes.js';
import { db, reset, criarProduto, criarUsuario, semearEntrada } from './helpers/fakeDb.js';
import { dataDaquiA } from './helpers/util.js';

let tokens, produto;
const com = (perfil) => ({ Authorization: `Bearer ${tokens[perfil]}` });

beforeEach(() => {
  reset();
  const admin = criarUsuario({ perfil: 'ADMIN' });
  const gerente = criarUsuario({ perfil: 'GERENTE' });
  const financeiro = criarUsuario({ perfil: 'FINANCEIRO' });
  tokens = Object.fromEntries(
    [admin, gerente, financeiro].map((u) => [u.perfil, gerarToken({ sub: String(u.id), perfil: u.perfil })])
  );
  produto = criarProduto({ estoqueMinimo: '2.000' });
  db.config.set('DIAS_ALERTA_VENCIMENTO', '30');
});

const entrada = (qtd = 10, perfil = 'GERENTE') =>
  request(app).post('/api/estoque/entradas').set(com(perfil)).send({ produtoId: produto.id, quantidade: qtd, custoUnitario: 10 });
const saida = (qtd, perfil = 'GERENTE', extra = {}) =>
  request(app).post('/api/estoque/saidas').set(com(perfil)).send({ produtoId: produto.id, quantidade: qtd, ...extra });

describe('A2 - permissões por perfil (config/permissoes.js)', () => {
  it('a matriz do documento está centralizada', () => {
    expect(PERMISSOES.estoque.escrever).toEqual(['ADMIN', 'GERENTE']);
    expect(PERMISSOES.estoque.ler).toContain('FINANCEIRO');
    expect(PERMISSOES.financeiro.escrever).toEqual(['ADMIN', 'FINANCEIRO']);
    expect(PERMISSOES.financeiro.ler).toContain('GERENTE');
    expect(PERMISSOES.financeiro.reabrir).toEqual(['ADMIN']);
    expect(PERMISSOES.usuarios.escrever).toEqual(['ADMIN']);
    expect(tiposDeAlertaDoPerfil('FINANCEIRO')).toEqual(['COBRANCA_VENCENDO', 'COBRANCA_VENCIDA']);
    expect(tiposDeAlertaDoPerfil('GERENTE')).toContain('ESTOQUE_BAIXO');
  });

  it('sem token: 401 NAO_AUTENTICADO', async () => {
    const r = await request(app).get('/api/estoque');
    expect(r.status).toBe(401);
    expect(r.body.codigo).toBe('NAO_AUTENTICADO');
  });

  it('FINANCEIRO consulta estoque, mas não consegue gravar nenhuma movimentação', async () => {
    expect((await request(app).get('/api/estoque').set(com('FINANCEIRO'))).status).toBe(200);
    const rotas = [
      ['post', '/api/estoque/entradas'],
      ['post', '/api/estoque/saidas'],
      ['post', '/api/estoque/ajustes'],
      ['post', '/api/estoque/entradas/1/estorno'],
      ['post', '/api/estoque/saidas/1/estorno'],
      ['patch', '/api/estoque/saidas/1/autorizar'],
      ['patch', '/api/estoque/saidas/1/recusar'],
    ];
    for (const [metodo, url] of rotas) {
      const r = await request(app)[metodo](url).set(com('FINANCEIRO')).send({});
      expect(r.status, `${metodo} ${url}`).toBe(403);
      expect(r.body.codigo).toBe('SEM_PERMISSAO');
    }
  });

  it('só o ADMIN cria usuários (critério 9)', async () => {
    const dados = { nome: 'Novo Usuario', cargo: 'Caixa', login: 'novo.user', senha: 'Senha1234', perfil: 'GERENTE' };
    expect((await request(app).post('/api/usuarios').set(com('GERENTE')).send(dados)).status).toBe(403);
    expect((await request(app).post('/api/usuarios').set(com('FINANCEIRO')).send(dados)).status).toBe(403);
    const r = await request(app).post('/api/usuarios').set(com('ADMIN')).send(dados);
    expect(r.status).toBe(201);
    expect(r.body).not.toHaveProperty('senhaHash');
  });

  it('produtos e categorias: escrita fechada para o FINANCEIRO; excluir produto só ADMIN', async () => {
    expect((await request(app).post('/api/produtos').set(com('FINANCEIRO')).send({})).status).toBe(403);
    expect((await request(app).post('/api/categorias').set(com('FINANCEIRO')).send({})).status).toBe(403);
    expect((await request(app).patch('/api/produtos/1').set(com('FINANCEIRO')).send({})).status).toBe(403);
    expect((await request(app).delete('/api/produtos/1').set(com('GERENTE'))).status).toBe(403);
  });
});

describe('critérios de aceite via HTTP', () => {
  it('1) saída acima do saldo: 409, mensagem clara e codigo SALDO_INSUFICIENTE', async () => {
    await entrada(3);
    const r = await saida(5);
    expect(r.status).toBe(409);
    expect(r.body.codigo).toBe('SALDO_INSUFICIENTE');
    expect(r.body.erro).toMatch(/Saldo insuficiente: disponível 3 UN, solicitado 5 UN/);
  });

  it('2) e 6) saldo muda na hora e o histórico de saídas mostra o que restou', async () => {
    expect((await entrada(10)).body.saldoApos).toBe('10.000');
    const s = await saida(4);
    expect(s.status).toBe(201);
    expect(s.body.saldoApos).toBe('6.000');

    const consulta = await request(app).get('/api/estoque').set(com('GERENTE'));
    expect(consulta.body.dados[0].estoqueAtual).toBe('6.000');

    const hist = await request(app).get('/api/estoque/saidas').set(com('FINANCEIRO'));
    expect(hist.status).toBe(200);
    expect(hist.body.dados[0]).toMatchObject({ quantidade: '4.000', saldoApos: '6.000', status: 'CONCLUIDA' });
  });

  it('5) saída de produto próximo do vencimento só conclui após autorização de outro gerente', async () => {
    produto.controlaValidade = true;
    produto.estoqueAtual = '10.000';
    semearEntrada({ produtoId: produto.id, quantidade: 10, validade: dataDaquiA(5) });

    const pedido = await saida(2, 'GERENTE');
    expect(pedido.status).toBe(201);
    expect(pedido.body).toMatchObject({ status: 'PENDENTE', requerAutorizacao: true, codigo: 'AUTORIZACAO_PENDENTE', saldoApos: null });
    expect(db.produtos.get(produto.id).estoqueAtual).toBe('10.000');

    const liberada = await request(app).patch(`/api/estoque/saidas/${pedido.body.id}/autorizar`).set(com('ADMIN'));
    expect(liberada.status).toBe(200);
    expect(liberada.body).toMatchObject({ status: 'CONCLUIDA', saldoApos: '8.000' });

    const denovo = await request(app).patch(`/api/estoque/saidas/${pedido.body.id}/autorizar`).set(com('ADMIN'));
    expect(denovo.status).toBe(409);
    expect(denovo.body.codigo).toBe('SAIDA_NAO_PENDENTE');
  });

  it('validação: 400 com codigo VALIDACAO e detalhes por campo', async () => {
    const r = await request(app).post('/api/estoque/saidas').set(com('GERENTE')).send({ produtoId: produto.id, quantidade: -1 });
    expect(r.status).toBe(400);
    expect(r.body.codigo).toBe('VALIDACAO');
    expect(r.body.detalhes[0]).toHaveProperty('campo');
  });

  it('8 requisições HTTP simultâneas de 1 unidade com saldo 5: 5 criadas e 3 com 409', async () => {
    produto.estoqueAtual = '5.000';
    const rs = await Promise.all(Array.from({ length: 8 }, () => saida(1)));
    expect(rs.filter((r) => r.status === 201)).toHaveLength(5);
    const rec = rs.filter((r) => r.status === 409);
    expect(rec).toHaveLength(3);
    expect(rec.every((r) => r.body.codigo === 'SALDO_INSUFICIENTE')).toBe(true);
    expect(db.produtos.get(produto.id).estoqueAtual).toBe('0.000');
  });
});

describe('A4 - formato de erro', () => {
  it('rota inexistente e JSON inválido trazem codigo', async () => {
    const a = await request(app).get('/api/nao-existe');
    expect(a.status).toBe(404);
    expect(a.body.codigo).toBe('NAO_ENCONTRADO');

    const b = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{ quebrado');
    expect(b.status).toBe(400);
    expect(b.body.codigo).toBe('JSON_INVALIDO');
  });

  it('login: credenciais inválidas devolve 401 com codigo', async () => {
    const r = await request(app).post('/api/auth/login').send({ login: 'ninguem', senha: 'x12345678' });
    expect(r.status).toBe(401);
    expect(r.body).toMatchObject({ erro: 'Login ou senha inválidos', codigo: 'CREDENCIAIS_INVALIDAS' });
  });
});