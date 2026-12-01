import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authService } from '../back-end/src/services/auth.service.js';
import { usuarioRepository } from '../back-end/src/repositories/usuario.repository.js';
import { gerarHash } from '../back-end/src/utils/hash.js';
import { CODIGOS } from '../back-end/src/errors/codigos.js';
import { db, reset, criarUsuario } from './helpers/fakeDb.js';
import { erroDe } from './helpers/util.js';

let usuario;

beforeEach(async () => {
  reset();
  vi.restoreAllMocks();
  usuario = criarUsuario({ nome: 'Maria', perfil: 'GERENTE', login: 'maria', senhaHash: await gerarHash('Senha123') });
});

const tentar = (senha) => authService.login({ login: 'maria', senha }, '9.9.9.9');
const registro = () => db.usuarios.find((u) => u.id === usuario.id);

describe('A3 - bloqueio de login sem corrida', () => {
  it('login correto devolve token e zera o contador', async () => {
    await erroDe(tentar('errada1'));
    expect(registro().tentativasLogin).toBe(1);
    const r = await tentar('Senha123');
    expect(r.token).toBeTruthy();
    expect(r.usuario).not.toHaveProperty('senhaHash');
    expect(registro().tentativasLogin).toBe(0);
  });

  it('4 senhas erradas EM PARALELO contam 4 (nenhuma tentativa se perde)', async () => {
    const erros = await Promise.all([1, 2, 3, 4].map(() => erroDe(tentar('errada1'))));
    expect(erros.every((e) => e.codigo === CODIGOS.CREDENCIAIS_INVALIDAS && e.status === 401)).toBe(true);
    expect(registro().tentativasLogin).toBe(4);
    expect(registro().bloqueadoAte).toBeNull();
  });

  it('chuva de tentativas em paralelo bloqueia a conta e audita o bloqueio', async () => {
    await Promise.all(Array.from({ length: 12 }, () => erroDe(tentar('errada1'))));
    expect(registro().bloqueadoAte.getTime()).toBeGreaterThan(Date.now());
    expect(db.auditoria.some((a) => a.acao === 'LOGIN_BLOQUEADO')).toBe(true);

    const erro = await erroDe(tentar('Senha123')); // mesmo com a senha certa
    expect(erro.status).toBe(423);
    expect(erro.codigo).toBe(CODIGOS.CONTA_BLOQUEADA);
  });

  it('senha certa que chega junto com o bloqueio (leitura antiga) NÃO entra: 423 e sem token', async () => {
    const velho = { ...registro(), bloqueadoAte: null }; // o que a requisição "viu" antes do bloqueio
    registro().bloqueadoAte = new Date(Date.now() + 10 * 60000); // outra requisição bloqueou
    vi.spyOn(usuarioRepository, 'buscarPorLogin').mockResolvedValueOnce(velho);

    const erro = await erroDe(tentar('Senha123'));
    expect(erro.status).toBe(423);
    expect(erro.codigo).toBe(CODIGOS.CONTA_BLOQUEADA);
    expect(db.auditoria.some((a) => a.acao === 'LOGIN')).toBe(false);
  });

  it('usuário inexistente e senha errada recebem a mesma resposta', async () => {
    const e1 = await erroDe(authService.login({ login: 'ninguem', senha: 'x12345678' }, null));
    const e2 = await erroDe(tentar('errada1'));
    expect(e1.message).toBe(e2.message);
    expect(e1.codigo).toBe(CODIGOS.CREDENCIAIS_INVALIDAS);
    expect(e2.codigo).toBe(CODIGOS.CREDENCIAIS_INVALIDAS);
  });

  it('trocar senha: erros com códigos próprios', async () => {
    const e1 = await erroDe(authService.trocarSenha(usuario.id, { senhaAtual: 'errada1', novaSenha: 'Nova12345' }, null));
    expect(e1.codigo).toBe(CODIGOS.SENHA_ATUAL_INCORRETA);
    const e2 = await erroDe(authService.trocarSenha(usuario.id, { senhaAtual: 'Senha123', novaSenha: 'Senha123' }, null));
    expect(e2.codigo).toBe(CODIGOS.SENHA_IGUAL_ATUAL);
  });
});