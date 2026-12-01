import { AppError } from '../errors/AppError.js';
import { categoriaRepository } from '../repositories/categoria.repository.js';
import { auditoriaService } from './auditoria.service.js';

async function buscarOu404(id) {
  const categoria = await categoriaRepository.buscarPorId(id);
  if (!categoria) throw new AppError('Categoria não encontrada', 404);
  return categoria;
}

export const categoriaService = {
  listar(filtros) {
    return categoriaRepository.listar(filtros);
  },

  buscar(id) {
    return buscarOu404(id);
  },

  // RF-08
  async criar(dados, ator, ip) {
    if (await categoriaRepository.buscarPorNome(dados.nome)) {
      throw new AppError('Já existe uma categoria com esse nome', 409);
    }

    const categoria = await categoriaRepository.criar({
      nome: dados.nome,
      descricao: dados.descricao ?? null,
    });

    await auditoriaService.registrar({
      usuarioId: ator.id,
      acao: 'CRIAR_CATEGORIA',
      entidade: 'categoria',
      entidadeId: categoria.id,
      detalhes: { nome: categoria.nome },
      ip,
    });

    return categoria;
  },

  async atualizar(id, dados, ator, ip) {
    const atual = await buscarOu404(id);

    // Compara pelo id: renomear só a capitalização ("alimentos" -> "Alimentos") é permitido
    if (dados.nome) {
      const existente = await categoriaRepository.buscarPorNome(dados.nome);
      if (existente && existente.id !== id) {
        throw new AppError('Já existe uma categoria com esse nome', 409);
      }
    }

    // RN-04: todo produto precisa ter categoria. Não desativa categoria que ainda tem produto ativo.
    if (dados.ativa === false && atual.ativa) {
      const ativos = await categoriaRepository.contarProdutosAtivos(id);
      if (ativos > 0) {
        throw new AppError(
          `Não é possível desativar: existem ${ativos} produto(s) ativo(s) nesta categoria. Mova-os para outra categoria antes.`,
          409
        );
      }
    }

    const atualizada = await categoriaRepository.atualizar(id, dados);

    let acao = 'EDITAR_CATEGORIA';
    if (dados.ativa === false && atual.ativa) acao = 'DESATIVAR_CATEGORIA';
    if (dados.ativa === true && !atual.ativa) acao = 'REATIVAR_CATEGORIA';

    await auditoriaService.registrar({
      usuarioId: ator.id,
      acao,
      entidade: 'categoria',
      entidadeId: id,
      detalhes: {
        antes: { nome: atual.nome, descricao: atual.descricao, ativa: atual.ativa },
        depois: dados,
      },
      ip,
    });

    return atualizada;
  },
};
