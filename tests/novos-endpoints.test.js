import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import app from '../back-end/src/app.js';
import { gerarToken } from '../back-end/src/utils/jwt.js';
import { alertaService } from '../back-end/src/services/alerta.service.js';
import { db, reset, criarProduto, criarUsuario } from './helpers/fakeDb.js';

let usuarios;
const auth = (perfil) => ({ Authorization: `Bearer ${gerarToken({ sub: String(usuarios[perfil].id), perfil })}` });

beforeEach(() => {
  reset();
  usuarios = Object.fromEntries(['ADMIN', 'GERENTE', 'FINANCEIRO'].map((perfil) => [perfil, criarUsuario({ perfil })]));
});

describe('relatórios, alertas, painel e auditoria', () => {
  it('protege a auditoria e restringe consulta ao ADMIN', async () => {
    expect((await request(app).get('/api/auditoria')).status).toBe(401);
    expect((await request(app).get('/api/auditoria').set(auth('GERENTE'))).status).toBe(403);
    expect((await request(app).get('/api/auditoria').set(auth('FINANCEIRO'))).status).toBe(403);
    const admin = await request(app).get('/api/auditoria').set(auth('ADMIN'));
    expect(admin.status).toBe(200);
    expect(admin.body.paginacao.total).toBe(0);
  });

  it('retorna estoque real do repository e permite consulta por perfil', async () => {
    criarProduto({ estoqueAtual: '3.000', estoqueMinimo: '2.000', custo: '4.25' });
    const r = await request(app).get('/api/relatorios/estoque').set(auth('GERENTE'));
    expect(r.status).toBe(200);
    expect(r.body.totais.valorEmEstoque).toBe('12.75');
    expect(r.body.dados[0]).toMatchObject({ estoqueAtual: '3.000', valorEmEstoque: '12.75', situacao: 'OK' });
  });

  it('sincroniza alerta de estoque baixo sem duplicar e permite marcá-lo como lido', async () => {
    criarProduto({ estoqueAtual: '1.000', estoqueMinimo: '2.000' });
    const filtros = { pagina: 1, limite: 50, lido: false };
    const primeira = await alertaService.listar('ADMIN', filtros);
    expect(primeira.dados).toHaveLength(1);
    const id = primeira.dados[0].id;
    await alertaService.marcarLido(id, 'ADMIN');
    const novamente = await alertaService.listar('ADMIN', filtros);
    expect(novamente.dados).toHaveLength(0);
    expect(db.alertas).toHaveLength(1);
  });

  it('filtra alertas de estoque do perfil FINANCEIRO', async () => {
    criarProduto({ estoqueAtual: '1.000', estoqueMinimo: '2.000' });
    const r = await alertaService.listar('FINANCEIRO', { pagina: 1, limite: 50 });
    expect(r.dados).toHaveLength(0);
    expect(db.alertas[0].tipo).toBe('ESTOQUE_BAIXO');
  });

  it('monta o painel com totais calculados a partir do estado consultado', async () => {
    criarProduto({ estoqueAtual: '3.000', estoqueMinimo: '2.000', custo: '4.25' });
    const r = await request(app).get('/api/painel/resumo').set(auth('GERENTE'));
    expect(r.status).toBe(200);
    expect(r.body.estoque.valorEmEstoque).toBe('12.75');
    expect(r.body.estoque.produtos).toBe(1);
    expect(r.body.vendas.total).toBe('0.00');
  });
});
