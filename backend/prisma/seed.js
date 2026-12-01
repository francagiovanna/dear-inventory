// prisma/seed.js - usuários iniciais, catálogo, movimentações e financeiro de demonstração
// Rodar com: npx prisma db seed
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === 'production' && !process.env.SEED_ADMIN_SENHA) {
    throw new Error('Em produção, defina SEED_ADMIN_SENHA antes do seed.');
  }
  const senhaInicial = process.env.SEED_ADMIN_SENHA || 'Admin@123';
  const senhaHash = await bcrypt.hash(senhaInicial, 12);


  await prisma.usuario.upsert({
    where: { login: 'admin' },
    update: {
      senhaHash,
      ativo: true,
    },
    create: {
      nome: 'Administrador',
      cargo: 'Administrador / dono',
      login: 'admin',
      senhaHash,
      perfil: 'ADMIN',
    },
  });


  for (const nome of ['Alimentos', 'Bebidas', 'Limpeza', 'Higiene', 'Outros']) {
    await prisma.categoria.upsert({
      where: { nome },
      update: {},
      create: { nome },
    });
  }

  await prisma.configuracao.upsert({
    where: { chave: 'DIAS_ALERTA_VENCIMENTO' },
    update: {},
    create: { chave: 'DIAS_ALERTA_VENCIMENTO', valor: '30' },
  });

  await prisma.configuracao.upsert({
    where: { chave: 'DIAS_ALERTA_COBRANCA' },
    update: {},
    create: { chave: 'DIAS_ALERTA_COBRANCA', valor: '7' },
  });

  if (process.env.NODE_ENV !== 'production') {
    const senhaDemo = process.env.SEED_DEMO_SENHA || 'Demo@123';
    const demoHash = await bcrypt.hash(senhaDemo, 12);
    const gerente = await prisma.usuario.upsert({
      where: { login: 'gerente.demo' }, update: {},
      create: { nome: 'Gerente Demonstração', cargo: 'Gerente', login: 'gerente.demo', senhaHash: demoHash, perfil: 'GERENTE' },
    });
    await prisma.usuario.upsert({
      where: { login: 'financeiro.demo' }, update: {},
      create: { nome: 'Financeiro Demonstração', cargo: 'Financeiro', login: 'financeiro.demo', senhaHash: demoHash, perfil: 'FINANCEIRO' },
    });

    const categoria = await prisma.categoria.findUnique({ where: { nome: 'Alimentos' } });
    const produto = await prisma.produto.upsert({
      where: { codigo: 'DEMO-ARROZ-001' }, update: {},
      create: { codigo: 'DEMO-ARROZ-001', nome: 'Arroz demonstração 5 kg', categoriaId: categoria.id, unidade: 'UN', custo: '22.00', precoVenda: '29.90', estoqueMinimo: '10.000', estoqueAtual: '0.000', controlaValidade: true },
    });
    const entradaExistente = await prisma.entrada.findFirst({ where: { produtoId: produto.id, observacao: 'Entrada de demonstração do seed' } });
    if (!entradaExistente) {
      const validade = new Date(); validade.setUTCFullYear(validade.getUTCFullYear() + 1);
      await prisma.$transaction(async (tx) => {
        await tx.entrada.create({ data: { produtoId: produto.id, quantidade: '100.000', custoUnitario: '22.00', lote: 'DEMO-LOTE-001', validade, usuarioId: gerente.id, observacao: 'Entrada de demonstração do seed', saldoApos: '100.000', tipo: 'COMPRA' } });
        await tx.produto.update({ where: { id: produto.id }, data: { estoqueAtual: '100.000', custo: '22.00' } });
      });
    }
    const saidaExistente = await prisma.saida.findFirst({ where: { produtoId: produto.id, motivo: 'Venda de demonstração do seed' } });
    if (!saidaExistente) {
      await prisma.$transaction(async (tx) => {
        const atual = await tx.produto.findUnique({ where: { id: produto.id } });
        const saldoApos = Number(atual.estoqueAtual) - 4;
        await tx.saida.create({ data: { produtoId: produto.id, quantidade: '4.000', valorUnitario: '29.90', custoUnitario: '22.00', tipo: 'VENDA', usuarioId: gerente.id, motivo: 'Venda de demonstração do seed', status: 'CONCLUIDA', saldoApos: saldoApos.toFixed(3) } });
        await tx.produto.update({ where: { id: produto.id }, data: { estoqueAtual: saldoApos.toFixed(3) } });
      });
    }
    const despesaExistente = await prisma.despesa.findFirst({ where: { descricao: 'Despesa demonstração do seed' } });
    if (!despesaExistente) {
      const vencimento = new Date(); vencimento.setUTCDate(vencimento.getUTCDate() + 14);
      await prisma.despesa.create({ data: { descricao: 'Despesa demonstração do seed', categoria: 'Energia/Água/Internet', valor: '250.00', vencimento, usuarioId: gerente.id, observacao: 'Registro criado pelo seed demonstrativo' } });
    }
  }

  console.log(process.env.NODE_ENV === 'production'
    ? 'Seed base concluído. Login admin criado; a senha foi fornecida por SEED_ADMIN_SENHA.'
    : 'Seed demonstrativo concluído: admin, gerente.demo e financeiro.demo. Senhas definidas por SEED_ADMIN_SENHA e SEED_DEMO_SENHA.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
