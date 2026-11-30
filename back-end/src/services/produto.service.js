import { AppError } from '../errors/AppError.js';
import { categoriaRepository } from '../repositories/categoria.repository.js';
import { produtoRepository } from '../repositories/produto.repository.js';
import { auditoriaService } from './auditoria.service.js';

async function buscarOu404(id) {
  const produto = await produtoRepository.buscarPorId(id);
  if (!produto) throw new AppError('Produto não encontrado', 404);
  return produto;
}

// RN-04: o produto sempre pertence a uma categoria existente e ativa
async function exigirCategoriaAtiva(categoriaId) {
  const categoria = await categoriaRepository.buscarPorId(categoriaId);
  if (!categoria) throw new AppError('A categoria informada não existe', 400);
  if (!categoria.ativa) throw new AppError('A categoria informada está desativada', 400);
}

// RF-10: duplicidade por código e por nome (critério ainda a confirmar com o cliente, seção 6.1)
async function exigirSemDuplicidade({ codigo, nome }, excetoId) {
  if (codigo && (await produtoRepository.buscarPorCodigo(codigo, excetoId))) {
    throw new AppError(`Já existe um produto com o código ${codigo}`, 409);
  }
  if (nome && (await produtoRepository.buscarPorNome(nome, excetoId))) {
    throw new AppError(`Já existe um produto com o nome "${nome}"`, 409);
  }
}

// Decimal do Prisma vira texto para caber no JSON da auditoria
const paraJson = (valor) => (valor !== null && typeof valor === 'object' ? String(valor) : valor);

export const produtoService = {
  // RF-11: busca por nome/código e filtros por categoria e situação (ativo), com paginação
  async listar(filtros) {
    const { total, dados } = await produtoRepository.listar(filtros);
    return {
      dados,
      paginacao: {
        pagina: filtros.pagina,
        limite: filtros.limite,
        total,
        totalPaginas: Math.ceil(total / filtros.limite),
      },
    };
  },

  buscar(id) {
    return buscarOu404(id);
  },

  // RF-07 + RF-10
  async criar(dados, ator, ip) {
    await exigirSemDuplicidade(dados);
    await exigirCategoriaAtiva(dados.categoriaId);

    const produto = await produtoRepository.criar({
      ...dados,
      descricao: dados.descricao ?? null,
    });

    await auditoriaService.registrar({
      usuarioId: ator.id,
      acao: 'CRIAR_PRODUTO',
      entidade: 'produto',
      entidadeId: produto.id,
      detalhes: { codigo: produto.codigo, nome: produto.nome },
      ip,
    });

    return produto;
  },

  // RF-09: editar e desativar
  async atualizar(id, dados, ator, ip) {
    const atual = await buscarOu404(id);

    await exigirSemDuplicidade(dados, id);

    // Valida a categoria quando ela muda ou quando um produto inativo volta a ser ativo
    const reativando = dados.ativo === true && !atual.ativo;
    if ((dados.categoriaId && dados.categoriaId !== atual.categoriaId) || reativando) {
      await exigirCategoriaAtiva(dados.categoriaId ?? atual.categoriaId);
    }

    // Trocar kg por un depois de haver movimentações deixaria o histórico sem sentido
    if (dados.unidade && dados.unidade !== atual.unidade) {
      if (await produtoRepository.temMovimentacao(id)) {
        throw new AppError(
          'A unidade de medida não pode ser alterada em produto que já tem movimentações',
          409
        );
      }
    }

    // Produto desativado some das listas de operação; saldo parado inflaria o valor em estoque
    if (dados.ativo === false && atual.ativo && Number(atual.estoqueAtual) > 0) {
      throw new AppError(
        `O produto ainda tem saldo em estoque (${atual.estoqueAtual} ${atual.unidade}). Dê baixa no saldo antes de desativar.`,
        409
      );
    }

    const atualizado = await produtoRepository.atualizar(id, dados);

    let acao = 'EDITAR_PRODUTO';
    if (dados.ativo === false && atual.ativo) acao = 'DESATIVAR_PRODUTO';
    if (reativando) acao = 'REATIVAR_PRODUTO';

    // Guarda só os campos que mudaram, com o valor anterior e o novo
    const antes = Object.fromEntries(Object.keys(dados).map((k) => [k, paraJson(atual[k])]));

    await auditoriaService.registrar({
      usuarioId: ator.id,
      acao,
      entidade: 'produto',
      entidadeId: id,
      detalhes: { antes, depois: dados },
      ip,
    });

    return atualizado;
  },

  // RF-09 / RN-11: só exclui produto SEM histórico; com histórico, deve ser desativado
  async excluir(id, ator, ip) {
    const produto = await buscarOu404(id);

    if (await produtoRepository.temMovimentacao(id)) {
      throw new AppError(
        'Produto com histórico de movimentações não pode ser excluído. Desative-o.',
        409
      );
    }

    await produtoRepository.excluir(id);

    await auditoriaService.registrar({
      usuarioId: ator.id,
      acao: 'EXCLUIR_PRODUTO',
      entidade: 'produto',
      entidadeId: id,
      detalhes: { codigo: produto.codigo, nome: produto.nome },
      ip,
    });
  },
};
